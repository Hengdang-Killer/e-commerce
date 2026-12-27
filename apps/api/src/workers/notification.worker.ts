
import {
    Worker,
    UnrecoverableError
} from "bullmq";

import {
    Redis
} from "ioredis";

import { z } from "zod";

import {
    env
} from "../config/env.js";

import {
    eventsEnv
} from "../config/events.env.js";

import {
    AppError
} from "../utils/app-error.js";

import {
    QUEUE_NAMES,
    JOB_NAMES,
    type NotificationJobData
} from "../infrastructure/queues/queue.constants.js";

import {
    NotificationService,
    notificationService
} from "../modules/notifications/notification.service.js";

import {
    SocketEmitterService,
    socketEmitterService
} from "../infrastructure/websocket/socket.emitter.js";

const jobSchema = z.object({
    eventId: z.string().uuid()
});

export class NotificationWorker {
    private readonly connection: Redis;

    private worker?: Worker<NotificationJobData>;

    constructor(
        private readonly service:
            NotificationService,

        private readonly emitter:
            SocketEmitterService
    ) {
        this.connection = new Redis(
            env.REDIS_URL,

            {
                maxRetriesPerRequest: null
            }
        );

        this.connection.on("error", error => {
            console.error(
                "Notification worker Redis error:",
                error.message
            );
        });
    }

    async start(): Promise<void> {
        if (this.worker) {
            return;
        }

        this.worker =
            new Worker<NotificationJobData>(
                QUEUE_NAMES.NOTIFICATIONS,

                async job => {
                    if (
                        job.name !==
                        JOB_NAMES.SEND_NOTIFICATION
                    ) {
                        throw new UnrecoverableError(
                            "Unsupported notification job"
                        );
                    }

                    const parsed =
                        jobSchema.safeParse(job.data);

                    if (!parsed.success) {
                        throw new UnrecoverableError(
                            "Invalid notification job data"
                        );
                    }

                    try {
                        const {
                            notification,
                            event
                        } = await this.service.processEvent(
                            parsed.data.eventId
                        );

                        // Notification already persisted.
                        // Socket delivery is best effort.
                        try {
                            this.emitter.emitNotification(
                                notification
                            );

                            this.emitter.emitOrderUpdate(
                                event
                            );
                        } catch (error) {
                            console.error(
                                "Real-time emission failed:",
                                error
                            );
                        }

                        return {
                            notificationId:
                                notification.id,

                            eventId: event.eventId
                        };
                    } catch (error) {
                        if (
                            error instanceof AppError &&
                            error.statusCode === 404
                        ) {
                            throw new UnrecoverableError(
                                error.message
                            );
                        }

                        if (error instanceof z.ZodError) {
                            throw new UnrecoverableError(
                                "Invalid stored event"
                            );
                        }

                        throw error;
                    }
                },

                {
                    connection: this.connection,
                    prefix: eventsEnv.QUEUE_PREFIX,
                    concurrency: 5,

                    lockDuration: 30000,
                    maxStalledCount: 2
                }
            );

        this.worker.on(
            "completed",

            job => {
                console.log(
                    "Notification job completed:",
                    job.id
                );
            }
        );

        this.worker.on(
            "failed",

            (job, error) => {
                console.error(
                    "Notification job failed:",
                    job?.id,
                    error.message
                );
            }
        );

        this.worker.on(
            "error",

            error => {
                console.error(
                    "Notification worker error:",
                    error
                );
            }
        );

        await this.worker.waitUntilReady();

        console.log(
            "Notification worker started"
        );
    }

    async close(): Promise<void> {
        try {
            await this.worker?.close();
        } finally {
            this.connection.disconnect();
        }
    }
}

export const notificationWorker =
    new NotificationWorker(
        notificationService,
        socketEmitterService
    );
