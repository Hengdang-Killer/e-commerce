
import {
    Prisma,
    type PrismaClient,
    type Notification
} from "@prisma/client";

import {
    prisma
} from "../../config/prisma.js";

export interface CreateNotificationInput {
    eventId: string;
    userId: string;
    orderId: string;
    type: string;
    title: string;
    message: string;
}

export class NotificationRepository {
    constructor(
        private readonly db: PrismaClient
    ) {}

    async createIfAbsent(
        input: CreateNotificationInput
    ): Promise<Notification> {
        try {
            return await this.db.notification.create({
                data: input
            });
        } catch (error) {
            if (
                error instanceof
                    Prisma.PrismaClientKnownRequestError &&

                error.code === "P2002"
            ) {
                const existing =
                    await this.db.notification.findUnique({
                        where: {
                            eventId: input.eventId
                        }
                    });

                if (existing) {
                    return existing;
                }
            }

            throw error;
        }
    }

    async findByEventId(
        eventId: string
    ): Promise<Notification | null> {
        return this.db.notification.findUnique({
            where: {
                eventId
            }
        });
    }

    async list(
        userId: string,
        page: number,
        limit: number
    ) {
        const where = {
            userId
        };

        const [
            notifications,
            total,
            unreadCount
        ] = await this.db.$transaction([
            this.db.notification.findMany({
                where,

                orderBy: [
                    { createdAt: "desc" },
                    { id: "desc" }
                ],

                skip: (page - 1) * limit,
                take: limit
            }),

            this.db.notification.count({
                where
            }),

            this.db.notification.count({
                where: {
                    userId,
                    readAt: null
                }
            })
        ], {
            isolationLevel:
                Prisma.TransactionIsolationLevel
                    .RepeatableRead
        });

        return {
            notifications,
            unreadCount,

            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
                hasNextPage: page * limit < total
            }
        };
    }

    async markRead(
        userId: string,
        notificationId: string
    ): Promise<Notification | null> {
        return this.db.$transaction(
            async tx => {
                await tx.notification.updateMany({
                    where: {
                        id: notificationId,
                        userId,
                        readAt: null
                    },

                    data: {
                        readAt: new Date()
                    }
                });

                return tx.notification.findFirst({
                    where: {
                        id: notificationId,
                        userId
                    }
                });
            }
        );
    }

    async markAllRead(
        userId: string
    ): Promise<number> {
        const result =
            await this.db.notification.updateMany({
                where: {
                    userId,
                    readAt: null
                },

                data: {
                    readAt: new Date()
                }
            });

        return result.count;
    }
}

export const notificationRepository =
    new NotificationRepository(prisma);
