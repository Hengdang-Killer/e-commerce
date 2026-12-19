import express, { Request, Response, NextFunction, type Express, type ErrorRequestHandler } from "express";
import cors from "cors";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { ZodError } from "zod";
import { AppError } from "./utils/app-error.js";
import { prisma } from "./config/prisma.js";
import { env } from "./config/env.js";
import authRoutes from "./modules/auth/auth.routes.js";
import { rateLimit } from "./middleware/rate-limit.js";
import productRoutes from "./modules/products/product.routes.js";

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

// Global API rate limit
app.use(
    "/api",
    rateLimit({
        limit: 100,
        windowSeconds: 60*80,
        keyPrefix: "rate-limit:api",
    }),
);

// Authentication routes
app.use("/api/auth", authRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/products", productRoutes);

app.use((_req, res) => {
    return res.status(404).json({
        success: false,
        message: "Route not found"
    });
});

app.use(
    (
        error: unknown,
        _req: Request,
        res: Response,
        _next: NextFunction,
    ) => {
        if (error instanceof AppError) {
            res.status(error.statusCode).json({
                success: false,
                message: error.message,
            });
            return;
        }

        if (error instanceof ZodError) {
            res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: error.issues.map((issue) => ({
                    field: issue.path.join("."),
                    message: issue.message,
                })),
            });
            return;
        }

        console.error("Unhandled application error:", error);

        res.status(500).json({
            success: false,
            message: "Internal server error",
        });
    },
);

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