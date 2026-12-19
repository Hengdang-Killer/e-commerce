
import type { Request, Response, NextFunction } from "express";
import { redisRateLimiter } from "../services/redis-rate-limiter.service.js";
import { AppError } from "../utils/app-error.js";

type RateLimitOptions = {
    limit: number;
    windowSeconds: number;
    keyPrefix: string;
};

export function rateLimit(options: RateLimitOptions) {
    return async (
        req: Request,
        res: Response,
        next: NextFunction,
    ) => {
        try {
            const clientIp =
            req.ip || req.socket.remoteAddress || "unknown";
            
            const key = `${options.keyPrefix}:${clientIp}`;
            
            const result = await redisRateLimiter.consume(
                key,
                options.limit,
                options.windowSeconds,
            );
            
            res.setHeader("RateLimit-Limit", result.limit);
            res.setHeader("RateLimit-Remaining", result.remaining);
            
            if (!result.allowed) {
                res.setHeader("Retry-After", result.retryAfter);

                res.status(429).json({
                    success: false,
                    message: "Too many requests. Please try again later.",
                });

                return;
            }

            next();
        } catch (error) {
            req.log.error({err: error}, "Rate limiter failed");
            // Fail closed: do not bypass rate limits when Redis is unavailable.
            next(
                new AppError(
                    "Rate limiting service temporarily unavailable",
                    503,
                ),
            );
        }
    };
}
