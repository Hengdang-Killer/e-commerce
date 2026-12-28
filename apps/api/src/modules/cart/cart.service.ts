
import {
    Prisma,
    type PrismaClient
} from "@prisma/client";

import {
    prisma
} from "../../config/prisma.js";

import {
    AppError
} from "../../utils/app-error.js";

import {
    CartRepository,
    cartRepository
} from "./cart.repository.js";

import type {
    CartResponse,
    CartItem
} from "./cart.types.js";

export class CartService {
    constructor(
        private readonly db: PrismaClient,
        private readonly repository: CartRepository
    ) { }

    async getCart(
        userId: string
    ): Promise<CartResponse> {
        const entries =
            await this.repository.findAll(userId);

        const products =
            await this.db.product.findMany({
                where: {
                    id: {
                        in: entries.map(
                            item => item.productId
                        )
                    }
                }
            });

        const productMap = new Map(
            products.map(product => [
                product.id,
                product
            ])
        );

        let totalAmount = new Prisma.Decimal(0);

        const items: CartItem[] =
            entries.map(entry => {
                const product =
                    productMap.get(entry.productId);

                const available =
                    !!product &&
                    product.isActive &&
                    product.stock >= entry.quantity;

                const subtotal =
                    product?.price.mul(
                        entry.quantity
                    );

                if (available && subtotal) {
                    totalAmount =
                        totalAmount.plus(subtotal);
                }

                return {
                    ...entry,

                    name: product?.name ?? null,

                    unitPrice:
                        product?.price.toFixed(2)
                        ?? null,

                    subtotal:
                        subtotal?.toFixed(2)
                        ?? null,

                    availableStock:
                        product?.isActive
                            ? product.stock
                            : 0,

                    available
                };
            });

        return {
            items,

            totalQuantity: items.reduce(
                (sum, item) => sum + item.quantity,
                0
            ),

            totalAmount:
                totalAmount.toFixed(2),

            currency: "INR",

            canCheckout:
                items.length > 0 &&
                items.every(item => item.available)
        };
    }

    private async assertProductAvailable(
        productId: string
    ): Promise<void> {
        const product =
            await this.db.product.findUnique({
                where: {
                    id: productId
                }
            });

        if (!product || !product.isActive) {
            throw new AppError(
                "Product is unavailable",
                404
            );
        }

        if (product.stock === 0) {
            throw new AppError(
                "Product is out of stock",
                409
            );
        }
    }

    async addItem(
        userId: string,
        productId: string,
        quantity: number
    ): Promise<CartResponse> {
        const normalizedId =
            productId.toLowerCase();

        await this.assertProductAvailable(
            normalizedId
        );

        await this.repository.modify(
            userId,
            "ADD",
            normalizedId,
            quantity
        );

        return this.getCart(userId);
    }

    async updateItem(
        userId: string,
        productId: string,
        quantity: number
    ): Promise<CartResponse> {
        const normalizedId =
            productId.toLowerCase();

        await this.assertProductAvailable(
            normalizedId
        );

        await this.repository.modify(
            userId,
            "SET",
            normalizedId,
            quantity
        );

        return this.getCart(userId);
    }

    async removeItem(
        userId: string,
        productId: string
    ): Promise<CartResponse> {
        await this.repository.modify(
            userId,
            "REMOVE",
            productId.toLowerCase()
        );

        return this.getCart(userId);
    }

    async clearCart(
        userId: string
    ): Promise<void> {
        await this.repository.clear(userId);
    }
}

export const cartService = new CartService(
    prisma,
    cartRepository
);
