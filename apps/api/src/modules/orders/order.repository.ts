
import {
    Prisma,
    type PrismaClient,
    type OrderStatus
} from "@prisma/client";

import { prisma } from "../../config/prisma.js";

import {
    orderInclude,
    type OrderPagination,
    type OrderWithDetails
} from "./order.types.js";

import type {
    ReservedItem
} from "../../services/inventory.service.js";

type DatabaseClient =
    PrismaClient | Prisma.TransactionClient;

interface CreateOrderData {
    userId: string;
    idempotencyKey: string;
    requestHash: string;
    totalAmount: Prisma.Decimal;
    expiresAt: Date;
    items: ReservedItem[];
}

export class OrderRepository {
    constructor(
        private readonly db: PrismaClient
    ) {}

    async findByIdempotencyKey(
        userId: string,
        idempotencyKey: string,
        db: DatabaseClient = this.db
    ): Promise<OrderWithDetails | null> {
        return db.order.findUnique({
            where: {
                userId_idempotencyKey: {
                    userId,
                    idempotencyKey
                }
            },

            include: orderInclude
        });
    }

    async findById(
        orderId: string,
        db: DatabaseClient = this.db
    ): Promise<OrderWithDetails | null> {
        return db.order.findUnique({
            where: {
                id: orderId
            },

            include: orderInclude
        });
    }

    async findOwnedOrder(
        orderId: string,
        userId: string,
        db: DatabaseClient = this.db
    ): Promise<OrderWithDetails | null> {
        return db.order.findFirst({
            where: {
                id: orderId,
                userId
            },

            include: orderInclude
        });
    }

    async create(
        tx: Prisma.TransactionClient,
        input: CreateOrderData
    ): Promise<OrderWithDetails> {
        return tx.order.create({
            data: {
                userId: input.userId,
                idempotencyKey: input.idempotencyKey,
                requestHash: input.requestHash,
                totalAmount: input.totalAmount,
                status: "PENDING",

                items: {
                    create: input.items.map(item => ({
                        productId: item.productId,
                        quantity: item.quantity,
                        unitPrice: item.unitPrice
                    }))
                },

                reservations: {
                    create: input.items.map(item => ({
                        userId: input.userId,
                        productId: item.productId,
                        quantity: item.quantity,
                        status: "ACTIVE",
                        expiresAt: input.expiresAt
                    }))
                }
            },

            include: orderInclude
        });
    }

    async listOwnedOrders(
        userId: string,
        pagination: OrderPagination
    ) {
        const { page, limit } = pagination;

        const where = { userId };

        const [orders, total] =
            await this.db.$transaction([
                this.db.order.findMany({
                    where,
                    include: orderInclude,

                    orderBy: [
                        { createdAt: "desc" },
                        { id: "desc" }
                    ],

                    skip: (page - 1) * limit,
                    take: limit
                }),

                this.db.order.count({
                    where
                })
            ], {
                isolationLevel:
                    Prisma.TransactionIsolationLevel.RepeatableRead
            });

        return {
            orders,

            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
                hasNextPage: page * limit < total,
                hasPreviousPage: page > 1
            }
        };
    }

    async transitionPendingOrder(
        tx: Prisma.TransactionClient,
        orderId: string,
        targetStatus: OrderStatus,
        now: Date
    ): Promise<boolean> {
        const result = await tx.order.updateMany({
            where: {
                id: orderId,
                status: "PENDING",

                ...(targetStatus === "CONFIRMED"
                    ? {
                        reservations: {
                            every: {
                                status: "ACTIVE",
                                expiresAt: {
                                    gt: now
                                }
                            }
                        }
                    }
                    : {}),

                ...(targetStatus === "FAILED"
                    ? {
                        reservations: {
                            some: {
                                status: "ACTIVE",
                                expiresAt: {
                                    lte: now
                                }
                            }
                        }
                    }
                    : {})
            },

            data: {
                status: targetStatus,

                ...(targetStatus === "CONFIRMED" && {
                    confirmedAt: now
                }),

                ...(targetStatus === "CANCELLED" && {
                    cancelledAt: now
                })
            }
        });

        return result.count === 1;
    }

    async appendEvent(
        tx: Prisma.TransactionClient,
        orderId: string,
        eventType: string,
        payload: Prisma.InputJsonValue
    ): Promise<void> {
        await tx.orderEvent.create({
            data: {
                orderId,
                eventType,
                payload
            }
        });
    }
}

export const orderRepository =
    new OrderRepository(prisma);
