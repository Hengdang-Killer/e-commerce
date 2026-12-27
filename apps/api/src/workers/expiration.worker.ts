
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
    QUEUE_NAMES,
    JOB_NAMES,
    type ExpirationJobData
} from "../infrastructure/queues/queue.constants.js";

import {
    OrderService,
    orderService
} from "../modules/orders/order.service.js";

const jobSchema = z.object({
    orderId: z.string().uuid()
});

export class ExpirationWorker {
    private readonly connection: Redis;

    private worker?: Worker<ExpirationJobData>;

    constructor(
        private readonly orders: OrderService
    ) {
        this.connection = new Redis(
            env.REDIS_URL,

            {
                maxRetriesPerRequest: null
            }
        );

        this.connection.on("error", error => {
            console.error(
                "Expiration worker Redis error:",
                error.message
            );
        });
    }

    async start(): Promise<void> {
        if (this.worker) {
            return;
        }

        this.worker =
            new Worker<ExpirationJobData>(
                QUEUE_NAMES.RESERVATION_EXPIRY,

                async job => {
                    if (
                        job.name !==
                            JOB_NAMES.EXPIRE_RESERVATION
                    ) {
                        throw new UnrecoverableError(
                            "Unsupported expiration job"
                        );
                    }

                    const parsed =
                        jobSchema.safeParse(job.data);

                    if (!parsed.success) {
                        throw new UnrecoverableError(
                            "Invalid expiration job data"
                        );
                    }

                    const order =
                        await this.orders.expireOrder(
                            parsed.data.orderId
                        );

                    return {
                        orderId:
                            parsed.data.orderId,

                        status:
                            order?.status ?? "NOT_FOUND"
                    };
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
                    "Expiration job completed:",
                    job.id
                );
            }
        );

        this.worker.on(
            "failed",

            (job, error) => {
                console.error(
                    "Expiration job failed:",
                    job?.id,
                    error.message
                );
            }
        );

        this.worker.on(
            "error",

            error => {
                console.error(
                    "Expiration worker error:",
                    error
                );
            }
        );

        await this.worker.waitUntilReady();

        console.log(
            "Reservation expiration worker started"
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

export const expirationWorker =
    new ExpirationWorker(orderService);
