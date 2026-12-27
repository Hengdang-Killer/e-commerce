
import type { Kafka } from "kafkajs";

import {
    kafka,
    kafkaTopics
} from "./kafka.client.js";

export class KafkaAdminService {
    constructor(
        private readonly client: Kafka
    ) {}

    async initialize(): Promise<void> {
        const admin = this.client.admin();

        await admin.connect();

        try {
            await admin.createTopics({
                waitForLeaders: true,

                topics: [
                    {
                        topic: kafkaTopics.orderEvents,
                        numPartitions: 3,
                        replicationFactor: 1,

                        configEntries: [{
                            name: "retention.ms",
                            value: "604800000"
                        }]
                    },

                    {
                        topic: kafkaTopics.deadLetter,
                        numPartitions: 1,
                        replicationFactor: 1,

                        configEntries: [{
                            name: "retention.ms",
                            value: "2592000000"
                        }]
                    }
                ]
            });

            console.log(
                "Kafka topics initialized"
            );
        } finally {
            await admin.disconnect();
        }
    }
}

export const kafkaAdminService =
    new KafkaAdminService(kafka);
