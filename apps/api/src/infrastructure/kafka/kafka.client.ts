
import {
    Kafka,
    logLevel
} from "kafkajs";

import {
    eventsEnv
} from "../../config/events.env.js";

export const kafkaTopics = {
    orderEvents:
        `${eventsEnv.KAFKA_TOPIC_PREFIX}.order-events.v1`,

    deadLetter:
        `${eventsEnv.KAFKA_TOPIC_PREFIX}.order-events.dlq.v1`
} as const;

export const kafka = new Kafka({
    clientId: eventsEnv.KAFKA_CLIENT_ID,

    brokers: eventsEnv.KAFKA_BROKERS,

    connectionTimeout: 5000,
    requestTimeout: 10000,

    retry: {
        initialRetryTime: 300,
        maxRetryTime: 5000,
        retries: 5
    },

    logLevel: logLevel.INFO
});
