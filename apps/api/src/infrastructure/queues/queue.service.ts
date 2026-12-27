
import {
    Queue,
    type JobsOptions
} from "bullmq";

import { Redis } from "ioredis";

import {
    env
} from "../../config/env.js";

import {
    eventsEnv
} from "../../config/events.env.js";

import {
    QUEUE_NAMES,
    JOB_NAMES,
    type NotificationJobData,
    type ExpirationJobData
} from "./queue.constants.js";

const defaultJobOptions: JobsOptions = {
    attempts: 8,

    backoff: {
        type: "exponential",
        delay: 1000
    },

    removeOnComplete: {
        age: 86400,
        count: 10000
    },

    // Keep failed jobs for inspection and recovery.
    removeOnFail: false
};

export class QueueService {
    private readonly connection: Redis;

    readonly notificationQueue:
        Queue<NotificationJobData>;

    readonly expirationQueue:
        Queue<ExpirationJobData>;

    constructor(redisUrl: string) {
        this.connection = new Redis(redisUrl, {
            maxRetriesPerRequest: 1,
            enableOfflineQueue: false,
            connectTimeout: 5000,
            commandTimeout: 5000
        });

        this.connection.on("error", error => {
            console.error(
                "Queue Redis error:",
                error.message
            );
        });

        this.notificationQueue =
            new Queue<NotificationJobData>(
                QUEUE_NAMES.NOTIFICATIONS,
                {
                    connection: this.connection,
                    prefix: eventsEnv.QUEUE_PREFIX,
                    defaultJobOptions
                }
            );

        this.expirationQueue =
            new Queue<ExpirationJobData>(
                QUEUE_NAMES.RESERVATION_EXPIRY,
                {
                    connection: this.connection,
                    prefix: eventsEnv.QUEUE_PREFIX,
                    defaultJobOptions
                }
            );

        for (const queue of [
            this.notificationQueue,
            this.expirationQueue
        ]) {
            queue.on("error", error => {
                console.error(
                    "BullMQ queue error:",
                    queue.name,
                    error.message
                );
            });
        }
    }

    async ready(): Promise<void> {
        await Promise.all([
            this.notificationQueue.waitUntilReady(),
            this.expirationQueue.waitUntilReady()
        ]);
    }

    async enqueueNotification(
        eventId: string
    ): Promise<void> {
        await this.notificationQueue.add(
            JOB_NAMES.SEND_NOTIFICATION,

            { eventId },

            {
                jobId: `notification-${eventId}`
            }
        );
    }

    async scheduleExpiration(
        orderId: string,
        expiresAt: Date
    ): Promise<void> {
        const delay = Math.max(
            0,
            expiresAt.getTime() - Date.now()
        );

        await this.expirationQueue.add(
            JOB_NAMES.EXPIRE_RESERVATION,

            { orderId },

            {
                jobId: `expiration-${orderId}`,
                delay
            }
        );
    }

    async recoverExpiration(
        orderId: string
    ): Promise<void> {
        const jobId = `expiration-${orderId}`;

        const job =
            await this.expirationQueue.getJob(
                jobId
            );

        if (!job) {
            await this.scheduleExpiration(
                orderId,
                new Date()
            );

            return;
        }

        const state = await job.getState();

        if (
            state === "failed" ||
            state === "completed"
        ) {
            await job.retry(state);
        }

        if (state === "delayed") {
            try {
                await job.promote();
            } catch (error) {
                // Another worker may already have
                // promoted or started the job.
                const latestState =
                    await job.getState();

                if (latestState === "delayed") {
                    throw error;
                }
            }
        }
    }

    async close(): Promise<void> {
        try {
            await Promise.all([
                this.notificationQueue.close(),
                this.expirationQueue.close()
            ]);
        } finally {
            this.connection.disconnect();
        }
    }
}

export const queueService =
    new QueueService(env.REDIS_URL);
