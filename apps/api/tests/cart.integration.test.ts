
import {
    randomUUID
} from "node:crypto";

import {
    describe,
    it,
    expect,
    beforeAll,
    afterAll
} from "vitest";

import {
    assertTestEnvironment,
    waitFor
} from "./test-environment.js";

assertTestEnvironment();

const { prisma } = await import(
    "../src/config/prisma.js"
);

const { redis } = await import(
    "../src/config/redis.js"
);

const { cartService } = await import(
    "../src/modules/cart/cart.service.js"
);

const { cartRepository } = await import(
    "../src/modules/cart/cart.repository.js"
);

const userA = randomUUID();
const userB = randomUUID();

const productIds: string[] = [];

async function createProduct(stock = 100) {
    const product =
        await prisma.product.create({
            data: {
                name: `Cart product ${randomUUID()}`,
                price: "199.99",
                stock,
                isActive: true
            }
        });

    productIds.push(product.id);

    return product;
}

beforeAll(async () => {
    await prisma.$connect();

    await waitFor(async () =>
        redis.status === "ready"
    );
});

afterAll(async () => {
    try {
        await cartService.clearCart(userA);
        await cartService.clearCart(userB);

        await prisma.product.deleteMany({
            where: {
                id: {
                    in: productIds
                }
            }
        });
    } finally {
        await prisma.$disconnect();
        redis.disconnect();
    }
});

describe("Redis shopping cart", () => {
    it("returns an empty cart", async () => {
        await cartService.clearCart(userA);

        const cart =
            await cartService.getCart(userA);

        expect(cart.items).toHaveLength(0);
        expect(cart.totalAmount).toBe("0.00");
        expect(cart.canCheckout).toBe(false);
    });

    it("adds products with server-side prices", async () => {
        await cartService.clearCart(userA);

        const product = await createProduct();

        const cart =
            await cartService.addItem(
                userA,
                product.id,
                2
            );

        expect(cart.items).toHaveLength(1);

        expect(
            cart.items[0]!.quantity
        ).toBe(2);

        expect(
            cart.totalAmount
        ).toBe("399.98");

        expect(
            cart.canCheckout
        ).toBe(true);
    });

    it("does not lose concurrent cart increments", async () => {
        await cartService.clearCart(userA);

        const product = await createProduct();

        await Promise.all(
            Array.from(
                { length: 10 },

                () => cartService.addItem(
                    userA,
                    product.id,
                    1
                )
            )
        );

        const cart =
            await cartService.getCart(userA);

        expect(
            cart.items[0]!.quantity
        ).toBe(10);
    });

    it("enforces the maximum quantity atomically", async () => {
        await cartService.clearCart(userA);

        const product = await createProduct();

        await cartService.addItem(
            userA,
            product.id,
            99
        );

        const results = await Promise.allSettled([
            cartService.addItem(
                userA,
                product.id,
                1
            ),

            cartService.addItem(
                userA,
                product.id,
                1
            )
        ]);

        expect(
            results.filter(
                result => result.status === "fulfilled"
            )
        ).toHaveLength(1);

        const cart =
            await cartService.getCart(userA);

        expect(
            cart.items[0]!.quantity
        ).toBe(100);
    });

    it("isolates different buyers' carts", async () => {
        await cartService.clearCart(userA);
        await cartService.clearCart(userB);

        const product = await createProduct();

        await cartService.addItem(
            userA,
            product.id,
            2
        );

        const otherCart =
            await cartService.getCart(userB);

        expect(
            otherCart.items
        ).toHaveLength(0);
    });

    it("does not reserve inventory when adding products", async () => {
        await cartService.clearCart(userA);

        const product = await createProduct(10);

        await cartService.addItem(
            userA,
            product.id,
            4
        );

        const latest =
            await prisma.product.findUniqueOrThrow({
                where: {
                    id: product.id
                }
            });

        expect(latest.stock).toBe(10);
    });

    it("detects insufficient inventory after stock changes", async () => {
        await cartService.clearCart(userA);

        const product = await createProduct(10);

        await cartService.addItem(
            userA,
            product.id,
            5
        );

        await prisma.product.update({
            where: {
                id: product.id
            },

            data: {
                stock: 2
            }
        });

        const cart =
            await cartService.getCart(userA);

        expect(cart.canCheckout).toBe(false);

        expect(
            cart.items[0]!.available
        ).toBe(false);
    });

    it("detects deactivated products", async () => {
        await cartService.clearCart(userA);

        const product = await createProduct();

        await cartService.addItem(
            userA,
            product.id,
            1
        );

        await prisma.product.update({
            where: {
                id: product.id
            },

            data: {
                isActive: false
            }
        });

        const cart =
            await cartService.getCart(userA);

        expect(cart.canCheckout).toBe(false);
    });

    it("enforces the maximum number of products", async () => {
        await cartService.clearCart(userA);

        for (let i = 0; i < 20; i++) {
            await cartRepository.modify(
                userA,
                "ADD",
                randomUUID(),
                1
            );
        }

        await expect(
            cartRepository.modify(
                userA,
                "ADD",
                randomUUID(),
                1
            )
        ).rejects.toMatchObject({
            statusCode: 409
        });
    });

    it("updates product quantities", async () => {
        await cartService.clearCart(userA);

        const product = await createProduct();

        await cartService.addItem(
            userA,
            product.id,
            2
        );

        const cart =
            await cartService.updateItem(
                userA,
                product.id,
                5
            );

        expect(
            cart.items[0]!.quantity
        ).toBe(5);
    });

    it("removes products idempotently", async () => {
        await cartService.clearCart(userA);

        const product = await createProduct();

        await cartService.addItem(
            userA,
            product.id,
            2
        );

        await cartService.removeItem(
            userA,
            product.id
        );

        const cart =
            await cartService.removeItem(
                userA,
                product.id
            );

        expect(cart.items).toHaveLength(0);
    });

    it("sets a cart expiration timestamp", async () => {
        await cartService.clearCart(userA);

        const product = await createProduct();

        await cartService.addItem(
            userA,
            product.id,
            1
        );

        const ttl =
            await redis.ttl(
                `cart:v1:${userA}`
            );

        expect(ttl).toBeGreaterThan(0);

        expect(ttl).toBeLessThanOrEqual(
            30 * 24 * 60 * 60
        );
    });
});