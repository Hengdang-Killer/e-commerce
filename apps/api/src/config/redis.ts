import { Redis } from "ioredis";
import { env } from "./env.js";

export const redis = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: 1,
    enableReadyCheck: true,
});

redis.on("error", (error: Error) => {
    console.error("Redis connection error:", error.message);
});
