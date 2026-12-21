
import {
    Prisma,
    type PrismaClient,
    type OrderStatus
} from "@prisma/client";

import { prisma } from "../../config/prisma.js";
import { AppError } from "../../utils/app-error.js";

import {
    DistributedLockService,
    distributedLockService
} from "../../services/distributed-lock.service.js";

import {
    InventoryService,
    inventoryService
} from "../../services/inventory.service.js";

import {
    IdempotencyService,
    idempotencyService
} from "../../services/idemptotency.service.js";

import {
    OrderRepository,
    orderRepository
} from "./order.repository.js";

import type {
    PlaceOrderInput,
    PlaceOrderResult,
    OrderPagination,
    OrderWithDetails,
    OrderAction
} from "./order.types.js";

const RESERVATION_TTL_MS = 15 * 60 * 1000;

const TRANSACTION_OPTIONS = {
    maxWait: 2000,
    timeout: 8000,
    isolationLevel:
        Prisma.TransactionIsolationLevel.ReadCommitted
};

const ACTION_STATUS: Record<OrderAction, OrderStatus> = {
    CONFIRM: "CONFIRMED",
    CANCEL: "CANCELLED",
    EXPIRE: "FAILED"
};

const ACTION_EVENT: Record<OrderAction, string> = {
    CONFIRM: "ORDER_CONFIRMED",
    CANCEL: "ORDER_CANCELLED",
    EXPIRE: "ORDER_EXPIRED"
};

export class OrderService {
    constructor(
        private readonly db: PrismaClient,
        private readonly repository: OrderRepository,
        private readonly inventory: InventoryService,
        private readonly locks: DistributedLockService,
        private readonly idempotency: IdempotencyService
    ) { }

    private replayOrder(
        order: OrderWithDetails,
        requestHash: string
    ): PlaceOrderResult {
        this.idempotency.assertMatchingRequest(
            order.requestHash,
            requestHash
        );

        return {
            order,
            replayed: true
        };
    }

    async placeOrder(
        input: PlaceOrderInput
    ): Promise<PlaceOrderResult> {
        const { userId, idempotencyKey } = input;

        const items =
            this.idempotency.normalizeItems(
                input.items
            );

        const requestHash =
            this.idempotency.generateRequestHash(
                items
            );

        const existing =
            await this.repository.findByIdempotencyKey(
                userId,
                idempotencyKey
            );

        if (existing) {
            return this.replayOrder(
                existing,
                requestHash
            );
        }

        const resources = [
            this.idempotency.getLockResource(
                userId,
                idempotencyKey
            ),

            ...this.inventory.getLockResources(
                items.map(item => item.productId)
            )
        ];

        try {
            return await this.locks.withLocks(
                resources,

                async lease => {
                    return this.db.$transaction(
                        async tx => {
                            lease.assertValid();

                            const existingOrder =
                                await this.repository
                                    .findByIdempotencyKey(
                                        userId,
                                        idempotencyKey,
                                        tx
                                    );

                            if (existingOrder) {
                                return this.replayOrder(
                                    existingOrder,
                                    requestHash
                                );
                            }

                            const reservedItems =
                                await this.inventory.reserve(
                                    tx,
                                    items
                                );

                            lease.assertValid();

                            const totalAmount =
                                reservedItems.reduce(
                                    (total, item) =>
                                        total.plus(
                                            item.unitPrice.mul(
                                                item.quantity
                                            )
                                        ),

                                    new Prisma.Decimal(0)
                                );

                            const expiresAt = new Date(
                                Date.now() +
                                RESERVATION_TTL_MS
                            );

                            const order =
                                await this.repository.create(
                                    tx,
                                    {
                                        userId,
                                        idempotencyKey,
                                        requestHash,
                                        totalAmount,
                                        expiresAt,
                                        items: reservedItems
                                    }
                                );

                            await this.repository.appendEvent(
                                tx,
                                order.id,
                                "ORDER_CREATED",
                                {
                                    version: 1,
                                    orderId: order.id,
                                    userId,
                                    status: order.status,

                                    totalAmount:
                                        totalAmount.toFixed(2),

                                    currency: "INR",

                                    expiresAt:
                                        expiresAt.toISOString(),

                                    items: reservedItems.map(
                                        item => ({
                                            productId:
                                                item.productId,

                                            quantity:
                                                item.quantity,

                                            unitPrice:
                                                item.unitPrice
                                                    .toFixed(2)
                                        })
                                    ),

                                    occurredAt:
                                        new Date().toISOString()
                                }
                            );

                            lease.assertValid();

                            return {
                                order,
                                replayed: false
                            };
                        },

                        TRANSACTION_OPTIONS
                    );
                }
            );
        } catch (error) {
            // Resolve duplicate or ambiguous commits.
            const committed =
                await this.repository.findByIdempotencyKey(
                    userId,
                    idempotencyKey
                );

            if (committed) {
                return this.replayOrder(
                    committed,
                    requestHash
                );
            }

            this.handleTransactionError(error);
        }
    }

    async getOrder(
        userId: string,
        orderId: string
    ): Promise<OrderWithDetails> {
        const order =
            await this.repository.findOwnedOrder(
                orderId,
                userId
            );

        if (!order) {
            throw new AppError(
                "Order not found",
                404
            );
        }

        return order;
    }

