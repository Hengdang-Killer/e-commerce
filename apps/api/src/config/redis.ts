
import { Redis } from "ioredis";
import { env } from "./env.js";

export const redis = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: 1,
    enableReadyCheck: true,
    connectTimeout: 3000,
    commandTimeout: 2000,

    retryStrategy(times: number): number {
        return Math.min(times * 100, 2000);
    }
});

redis.on("error", (error: Error) => {
    console.error(
        "Redis connection error:",
        error.message
    );
});
