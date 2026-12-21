
import { createHash } from "node:crypto";

import type {
    OrderItemInput
} from "../modules/orders/order.types.js";

import { AppError } from "../utils/app-error.js";

export class IdempotencyService {
    normalizeItems(
        items: OrderItemInput[]
    ): OrderItemInput[] {
        if (items.length === 0 || items.length > 20) {
            throw new AppError(
                "Invalid number of order items",
                400
            );
        }

        const quantities = new Map<string, number>();

        for (const item of items) {
            if (
                !Number.isInteger(item.quantity) ||
                item.quantity < 1 ||
                item.quantity > 100
            ) {
                throw new AppError(
                    "Invalid product quantity",
                    400
                );
            }

            const productId =
                item.productId.toLowerCase();

            const quantity =
                (quantities.get(productId) ?? 0) +
                item.quantity;

            if (quantity > 100) {
                throw new AppError(
                    "Maximum quantity per product is 100",
                    400
                );
            }

            quantities.set(productId, quantity);
        }

        return Array.from(
            quantities,
            ([productId, quantity]) => ({
                productId,
                quantity
            })
        ).sort((a, b) =>
            a.productId < b.productId
                ? -1
                : a.productId > b.productId
                    ? 1
                    : 0
        );
    }

    generateRequestHash(
        items: OrderItemInput[]
    ): string {
        return createHash("sha256")
            .update(
                JSON.stringify(
                    this.normalizeItems(items)
                )
            )
            .digest("hex");
    }

    getLockResource(
        userId: string,
        idempotencyKey: string
    ): string {
        const hash = createHash("sha256")
            .update(
                JSON.stringify([
                    userId,
                    idempotencyKey
                ])
            )
            .digest("hex");

        return `idempotency:${hash}`;
    }

    assertMatchingRequest(
        storedHash: string,
        incomingHash: string
    ): void {
        if (storedHash !== incomingHash) {
            throw new AppError(
                "Idempotency key already used for a different request",
                409
            );
        }
    }
}

export const idempotencyService =
    new IdempotencyService();