    async listOrders(
        userId: string,
        pagination: OrderPagination
    ) {
        return this.repository.listOwnedOrders(
            userId,
            pagination
        );
    }

    async confirmOrder(
        userId: string,
        orderId: string
    ): Promise<OrderWithDetails> {
        const order = await this.getOrder(
            userId,
            orderId
        );

        return this.transitionOrder(
            order,
            "CONFIRM"
        );
    }

    async cancelOrder(
        userId: string,
        orderId: string
    ): Promise<OrderWithDetails> {
        const order = await this.getOrder(
            userId,
            orderId
        );

        return this.transitionOrder(
            order,
            "CANCEL"
        );
    }

    // Internal operation for the Day 5 expiry worker.
    // Never expose this method as a public HTTP endpoint.
    async expireOrder(
        orderId: string
    ): Promise<OrderWithDetails | null> {
        const order =
            await this.repository.findById(orderId);

        if (!order || order.status !== "PENDING") {
            return order;
        }

        return this.transitionOrder(
            order,
            "EXPIRE"
        );
    }

    private async transitionOrder(
        existing: OrderWithDetails,
        action: OrderAction
    ): Promise<OrderWithDetails> {
        const targetStatus = ACTION_STATUS[action];

        if (existing.status === targetStatus) {
            return existing;
        }

        const resources = [
            `order:${existing.id}`,

            ...this.inventory.getLockResources(
                existing.items.map(
                    item => item.productId
                )
            )
        ];

        try {
            return await this.locks.withLocks(
                resources,

                async lease => {
                    return this.db.$transaction(
                        async tx => {
                            lease.assertValid();

                            // Lock the order row before
                            // evaluating the transition.
                            await tx.$queryRaw`
                                SELECT id
                                FROM "Order"
                                WHERE id = ${existing.id}::uuid
                                FOR UPDATE
                            `;

                            const order =
                                await this.repository
                                    .findOwnedOrder(
                                        existing.id,
                                        existing.userId,
                                        tx
                                    );

                            if (!order) {
                                throw new AppError(
                                    "Order not found",
                                    404
                                );
                            }

                            if (order.status === targetStatus) {
                                return order;
                            }

                            if (order.status !== "PENDING") {
                                if (action === "EXPIRE") {
                                    return order;
                                }

                                throw new AppError(
                                    "Invalid order state transition",
                                    409
                                );
                            }

                            // Database time avoids clock
                            // differences between API replicas.
                            const rows = await tx.$queryRaw<
                                { now: Date }[]
                            >`
                                SELECT clock_timestamp() AS now
                            `;

                            const now = rows[0]!.now;

                            const expired =
                                order.reservations.some(
                                    reservation =>
                                        reservation.status ===
                                        "ACTIVE" &&
                                        reservation.expiresAt !==
                                        null &&
                                        reservation.expiresAt
                                            .getTime() <=
                                        now.getTime()
                                );

                            if (
                                action === "EXPIRE" &&
                                !expired
                            ) {
                                return order;
                            }

                            if (
                                action === "CONFIRM" &&
                                expired
                            ) {
                                throw new AppError(
                                    "Inventory reservation expired",
                                    409
                                );
                            }

                            const changed =
                                await this.repository
                                    .transitionPendingOrder(
                                        tx,
                                        order.id,
                                        targetStatus,
                                        now
                                    );

                            if (!changed) {
                                throw new AppError(
                                    "Order state conflict",
                                    409
                                );
                            }

                            if (action === "CONFIRM") {
                                await this.inventory
                                    .confirmReservations(
                                        tx,
                                        order.id,
                                        order.items.length
                                    );
                            } else {
                                await this.inventory
                                    .releaseReservations(
                                        tx,
                                        order.id,
                                        order.items.length
                                    );
                            }

                            await this.repository.appendEvent(
                                tx,
                                order.id,
                                ACTION_EVENT[action],
                                {
                                    version: 1,
                                    orderId: order.id,
                                    userId: order.userId,
                                    status: targetStatus,

                                    totalAmount:
                                        order.totalAmount
                                            .toFixed(2),

                                    currency: "INR",

                                    occurredAt:
                                        now.toISOString()
                                }
                            );

                            lease.assertValid();

                            const updated =
                                await this.repository.findById(
                                    order.id,
                                    tx
                                );

                            if (!updated) {
                                throw new AppError(
                                    "Order not found",
                                    404
                                );
                            }

                            return updated;
                        },

                        TRANSACTION_OPTIONS
                    );
                }
            );
        } catch (error) {
            this.handleTransactionError(error);
        }
    }

    private handleTransactionError(
        error: unknown
    ): never {
        if (error instanceof AppError) {
            throw error;
        }

        if (
            error instanceof
            Prisma.PrismaClientKnownRequestError
        ) {
            if (
                ["P2024", "P2028", "P2034"]
                    .includes(error.code)
            ) {
                throw new AppError(
                    "Order processing temporarily unavailable. Please retry",
                    503
                );
            }

            if (error.code === "P2002") {
                throw new AppError(
                    "Order request conflict",
                    409
                );
            }
        }

        throw error;
    }
}

export const orderService = new OrderService(
    prisma,
    orderRepository,
    inventoryService,
    distributedLockService,
    idempotencyService
);
