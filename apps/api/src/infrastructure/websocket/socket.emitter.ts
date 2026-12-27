
import {
    Emitter
} from "@socket.io/redis-emitter";

import type {
    Notification
} from "@prisma/client";

import {
    Redis
} from "ioredis";

import {
    env
} from "../../config/env.js";

import {
    eventsEnv
} from "../../config/events.env.js";

import type {
    OrderEventEnvelope
} from "../../events/order-events.js";

export class SocketEmitterService {
    private readonly connection: Redis;

    private readonly emitter: Emitter;

    constructor(redisUrl: string) {
        this.connection = new Redis(
            redisUrl,

            {
                maxRetriesPerRequest: 1,
                enableOfflineQueue: false,
                commandTimeout: 3000
            }
        );

        this.connection.on("error", error => {
            console.error(
                "Socket emitter Redis error:",
                error.message
            );
        });

        this.emitter = new Emitter(
            this.connection,

            {
                key:
                    eventsEnv.SOCKET_REDIS_KEY
            }
        );
    }

    emitNotification(
        notification: Notification
    ): void {
        this.emitter
            .to(`user:${notification.userId}`)
            .emit("notification.created", {
                id: notification.id,
                eventId: notification.eventId,
                orderId: notification.orderId,
                type: notification.type,
                title: notification.title,
                message: notification.message,

                readAt:
                    notification.readAt
                        ?.toISOString() ?? null,

                createdAt:
                    notification.createdAt
                        .toISOString()
            });
    }

    emitOrderUpdate(
        event: OrderEventEnvelope
    ): void {
        this.emitter
            .to(`user:${event.payload.userId}`)
            .emit("order.updated", {
                eventId: event.eventId,
                orderId: event.orderId,
                eventType: event.eventType,

                occurredAt:
                    event.payload.occurredAt
            });
    }

    close(): void {
        this.connection.disconnect();
    }
}

export const socketEmitterService =
    new SocketEmitterService(
        env.REDIS_URL
    );
