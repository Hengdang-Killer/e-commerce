
import { Prisma } from "@prisma/client";

import type {
    OrderItemInput
} from "../modules/orders/order.types.js";

import { AppError } from "../utils/app-error.js";

export interface ReservedItem {
    productId: string;
    quantity: number;
    unitPrice: Prisma.Decimal;
}

export class InventoryService {
    getLockResources(
        productIds: string[]
    ): string[] {
        return [...new Set(
            productIds.map(id => id.toLowerCase())
        )]
            .sort()
            .map(id => `inventory:${id}`);
    }

    async reserve(
        tx: Prisma.TransactionClient,
        items: OrderItemInput[]
    ): Promise<ReservedItem[]> {
        const reservedItems: ReservedItem[] = [];

        const sortedItems = [...items].sort(
            (a, b) =>
                a.productId < b.productId
                    ? -1
                    : a.productId > b.productId
                        ? 1
                        : 0
        );

        for (const item of sortedItems) {
            const updated =
                await tx.product.updateMany({
                    where: {
                        id: item.productId,
                        isActive: true,
                        stock: {
                            gte: item.quantity
                        }
                    },

                    data: {
                        stock: {
                            decrement: item.quantity
                        }
                    }
                });

            if (updated.count !== 1) {
                const product =
                    await tx.product.findUnique({
                        where: {
                            id: item.productId
                        },

                        select: {
                            isActive: true
                        }
                    });

                if (!product || !product.isActive) {
                    throw new AppError(
                        `Product ${item.productId} is unavailable`,
                        404
                    );
                }

                throw new AppError(
                    `Insufficient stock for product ${item.productId}`,
                    409
                );
            }

            const product =
                await tx.product.findUniqueOrThrow({
                    where: {
                        id: item.productId
                    },

                    select: {
                        price: true
                    }
                });

            reservedItems.push({
                productId: item.productId,
                quantity: item.quantity,
                unitPrice: product.price
            });
        }

        return reservedItems;
    }

    async confirmReservations(
        tx: Prisma.TransactionClient,
        orderId: string,
        expectedCount: number
    ): Promise<void> {
        const updated =
            await tx.inventoryReservation.updateMany({
                where: {
                    orderId,
                    status: "ACTIVE"
                },

                data: {
                    status: "CONFIRMED",
                    expiresAt: null
                }
            });

        if (updated.count !== expectedCount) {
            throw new AppError(
                "Reservation state conflict",
                409
            );
        }
    }

    async releaseReservations(
        tx: Prisma.TransactionClient,
        orderId: string,
        expectedCount: number
    ): Promise<void> {
        const reservations =
            await tx.inventoryReservation.findMany({
                where: {
                    orderId,
                    status: "ACTIVE"
                },

                orderBy: {
                    productId: "asc"
                }
            });

        if (reservations.length !== expectedCount) {
            throw new AppError(
                "Reservation state conflict",
                409
            );
        }

        for (const reservation of reservations) {
            const updated =
                await tx.inventoryReservation.updateMany({
                    where: {
                        id: reservation.id,
                        status: "ACTIVE"
                    },

                    data: {
                        status: "RELEASED"
                    }
                });

            if (updated.count !== 1) {
                throw new AppError(
                    "Reservation state conflict",
                    409
                );
            }

            await tx.product.update({
                where: {
                    id: reservation.productId
                },

                data: {
                    stock: {
                        increment: reservation.quantity
                    }
                }
            });
        }
    }
}

export const inventoryService =
    new InventoryService();
