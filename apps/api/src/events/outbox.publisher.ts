
import { randomUUID } from "node:crypto";

import {
    setTimeout as sleep
} from "node:timers/promises";

import {
    eventsEnv
} from "../config/events.env.js";

import {
    orderEventSchema
} from "./order-events.js";

import {
    OutboxRepository,
    outboxRepository
} from "./outbox.repository.js";

import {
    KafkaProducerService,
    kafkaProducerService
} from "../infrastructure/kafka/kafka.producer.js";

export class OutboxPublisher {
    private controller?: AbortController;
    private running?: Promise<void>;

    constructor(
        private readonly repository: OutboxRepository,

        private readonly producer: KafkaProducerService
    ) {}

    start(): void {
        if (this.running) {
            return;
        }

        this.controller = new AbortController();

        this.running = this.run(
            this.controller.signal
        );
    }

    async publishOnce(): Promise<number> {
        const token = randomUUID();

        const events =
            await this.repository.claimBatch(token);

        let published = 0;

        for (const record of events) {
            try {
                const owned =
                    await this.repository.renewClaim(
                        record.id,
                        token
                    );

                if (!owned) {
                    continue;
                }

                const event =
                    orderEventSchema.parse({
                        eventId: record.id,
                        eventType: record.eventType,
                        orderId: record.orderId,

                        createdAt:
                            record.createdAt.toISOString(),

                        payload: record.payload
                    });

                let claimLost = false;
                let renewing: Promise<void> | undefined;

                const timer = setInterval(() => {
                    if (renewing || claimLost) {
                        return;
                    }

                    renewing = this.repository
                        .renewClaim(record.id, token)
                        .then(result => {
                            if (!result) {
                                claimLost = true;
                            }
                        })
                        .catch(() => {
                            claimLost = true;
                        })
                        .finally(() => {
                            renewing = undefined;
                        });

                }, Math.floor(
                    eventsEnv.OUTBOX_CLAIM_TTL_MS / 3
                ));

                timer.unref();

                try {
                    await this.producer
                        .publishOrderEvent(event);
                } finally {
                    clearInterval(timer);

                    if (renewing) {
                        await renewing;
                    }
                }

                if (claimLost) {
                    throw new Error(
                        "Outbox claim ownership lost"
                    );
                }

                const marked =
                    await this.repository.markPublished(
                        record.id,
                        token
                    );

                if (marked) {
                    published++;

                    console.log(
                        "Order event published:",
                        record.id,
                        record.eventType
                    );
                }
            } catch (error) {
                console.error(
                    "Outbox publication failed:",
                    record.id,
                    error
                );

                try {
                    await this.repository.markFailed(
                        record.id,
                        token,
                        record.attempts,
                        error
                    );
                } catch (databaseError) {
                    console.error(
                        "Failed to update outbox retry state:",
                        databaseError
                    );
                }
            }
        }

        return published;
    }

    private async run(
        signal: AbortSignal
    ): Promise<void> {
        while (!signal.aborted) {
            try {
                await this.publishOnce();
            } catch (error) {
                console.error(
                    "Outbox polling failed:",
                    error
                );
            }

            try {
                await sleep(
                    eventsEnv.OUTBOX_POLL_INTERVAL_MS,
                    undefined,
                    { signal }
                );
            } catch {
                if (signal.aborted) {
                    break;
                }
            }
        }
    }

    async stop(): Promise<void> {
        this.controller?.abort();

        await this.running;

        this.running = undefined;
        this.controller = undefined;
    }
}

export const outboxPublisher =
    new OutboxPublisher(
        outboxRepository,
        kafkaProducerService
    );
