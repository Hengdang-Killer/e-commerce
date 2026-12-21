
import app from "./app.js";

import { env } from "./config/env.js";
import { prisma } from "./config/prisma.js";
import { redis } from "./config/redis.js";

import {
    lockRedis
} from "./services/distributed-lock.service.js";

const server = app.listen(env.PORT, () => {
    console.log(
        `E-commerce API running on port ${env.PORT}`
    );
});

let shuttingDown = false;

async function shutdown(
    signal: string
): Promise<void> {
    if (shuttingDown) {
        return;
    }

    shuttingDown = true;

    console.log(
        `${signal} received. Shutting down gracefully`
    );

    const forceShutdown = setTimeout(() => {
        console.error("Graceful shutdown timed out");

        server.closeAllConnections();

        redis.disconnect();
        lockRedis.disconnect();

        process.exit(1);
    }, 15000);

    forceShutdown.unref();

    try {
        await new Promise<void>((resolve, reject) => {
            server.close(error => {
                if (error) {
                    reject(error);
                    return;
                }

                resolve();
            });

            server.closeIdleConnections();
        });

        const results = await Promise.allSettled([
            prisma.$disconnect(),
            redis.quit(),
            lockRedis.quit()
        ]);

        const failed = results.some(
            result => result.status === "rejected"
        );

        redis.disconnect();
        lockRedis.disconnect();

        clearTimeout(forceShutdown);

        console.log("Application shutdown completed");

        process.exit(failed ? 1 : 0);
    } catch (error) {
        console.error(
            "Graceful shutdown failed:",
            error
        );

        redis.disconnect();
        lockRedis.disconnect();

        clearTimeout(forceShutdown);

        process.exit(1);
    }
}

process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
});

process.on("SIGINT", () => {
    void shutdown("SIGINT");
});
