
import {
    Partitioners,
    type Kafka,
    type Producer
} from "kafkajs";

import {
    kafka,
    kafkaTopics
} from "./kafka.client.js";

import type {
    OrderEventEnvelope
} from "../../events/order-events.js";

export class KafkaProducerService {
    private readonly producer: Producer;

    constructor(client: Kafka) {
        this.producer = client.producer({
            allowAutoTopicCreation: false,
            idempotent: true,
            maxInFlightRequests: 1,

            createPartitioner:
                Partitioners.DefaultPartitioner
        });
    }

    async connect(): Promise<void> {
        await this.producer.connect();

        console.log("Kafka producer connected");
    }

    async publishOrderEvent(
        event: OrderEventEnvelope
    ): Promise<void> {
        await this.producer.send({
            topic: kafkaTopics.orderEvents,

            acks: -1,
            timeout: 10000,

            messages: [{
                key: event.orderId,

                value: JSON.stringify(event),

                headers: {
                    eventId: event.eventId,
                    eventType: event.eventType,
                    eventVersion: "1"
                }
            }]
        });
    }

    async publishDeadLetter(
        key: string,
        payload: unknown
    ): Promise<void> {
        await this.producer.send({
            topic: kafkaTopics.deadLetter,
            acks: -1,
            timeout: 10000,

            messages: [{
                key,
                value: JSON.stringify(payload)
            }]
        });
    }

    async disconnect(): Promise<void> {
        await this.producer.disconnect();

        console.log("Kafka producer disconnected");
    }
}

export const kafkaProducerService =
    new KafkaProducerService(kafka);
