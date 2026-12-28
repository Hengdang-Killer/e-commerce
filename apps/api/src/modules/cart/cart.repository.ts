
import type { Redis } from "ioredis";

import { redis } from "../../config/redis.js";

import {
    AppError
} from "../../utils/app-error.js";

import type {
    CartEntry,
    CartOperation
} from "./cart.types.js";

const CART_TTL_SECONDS = 30 * 24 * 60 * 60;

const CART_UPDATE_SCRIPT = `
    local key = KEYS[1]
    local operation = ARGV[1]
    local productId = ARGV[2]
    local quantity = tonumber(ARGV[3])
    local maxQuantity = tonumber(ARGV[4])
    local maxProducts = tonumber(ARGV[5])
    local ttl = tonumber(ARGV[6])

    if operation == "REMOVE" then
        redis.call("HDEL", key, productId)

        if redis.call("EXISTS", key) == 1 then
            redis.call("EXPIRE", key, ttl)
        end

        return 1
    end

    local current =
        redis.call("HGET", key, productId)

    if not current then
        if redis.call("HLEN", key) >= maxProducts then
            return -1
        end
    end

    local nextQuantity = quantity

    if operation == "ADD" then
        nextQuantity =
            tonumber(current or "0") + quantity
    end

    if nextQuantity < 1 or
        nextQuantity > maxQuantity then

        return -2
    end

    redis.call(
        "HSET",
        key,
        productId,
        tostring(nextQuantity)
    )

    redis.call("EXPIRE", key, ttl)

    return 1
`;

export class CartRepository {
    constructor(
        private readonly client: Redis
    ) { }

    private getKey(userId: string): string {
        return `cart:v1:${userId}`;
    }

    async findAll(
        userId: string
    ): Promise<CartEntry[]> {
        const entries =
            await this.client.hgetall(
                this.getKey(userId)
            );

        return Object.entries(entries)
            .map(([productId, quantity]) => ({
                productId,
                quantity: Number(quantity)
            }))
            .sort((a, b) =>
                a.productId.localeCompare(
                    b.productId
                )
            );
    }

    async modify(
        userId: string,
        operation: CartOperation,
        productId: string,
        quantity = 0
    ): Promise<void> {
        const result = Number(
            await this.client.eval(
                CART_UPDATE_SCRIPT,
                1,

                this.getKey(userId),

                operation,
                productId,
                quantity,
                100,
                20,
                CART_TTL_SECONDS
            )
        );

        if (result === -1) {
            throw new AppError(
                "Cart cannot contain more than 20 products",
                409
            );
        }

        if (result === -2) {
            throw new AppError(
                "Maximum quantity per product is 100",
                409
            );
        }

        if (result !== 1) {
            throw new Error(
                "Unexpected cart operation result"
            );
        }
    }

    async clear(
        userId: string
    ): Promise<void> {
        await this.client.del(
            this.getKey(userId)
        );
    }
}

export const cartRepository =
    new CartRepository(redis);
