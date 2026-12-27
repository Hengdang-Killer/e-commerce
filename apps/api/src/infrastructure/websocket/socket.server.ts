
import type {
    Server as HttpServer
} from "node:http";

import {
    Server
} from "socket.io";

import {
    createAdapter
} from "@socket.io/redis-adapter";

import type {
    Redis
} from "ioredis";

import {
    env
} from "../../config/env.js";

import {
    eventsEnv
} from "../../config/events.env.js";

import {
    redis
} from "../../config/redis.js";

import {
    tokenService
} from "../../services/token.service.js";

import {
    prisma
} from "../../config/prisma.js";

interface SocketData {
    userId: string;
    role: "BUYER" | "ADMIN";
    expiresAt: number;
}

export class SocketServer {
    private io?: Server;

    private publisher?: Redis;
    private subscriber?: Redis;

    async initialize(
        httpServer: HttpServer
    ): Promise<void> {
        if (this.io) {
            throw new Error(
                "Socket server already initialized"
            );
        }

        this.publisher = redis.duplicate({
            lazyConnect: true,
            enableOfflineQueue: false
        });

        this.subscriber = redis.duplicate({
            lazyConnect: true,
            enableOfflineQueue: false
        });

        for (const connection of [
            this.publisher,
            this.subscriber
        ]) {
            connection.on("error", error => {
                console.error(
                    "Socket Redis error:",
                    error.message
                );
            });
        }

        await Promise.all([
            this.publisher.connect(),
            this.subscriber.connect()
        ]);

        const io = new Server(httpServer, {
            path: eventsEnv.SOCKET_PATH,

            transports: ["websocket"],

            cors: {
                origin: env.CORS_ORIGIN,
                credentials: true
            },

            allowRequest: (req, callback) => {
                const origin =
                    req.headers.origin;

                const allowed =
                    !origin ||
                    origin === env.CORS_ORIGIN;

                callback(null, allowed);
            },

            pingInterval: 25000,
            pingTimeout: 20000,

            maxHttpBufferSize: 10000
        });

        this.io = io;

        io.adapter(
            createAdapter(
                this.publisher,
                this.subscriber,

                {
                    key:
                        eventsEnv.SOCKET_REDIS_KEY
                }
            )
        );

        io.use(async (socket, next) => {
            try {
                const token =
                    socket.handshake.auth.token;

                if (
                    typeof token !== "string" ||
                    token.length === 0 ||
                    token.length > 8192
                ) {
                    throw new Error(
                        "Access token required"
                    );
                }

                const user =
                    await tokenService.verifyAccessToken(
                        token
                    );

                const existing =
                    await prisma.user.findUnique({
                        where: {
                            id: user.id
                        },

                        select: {
                            id: true,
                            role: true
                        }
                    });

                if (
                    !existing ||
                    existing.role !== user.role ||
                    user.expiresAt <= Date.now()
                ) {
                    throw new Error(
                        "Invalid authenticated user"
                    );
                }

                const data: SocketData = {
                    userId: user.id,
                    role: user.role,
                    expiresAt: user.expiresAt
                };

                socket.data = data;

                next();
            } catch {
                next(
                    new Error("Unauthorized")
                );
            }
        });

        io.on("connection", socket => {
            const data =
                socket.data as SocketData;

            const expiresIn =
                data.expiresAt - Date.now();

            if (expiresIn <= 0) {
                socket.disconnect(true);
                return;
            }

            socket.join(
                `user:${data.userId}`
            );

            const expirationTimer = setTimeout(
                () => {
                    socket.emit(
                        "auth.expired",
                        {
                            message:
                                "Access token expired"
                        }
                    );

                    socket.disconnect(true);
                },

                expiresIn
            );

            expirationTimer.unref();

            socket.on("disconnect", () => {
                clearTimeout(expirationTimer);
            });

            socket.emit("socket.ready", {
                connected: true
            });
        });

        console.log(
            "Socket.IO server initialized"
        );
    }

    async close(): Promise<void> {
        try {
            if (this.io) {
                const io = this.io;

                await new Promise<void>(
                    resolve => {
                        io.close(() => resolve());
                    }
                );
            }
        } finally {
            this.publisher?.disconnect();
            this.subscriber?.disconnect();

            this.io = undefined;
        }
    }
}

export const socketServer =
    new SocketServer();
