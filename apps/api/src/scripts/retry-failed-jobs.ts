
import {
    queueService
} from "../infrastructure/queues/queue.service.js";

async function main(): Promise<void> {
    const queueName = process.argv[2];

    const confirmed =
        process.argv.includes("--confirm");

    try {
        await queueService.ready();

        const queue =
            queueName === "notifications"
                ? queueService.notificationQueue

                : queueName === "reservation-expiry"
                    ? queueService.expirationQueue

                    : null;

        if (!queue) {
            throw new Error(
                "Specify notifications or reservation-expiry"
            );
        }

        const jobs = await queue.getFailed(
            0,
            99
        );

        console.log(
            `Found ${jobs.length} failed jobs`
        );

        for (const job of jobs) {
            console.log({
                jobId: job.id,
                name: job.name,
                attemptsMade: job.attemptsMade,
                failedReason: job.failedReason
            });
        }

        if (!confirmed) {
            console.log(
                "Inspection only. Add --confirm to retry."
            );

            return;
        }

        let retried = 0;

        for (const job of jobs) {
            try {
                await job.retry("failed");

                retried++;
            } catch (error) {
                console.error(
                    "Unable to retry job:",
                    job.id,
                    error
                );
            }
        }

        console.log(
            `Retried ${retried} failed jobs`
        );
    } finally {
        await queueService.close();
    }
}

main().catch(error => {
    console.error(
        "Job recovery failed:",
        error
    );

    process.exitCode = 1;
});