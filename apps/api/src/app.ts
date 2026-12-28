
import express, {
    type Express,
    type ErrorRequestHandler
} from "express";

import cors from "cors";
import helmet from "helmet";
import pinoHttp from "pino-http";
import { ZodError } from "zod";

import { prisma } from "./config/prisma.js";
import { redis } from "./config/redis.js";
import { env } from "./config/env.js";

import { AppError } from "./utils/app-error.js";

import authRoutes from "./modules/auth/auth.routes.js";
import productRoutes from "./modules/products/product.routes.js";
import orderRoutes from "./modules/orders/order.routes.js";

import { rateLimit } from "./middleware/rate-limit.js";

import {
    lockRedis
} from "./services/distributed-lock.service.js";

import notificationRoutes from "./modules/notifications/notification.routes.js";

import cartRoutes from "./modules/cart/cart.routes.js";

import adminProductRoutes from "./modules/products/admin-product.routes.js";

const app: Express = express();

app.disable("x-powered-by");

app.use(helmet());

app.use(
    cors({
        origin: env.CORS_ORIGIN,
        credentials: true,

        exposedHeaders: [
            "Idempotency-Replayed",
            "Location",
            "Retry-After",
            "RateLimit-Limit",
            "RateLimit-Remaining"
        ]
    })
);

app.use(
    pinoHttp.default({
        redact: [
            "req.headers.authorization",
            "req.headers.cookie",
            "res.headers.set-cookie"
        ]
    })
);

app.use(
    express.json({
        limit: "1mb"
    })
);

app.get("/health", (_req, res) => {
    return res.status(200).json({
        success: true,
        message: "E-commerce API is running",
        timestamp: new Date().toISOString()
    });
});

app.get("/ready", async (_req, res) => {
    const [databaseResult, redisResult, lockResult] =
        await Promise.allSettled([
            prisma.$queryRaw`SELECT 1`,
            redis.ping(),
            lockRedis.ping()
        ]);

    const databaseReady =
        databaseResult.status === "fulfilled";

    const redisReady =
        redisResult.status === "fulfilled" &&
        redisResult.value === "PONG";

    const lockRedisReady =
        lockResult.status === "fulfilled" &&
        lockResult.value === "PONG";

    const ready =
        databaseReady &&
        redisReady &&
        lockRedisReady;

    return res.status(ready ? 200 : 503).json({
        success: ready,

        message: ready
            ? "Application is ready"
            : "Application is not ready",

        dependencies: {
            database: databaseReady
                ? "connected"
                : "unavailable",

            redis: redisReady
                ? "connected"
                : "unavailable",

            lockRedis: lockRedisReady
                ? "connected"
                : "unavailable"
        }
    });
});

app.use(
    "/api",

    rateLimit({
        limit: 100,
        windowSeconds: 60,
        keyPrefix: "rate-limit:api"
    })
);

app.use("/api/auth", authRoutes);
app.use("/api/products", productRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/admin/products", adminProductRoutes);

app.use((_req, res) => {
    return res.status(404).json({
        success: false,
        message: "Route not found"
    });
});

const errorHandler: ErrorRequestHandler = (
    error,
    req,
    res,
    next
) => {
    if (res.headersSent) {
        next(error);
        return;
    }

    if (error instanceof AppError) {
        if (error.statusCode === 503) {
            res.setHeader("Retry-After", "1");
        }

        res.status(error.statusCode).json({
            success: false,
            message: error.message
        });

        return;
    }

    if (error instanceof ZodError) {
        res.status(400).json({
            success: false,
            message: "Validation failed",

            errors: error.issues.map(issue => ({
                field: issue.path.join("."),
                message: issue.message
            }))
        });

        return;
    }

    if (
        error instanceof SyntaxError &&
        "status" in error &&
        error.status === 400
    ) {
        res.status(400).json({
            success: false,
            message: "Invalid JSON request body"
        });

        return;
    }

    if (
        typeof error === "object" &&
        error !== null &&
        "status" in error &&
        error.status === 413
    ) {
        res.status(413).json({
            success: false,
            message: "Request body too large"
        });

        return;
    }

    req.log?.error(
        { err: error },
        "Unhandled application error"
    );

    res.status(500).json({
        success: false,
        message: "Internal server error"
    });
};

app.use(errorHandler);

export default app;
