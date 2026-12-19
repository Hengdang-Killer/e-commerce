import app from "./app.js";
import { env } from "./config/env.js";
import { prisma } from "./config/prisma.js";
import { redis } from "./config/redis.js";

const server = app.listen(env.PORT, () => {
    console.log(
        `E-commerce API running at http://localhost:${env.PORT}`
    );
});

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
    if (shuttingDown) {
        return;
    }

    shuttingDown = true;

    console.log(`${signal} received. Starting graceful shutdown.`);

    const forceExit = setTimeout(() => {
        console.error("Graceful shutdown timed out.");
        process.exit(1);
    }, 10000);

    forceExit.unref();

    server.close(async (error) => {
        if (error) {
            console.error("HTTP server shutdown failed:", error);
            process.exitCode = 1;
        }

        try {
            await Promise.all([
                prisma.$disconnect(),
                redis.quit(),
            ]);
        } catch (disconnectError) {
            console.error("Database disconnection failed:", disconnectError);
            process.exitCode = 1;
        }

        clearTimeout(forceExit);
        process.exit();
    });
};

process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
});

process.on("SIGINT", () => {
    void shutdown("SIGINT");
});