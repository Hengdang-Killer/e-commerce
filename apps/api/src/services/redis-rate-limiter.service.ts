
import { redis } from "../config/redis.js";

const INCREMENT_SCRIPT = `
  local count = redis.call("INCR", KEYS[1])

  if count == 1 then
    redis.call("EXPIRE", KEYS[1], ARGV[1])
  end

  local ttl = redis.call("TTL", KEYS[1])

  return { count, ttl }
`;

export type RateLimitResult = {
    allowed: boolean;
    limit: number;
    remaining: number;
    retryAfter: number;
};

export class RedisRateLimiter {
    async consume(
        key: string,
        limit: number,
        windowSeconds: number,
    ): Promise<RateLimitResult> {
        const result = await redis.eval(
            INCREMENT_SCRIPT,
            1,
            key,
            windowSeconds,
        ) as [number, number];

        const count = Number(result[0]);
        const ttl = Number(result[1]);

        return {
            allowed: count <= limit,
            limit,
            remaining: Math.max(0, limit - count),
            retryAfter: Math.max(1, ttl),
        };
    }
}

export const redisRateLimiter = new RedisRateLimiter();
