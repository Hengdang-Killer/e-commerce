
import {
    type PrismaClient
} from "@prisma/client";

import {
    prisma
} from "../../config/prisma.js";

import {
    AppError
} from "../../utils/app-error.js";

import {
    orderEventSchema,
    type OrderEventEnvelope
} from "../../events/order-events.js";

import {
    NotificationRepository,
    notificationRepository
} from "./notification.repository.js";

export class NotificationService {
    constructor(
        private readonly db: PrismaClient,

        private readonly repository:
            NotificationRepository
    ) {}

    private getContent(
        event: OrderEventEnvelope
    ): {
        title: string;
        message: string;
    } {
        switch (event.eventType) {
            case "ORDER_CREATED":
                return {
                    title: "Order placed",

                    message:
                        "Your order has been placed. " +
                        "Confirm checkout before your " +
                        "inventory reservation expires."
                };

            case "ORDER_CONFIRMED":
                return {
                    title: "Order confirmed",

                    message:
                        "Your order has been confirmed."
                };

            case "ORDER_CANCELLED":
                return {
                    title: "Order cancelled",

                    message:
                        "Your order has been cancelled."
                };

            case "ORDER_EXPIRED":
                return {
                    title: "Order expired",

                    message:
                        "Your checkout reservation " +
                        "has expired. Please place " +
                        "a new order."
                };
        }
    }

    async processEvent(
        eventId: string
    ) {
        const record =
            await this.db.orderEvent.findUnique({
                where: {
                    id: eventId
                },

                include: {
                    order: {
                        select: {
                            userId: true
                        }
                    }
                }
            });

        if (!record) {
            throw new AppError(
                "Order event not found",
                404
            );
        }

        const event =
            orderEventSchema.parse({
                eventId: record.id,
                orderId: record.orderId,
                eventType: record.eventType,

                createdAt:
                    record.createdAt.toISOString(),

                payload: record.payload
            });

        if (
            event.payload.userId !==
                record.order.userId
        ) {
            throw new Error(
                "Order event ownership mismatch"
            );
        }

        const content = this.getContent(event);

        const notification =
            await this.repository.createIfAbsent({
                eventId: event.eventId,
                userId: record.order.userId,
                orderId: event.orderId,
                type: event.eventType,
                title: content.title,
                message: content.message
            });

        return {
            notification,
            event
        };
    }

    async list(
        userId: string,
        page: number,
        limit: number
    ) {
        return this.repository.list(
            userId,
            page,
            limit
        );
    }

    async markRead(
        userId: string,
        notificationId: string
    ) {
        const notification =
            await this.repository.markRead(
                userId,
                notificationId
            );

        if (!notification) {
            throw new AppError(
                "Notification not found",
                404
            );
        }

        return notification;
    }

    async markAllRead(
        userId: string
    ) {
        return {
            updated:
                await this.repository.markAllRead(
                    userId
                )
        };
    }
}

export const notificationService =
    new NotificationService(
        prisma,
        notificationRepository
    );
