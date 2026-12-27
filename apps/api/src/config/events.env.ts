
import { z } from "zod";

import "./env.js";

const eventsEnvSchema = z.object({
    KAFKA_BROKERS: z.string()
        .default("localhost:9092")
        .transform(value =>
            value.split(",")
                .map(item => item.trim())
                .filter(Boolean)
        )
        .refine(value => value.length > 0),

    KAFKA_CLIENT_ID: z.string()
        .min(1)
        .default("ecommerce-platform"),

    KAFKA_CONSUMER_GROUP: z.string()
        .min(1)
        .default("ecommerce-order-events-v1"),

    KAFKA_TOPIC_PREFIX: z.string()
        .regex(/^[a-zA-Z0-9_-]+$/)
        .default("ecommerce"),

    QUEUE_PREFIX: z.string()
        .regex(/^[a-zA-Z0-9_-]+$/)
        .default("ecommerce"),

    OUTBOX_POLL_INTERVAL_MS: z.coerce.number()
        .int()
        .min(100)
        .default(1000),

    OUTBOX_CLAIM_TTL_MS: z.coerce.number()
        .int()
        .min(30000)
        .default(60000),

    OUTBOX_BATCH_SIZE: z.coerce.number()
        .int()
        .min(1)
        .max(100)
        .default(20),

    RESERVATION_RECOVERY_INTERVAL_MS: z.coerce.number()
        .int()
        .min(5000)
        .default(30000),

    RESERVATION_RECOVERY_BATCH_SIZE: z.coerce.number()
        .int()
        .min(1)
        .max(1000)
        .default(100),

    SOCKET_PATH: z.string()
        .startsWith("/")
        .default("/socket.io"),

    SOCKET_REDIS_KEY: z.string()
        .min(1)
        .default("ecommerce-socket")
});

export const eventsEnv =
    eventsEnvSchema.parse(process.env);
