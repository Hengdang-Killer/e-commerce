
import type {
    Consumer,
    Kafka,
    EachMessagePayload
} from "kafkajs";

import {
    eventsEnv
} from "../../config/events.env.js";

import {
    orderEventSchema
} from "../../events/order-events.js";

import {
    QueueService,
    queueService
} from "../queues/queue.service.js";

import {
    kafka,
    kafkaTopics
} from "./kafka.client.js";

import {
    KafkaProducerService,
    kafkaProducerService
} from "./kafka.producer.js";
import { any } from "zod";

export class KafkaConsumerService {
    private readonly consumer: Consumer;

    constructor(
        client: Kafka,

        private readonly queues: QueueService,

        private readonly producer: KafkaProducerService
    ) {
        this.consumer = client.consumer({
            groupId:
                eventsEnv.KAFKA_CONSUMER_GROUP,

            allowAutoTopicCreation: false,
            sessionTimeout: 30000,
            heartbeatInterval: 3000
        });

        this.consumer.on(
            this.consumer.events.CRASH,

            event => {
                console.error(
                    "Kafka consumer crashed:",
                    event.payload.error
                );

                if (!event.payload.restart) {
                    // Trigger process-level recovery.
                    process.exitCode = 1;

                    process.kill(
                        process.pid,
                        "SIGTERM"
                    );
                }
            }
        );
    }

    async start(): Promise<void> {
        await this.consumer.connect();

        await this.consumer.subscribe({
            topic: kafkaTopics.orderEvents,
            fromBeginning: true
        });

        await this.consumer.run({
            autoCommit: true,

            partitionsConsumedConcurrently: 3,

            eachMessage: async payload => {
                await this.handleMessage(payload);
            }
        });

        console.log(
            "Kafka order event consumer started"
        );
    }

    async handleMessage(
        input: EachMessagePayload
    ): Promise<void> {
        const {
            topic,
            partition,
            message,
            heartbeat
        } = input;

        const rawValue =
            message.value?.toString("utf8") ?? "";

        let decoded: unknown;

        try {
            decoded = JSON.parse(rawValue);
        } catch {
            await this.sendInvalidMessage(
                input,
                "Invalid JSON"
            );

            return;
        }

        const parsed =
            orderEventSchema.safeParse(decoded);

        if (!parsed.success) {
            await this.sendInvalidMessage(
                input,

                parsed.error.issues
                    .map(issue => issue.message)
                    .join("; ")
            );

            return;
        }

        const event = parsed.data;

        await this.queues.enqueueNotification(
            event.eventId
        );

        await heartbeat();

        if (
            event.eventType === "ORDER_CREATED"
        ) {
            await this.queues.scheduleExpiration(
                event.orderId,

                new Date(
                    event.payload.expiresAt
                )
            );
        }

        console.log(
            "Kafka event processed:",
            {
                eventId: event.eventId,
                eventType: event.eventType,
                topic,
                partition,
                offset: message.offset
            }
        );
    }

    private async sendInvalidMessage(
        input: EachMessagePayload,
        reason: string
    ): Promise<void> {
        const {
            topic,
            partition,
            message
        } = input;

        const key =
            `${topic}-${partition}-${message.offset}`;

        await this.producer.publishDeadLetter(
            key,

            {
                sourceTopic: topic,
                sourcePartition: partition,
                sourceOffset: message.offset,

                reason: reason.slice(0, 1000),

                // Preserve the original bytes so
                // malformed events can be inspected.
                originalValueBase64:
                    message.value?.toString("base64")
                    ?? null,

                failedAt: new Date().toISOString()
            }
        );

        console.error(
            "Invalid Kafka message sent to DLQ:",
            key,
            reason
        );
    }

    async stop(): Promise<void> {
        await this.consumer.stop();
    }

    async disconnect(): Promise<void> {
        await this.consumer.disconnect();
    }
}

export const kafkaConsumerService =
    new KafkaConsumerService(
        kafka,
        queueService,
        kafkaProducerService
    );
