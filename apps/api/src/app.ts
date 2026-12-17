import express, { type Express, type ErrorRequestHandler } from "express";
import cors from "cors";
import helmet from "helmet";
import { pinoHttp } from "pino-http";

import { prisma } from "./config/prisma.js";
import { env } from "./config/env.js";

const app: Express = express();

app.disable("x-powered-by");

app.use(helmet());

app.use(
    cors({
        origin: env.CORS_ORIGIN,
        credentials: true
    })
);

app.use(express.json({ limit: "1mb" }));

app.use(pinoHttp());

app.get("/health", (_req, res) => {
    return res.status(200).json({
        success: true,
        message: "E-commerce API is running",
        timestamp: new Date().toISOString()
    });
});

app.get("/ready", async (_req, res) => {
    try {
        await prisma.$queryRaw`SELECT 1`;

        return res.status(200).json({
            success: true,
            message: "Application is ready",
            dependencies: {
                database: "connected"
            }
        });
    } catch {
        return res.status(503).json({
            success: false,
            message: "Application is not ready",
            dependencies: {
                database: "unavailable"
            }
        });
    }
});

app.use((_req, res) => {
    return res.status(404).json({
        success: false,
        message: "Route not found"
    });
});

const errorHandler: ErrorRequestHandler = (
    error,
    _req,
    res,
    _next
) => {
    console.error("Unhandled application error:", error);

    if (res.headersSent) {
        return;
    }

    return res.status(500).json({
        success: false,
        message: "Internal server error"
    });
};

app.use(errorHandler);

export default app;