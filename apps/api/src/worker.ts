
import {
    prisma
} from "./config/prisma.js";

import {
    redis
} from "./config/redis.js";

import {
    lockRedis
} from "./services/distributed-lock.service.js";

import {
    kafkaAdminService
} from "./infrastructure/kafka/kafka.admin.js";

import {
    kafkaProducerService
} from "./infrastructure/kafka/kafka.producer.js";

import {
    kafkaConsumerService
} from "./infrastructure/kafka/kafka.consumer.js";

import {
    queueService
} from "./infrastructure/queues/queue.service.js";

import {
    socketEmitterService
} from "./infrastructure/websocket/socket.emitter.js";

import {
    outboxPublisher
} from "./events/outbox.publisher.js";

import {
    notificationWorker
} from "./workers/notification.worker.js";

import {
    expirationWorker
} from "./workers/expiration.worker.js";

import {
    reservationRecoveryService
} from "./workers/reservation-recovery.service.js";

let shuttingDown = false;

let producerConnected = false;
let consumerStarted = false;

async function start(): Promise<void> {
    await prisma.$connect();

    await queueService.ready();

    await kafkaAdminService.initialize();

    await kafkaProducerService.connect();

    producerConnected = true;

    await notificationWorker.start();

    await expirationWorker.start();

    consumerStarted = true;

    await kafkaConsumerService.start();

    outboxPublisher.start();

    reservationRecoveryService.start();

    console.log(
        "E-commerce background worker started"
    );
}

async function shutdown(
    signal: string,
    exitCode = 0
): Promise<void> {
    if (shuttingDown) {
        return;
    }

    shuttingDown = true;

    console.log(
        `${signal} received. Shutting down worker`
    );

    const forceShutdown = setTimeout(() => {
        console.error(
            "Worker shutdown timed out"
        );

        process.exit(1);
    }, 60000);

    forceShutdown.unref();

    async function closeComponent(
        name: string,
        close: () => Promise<unknown>
    ): Promise<void> {
        try {
            await close();
        } catch (error) {
            exitCode = 1;

            console.error(
                `Failed to close ${name}:`,
                error
            );
        }
    }

    try {
        // Stop creating new work first.
        await closeComponent(
            "outbox publisher",
            () => outboxPublisher.stop()
        );

        await closeComponent(
            "reservation recovery",
            () => reservationRecoveryService.stop()
        );

        if (consumerStarted) {
            await closeComponent(
                "Kafka consumer",
                async () => {
                    await kafkaConsumerService.stop();
                    await kafkaConsumerService.disconnect();
                }
            );
        }

        // Allow active BullMQ jobs to finish.
        await Promise.all([
            closeComponent(
                "notification worker",
                () => notificationWorker.close()
            ),

            closeComponent(
                "expiration worker",
                () => expirationWorker.close()
            )
        ]);

        await closeComponent(
            "queues",
            () => queueService.close()
        );

        if (producerConnected) {
            await closeComponent(
                "Kafka producer",
                () => kafkaProducerService.disconnect()
            );
        }

        socketEmitterService.close();

        await closeComponent(
            "PostgreSQL",
            () => prisma.$disconnect()
        );
    } finally {
        redis.disconnect();
        lockRedis.disconnect();

        clearTimeout(forceShutdown);

        process.exit(
            exitCode ||
            Number(process.exitCode ?? 0)
        );
    }
}

process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
});

process.on("SIGINT", () => {
    void shutdown("SIGINT");
});

start().catch(error => {
    console.error(
        "Worker startup failed:",
        error
    );

    void shutdown("Startup failure", 1);
});
