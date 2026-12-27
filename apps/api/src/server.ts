
import {
    createServer
} from "node:http";

import app from "./app.js";

import {
    env
} from "./config/env.js";

import {
    prisma
} from "./config/prisma.js";

import {
    redis
} from "./config/redis.js";

import {
    lockRedis
} from "./services/distributed-lock.service.js";

import {
    socketServer
} from "./infrastructure/websocket/socket.server.js";

const server = createServer(app);

let shuttingDown = false;

async function start(): Promise<void> {
    await prisma.$connect();

    await Promise.all([
        redis.ping(),
        lockRedis.status === "ready"
            ? lockRedis.ping()
            : new Promise<void>((resolve, reject) => {
                const timeout = setTimeout(() => {
                    lockRedis.off("ready", onReady);

                    reject(
                        new Error(
                            "Lock Redis readiness timeout"
                        )
                    );
                }, 5000);

                function onReady() {
                    clearTimeout(timeout);
                    resolve();
                }

                lockRedis.once("ready", onReady);
            })
    ]);

    await socketServer.initialize(server);

    await new Promise<void>((resolve, reject) => {
        server.once("error", reject);

        server.listen(env.PORT, () => {
            server.off("error", reject);
            resolve();
        });
    });

    console.log(
        `E-commerce API running on port ${env.PORT}`
    );
}

async function shutdown(
    signal: string,
    exitCode = 0
): Promise<void> {
    if (shuttingDown) {
        return;
    }

    shuttingDown = true;

    console.log(
        `${signal} received. Shutting down API`
    );

    const forceShutdown = setTimeout(() => {
        console.error(
            "API shutdown timed out"
        );

        server.closeAllConnections();

        redis.disconnect();
        lockRedis.disconnect();

        process.exit(1);
    }, 15000);

    forceShutdown.unref();

    try {
        // Socket.IO closes its attached HTTP server.
        await socketServer.close();

        // Also handle startup failures before
        // Socket.IO initialization completed.
        if (server.listening) {
            await new Promise<void>(
                (resolve, reject) => {
                    server.close(error => {
                        if (error) {
                            reject(error);
                            return;
                        }

                        resolve();
                    });

                    server.closeIdleConnections();
                }
            );
        }

        const results =
            await Promise.allSettled([
                prisma.$disconnect(),
                redis.quit(),
                lockRedis.quit()
            ]);

        if (
            results.some(
                result =>
                    result.status === "rejected"
            )
        ) {
            exitCode = 1;
        }
    } catch (error) {
        console.error(
            "API shutdown failed:",
            error
        );

        exitCode = 1;
    } finally {
        clearTimeout(forceShutdown);

        redis.disconnect();
        lockRedis.disconnect();

        process.exit(exitCode);
    }
}

process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
});

process.on("SIGINT", () => {
    void shutdown("SIGINT");
});

start().catch(error => {
    console.error(
        "API startup failed:",
        error
    );

    void shutdown("Startup failure", 1);
});
