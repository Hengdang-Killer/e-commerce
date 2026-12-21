
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

import {
    describe,
    it,
    expect,
    beforeAll,
    afterAll
} from "vitest";

const databaseUrl = new URL(
    process.env.DATABASE_URL ?? "postgresql://invalid"
);

const redisUrl = new URL(
    process.env.REDIS_URL ?? "redis://invalid"
);

if (
    process.env.NODE_ENV !== "test" ||
    databaseUrl.pathname !== "/ecommerce_test" ||
    redisUrl.pathname !== "/15" ||
    !["localhost", "127.0.0.1"]
        .includes(databaseUrl.hostname) ||
    !["localhost", "127.0.0.1"]
        .includes(redisUrl.hostname)
) {
    throw new Error(
        "Order tests require isolated local test databases"
    );
}

// Import infrastructure only after verifying test isolation.
const { prisma } =
    await import("../src/config/prisma.js");

const { redis } =
    await import("../src/config/redis.js");

const {
    distributedLockService,
    lockRedis
} = await import(
    "../src/services/distributed-lock.service.js"
);

const { inventoryService } =
    await import(
        "../src/services/inventory.service.js"
    );

const { orderService } =
    await import(
        "../src/modules/orders/order.service.js"
    );

const userIds: string[] = [];
const productIds: string[] = [];

let buyerA: string;
let buyerB: string;

async function waitForRedis(): Promise<void> {
    const deadline = Date.now() + 5000;

    while (
        redis.status !== "ready" ||
        lockRedis.status !== "ready"
    ) {
        if (Date.now() >= deadline) {
            throw new Error(
                "Test Redis readiness timeout"
            );
        }

        await sleep(50);
    }
}

async function createBuyer(): Promise<string> {
    const user = await prisma.user.create({
        data: {
            email: `${randomUUID()}@test.example`,
            passwordHash: "unused-test-password",
            role: "BUYER"
        }
    });

    userIds.push(user.id);

    return user.id;
}

async function createProduct(stock: number) {
    const product = await prisma.product.create({
        data: {
            name: `Test Product ${randomUUID()}`,
            price: "100.00",
            stock,
            isActive: true
        }
    });

    productIds.push(product.id);

    return product;
}

function placeOrder(
    userId: string,
    productId: string,
    quantity: number,
    idempotencyKey: string = randomUUID()
) {
    return orderService.placeOrder({
        userId,
        idempotencyKey,

        items: [{
            productId,
            quantity
        }]
    });
}

async function getStock(
    productId: string
): Promise<number> {
    const product =
        await prisma.product.findUniqueOrThrow({
            where: {
                id: productId
            }
        });

    return product.stock;
}

beforeAll(async () => {
    await prisma.$connect();

    await waitForRedis();

    buyerA = await createBuyer();
    buyerB = await createBuyer();
});

afterAll(async () => {
    try {
        const orders = await prisma.order.findMany({
            where: {
                userId: {
                    in: userIds
                }
            },

            select: {
                id: true
            }
        });

        const orderIds = orders.map(order => order.id);

        await prisma.$transaction([
            prisma.orderEvent.deleteMany({
                where: {
                    orderId: { in: orderIds }
                }
            }),

            prisma.inventoryReservation.deleteMany({
                where: {
                    orderId: { in: orderIds }
                }
            }),

            prisma.orderItem.deleteMany({
                where: {
                    orderId: { in: orderIds }
                }
            }),

            prisma.order.deleteMany({
                where: {
                    id: { in: orderIds }
                }
            }),

            prisma.product.deleteMany({
                where: {
                    id: { in: productIds }
                }
            }),

            prisma.user.deleteMany({
                where: {
                    id: { in: userIds }
                }
            })
        ]);
    } finally {
        await prisma.$disconnect();

        redis.disconnect();
        lockRedis.disconnect();
    }
});

describe("Order management", () => {
    it("creates order and reserves inventory", async () => {
        const product = await createProduct(10);

        const result = await placeOrder(
            buyerA,
            product.id,
            3
        );

        expect(result.replayed).toBe(false);
        expect(result.order.status).toBe("PENDING");

        expect(
            result.order.totalAmount.toFixed(2)
        ).toBe("300.00");

        expect(
            await getStock(product.id)
        ).toBe(7);

        const reservation =
            result.order.reservations[0]!;

        expect(reservation.status).toBe("ACTIVE");
        expect(reservation.userId).toBe(buyerA);
        expect(reservation.quantity).toBe(3);

        expect(
            reservation.expiresAt!.getTime()
        ).toBeGreaterThan(Date.now());

        const event =
            await prisma.orderEvent.findFirst({
                where: {
                    orderId: result.order.id,
                    eventType: "ORDER_CREATED"
                }
            });

        expect(event).not.toBeNull();
        expect(event?.publishedAt).toBeNull();
    });

    it("prevents concurrent overselling", async () => {
        const product = await createProduct(10);

        const results = await Promise.allSettled([
            placeOrder(buyerA, product.id, 7),
            placeOrder(buyerB, product.id, 6)
        ]);

        const fulfilled = results.filter(
            result => result.status === "fulfilled"
        );

        const rejected = results.filter(
            result => result.status === "rejected"
        );

        expect(fulfilled).toHaveLength(1);
        expect(rejected).toHaveLength(1);

        expect(
            rejected[0]!.reason
        ).toMatchObject({
            statusCode: 409
        });

        const sold =
            await prisma.orderItem.aggregate({
                where: {
                    productId: product.id
                },

                _sum: {
                    quantity: true
                }
            });

        expect(
            await getStock(product.id) +
            (sold._sum.quantity ?? 0)
        ).toBe(10);
    });

    it("protects inventory without Redis locks", async () => {
        const product = await createProduct(5);

        const results = await Promise.allSettled([
            prisma.$transaction(tx =>
                inventoryService.reserve(tx, [{
                    productId: product.id,
                    quantity: 4
                }])
            ),

            prisma.$transaction(tx =>
                inventoryService.reserve(tx, [{
                    productId: product.id,
                    quantity: 4
                }])
            )
        ]);

        expect(
            results.filter(
                result => result.status === "fulfilled"
            )
        ).toHaveLength(1);

        expect(
            await getStock(product.id)
        ).toBe(1);
    });

    it("rolls back multi-product orders", async () => {
        const products = [
            await createProduct(10),
            await createProduct(10)
        ].sort((a, b) =>
            a.id < b.id ? -1 : 1
        );

        const first = products[0]!;
        const second = products[1]!;

        await prisma.product.update({
            where: {
                id: second.id
            },

            data: {
                stock: 1
            }
        });

        const key = randomUUID();

        await expect(
            orderService.placeOrder({
                userId: buyerA,
                idempotencyKey: key,

                items: [
                    {
                        productId: first.id,
                        quantity: 3
                    },
                    {
                        productId: second.id,
                        quantity: 5
                    }
                ]
            })
        ).rejects.toMatchObject({
            statusCode: 409
        });

        expect(
            await getStock(first.id)
        ).toBe(10);

        expect(
            await getStock(second.id)
        ).toBe(1);

        expect(
            await prisma.order.count({
                where: {
                    userId: buyerA,
                    idempotencyKey: key
                }
            })
        ).toBe(0);
    });

    it("deduplicates concurrent order retries", async () => {
        const product = await createProduct(10);
        const key = randomUUID();

        const [first, second] = await Promise.all([
            placeOrder(buyerA, product.id, 2, key),
            placeOrder(buyerA, product.id, 2, key)
        ]);

        expect(first.order.id).toBe(second.order.id);

        expect(
            [first.replayed, second.replayed].sort()
        ).toEqual([false, true]);

        expect(
            await getStock(product.id)
        ).toBe(8);
    });

    it("rejects conflicting idempotency keys", async () => {
        const product = await createProduct(10);
        const key = randomUUID();

        await placeOrder(
            buyerA,
            product.id,
            2,
            key
        );

        await expect(
            placeOrder(
                buyerA,
                product.id,
                3,
                key
            )
        ).rejects.toMatchObject({
            statusCode: 409
        });
    });

    it("consolidates duplicate products", async () => {
        const product = await createProduct(10);

        const result = await orderService.placeOrder({
            userId: buyerA,
            idempotencyKey: randomUUID(),

            items: [
                {
                    productId: product.id,
                    quantity: 2
                },
                {
                    productId: product.id,
                    quantity: 3
                }
            ]
        });

        expect(result.order.items).toHaveLength(1);

        expect(
            result.order.items[0]!.quantity
        ).toBe(5);

        expect(
            await getStock(product.id)
        ).toBe(5);
    });

    it("rejects inactive products", async () => {
        const product = await createProduct(10);

        await prisma.product.update({
            where: {
                id: product.id
            },

            data: {
                isActive: false
            }
        });

        await expect(
            placeOrder(buyerA, product.id, 1)
        ).rejects.toMatchObject({
            statusCode: 404
        });

        expect(
            await getStock(product.id)
        ).toBe(10);
    });

    it("enforces order ownership", async () => {
        const product = await createProduct(10);

        const { order } = await placeOrder(
            buyerA,
            product.id,
            2
        );

        await expect(
            orderService.getOrder(
                buyerB,
                order.id
            )
        ).rejects.toMatchObject({
            statusCode: 404
        });

        await expect(
            orderService.cancelOrder(
                buyerB,
                order.id
            )
        ).rejects.toMatchObject({
            statusCode: 404
        });

        await expect(
            orderService.confirmOrder(
                buyerB,
                order.id
            )
        ).rejects.toMatchObject({
            statusCode: 404
        });
    });

    it("returns buyer-specific order history", async () => {
        const product = await createProduct(10);

        const { order } = await placeOrder(
            buyerB,
            product.id,
            1
        );

        const result = await orderService.listOrders(
            buyerA,
            {
                page: 1,
                limit: 50
            }
        );

        expect(
            result.orders.map(item => item.id)
        ).not.toContain(order.id);

        expect(result.pagination.total).toBe(
            await prisma.order.count({
                where: {
                    userId: buyerA
                }
            })
        );
    });

    it("restores stock only once on concurrent cancellation", async () => {
        const product = await createProduct(10);

        const { order } = await placeOrder(
            buyerA,
            product.id,
            4
        );

        const results = await Promise.all([
            orderService.cancelOrder(
                buyerA,
                order.id
            ),

            orderService.cancelOrder(
                buyerA,
                order.id
            )
        ]);

        for (const result of results) {
            expect(result.status).toBe("CANCELLED");

            expect(
                result.reservations[0]!.status
            ).toBe("RELEASED");
        }

        expect(
            await getStock(product.id)
        ).toBe(10);

        expect(
            await prisma.orderEvent.count({
                where: {
                    orderId: order.id,
                    eventType: "ORDER_CANCELLED"
                }
            })
        ).toBe(1);
    });

    it("confirms reservations without deducting stock again", async () => {
        const product = await createProduct(10);

        const { order } = await placeOrder(
            buyerA,
            product.id,
            4
        );

        const confirmed =
            await orderService.confirmOrder(
                buyerA,
                order.id
            );

        expect(confirmed.status).toBe("CONFIRMED");

        expect(
            confirmed.reservations[0]!.status
        ).toBe("CONFIRMED");

        expect(
            confirmed.reservations[0]!.expiresAt
        ).toBeNull();

        expect(
            await getStock(product.id)
        ).toBe(6);

        await orderService.confirmOrder(
            buyerA,
            order.id
        );

        expect(
            await prisma.orderEvent.count({
                where: {
                    orderId: order.id,
                    eventType: "ORDER_CONFIRMED"
                }
            })
        ).toBe(1);

        await expect(
            orderService.cancelOrder(
                buyerA,
                order.id
            )
        ).rejects.toMatchObject({
            statusCode: 409
        });
    });

    it("prevents conflicting confirmation and cancellation", async () => {
        const product = await createProduct(10);

        const { order } = await placeOrder(
            buyerA,
            product.id,
            3
        );

        const results = await Promise.allSettled([
            orderService.confirmOrder(
                buyerA,
                order.id
            ),

            orderService.cancelOrder(
                buyerA,
                order.id
            )
        ]);

        expect(
            results.filter(
                result => result.status === "fulfilled"
            )
        ).toHaveLength(1);

        const latest = await orderService.getOrder(
            buyerA,
            order.id
        );

        if (latest.status === "CONFIRMED") {
            expect(
                await getStock(product.id)
            ).toBe(7);
        } else {
            expect(latest.status).toBe("CANCELLED");

            expect(
                await getStock(product.id)
            ).toBe(10);
        }
    });

    it("releases expired reservations exactly once", async () => {
        const product = await createProduct(10);

        const { order } = await placeOrder(
            buyerA,
            product.id,
            3
        );

        await prisma.inventoryReservation.updateMany({
            where: {
                orderId: order.id
            },

            data: {
                expiresAt: new Date(
                    Date.now() - 60000
                )
            }
        });

        await expect(
            orderService.confirmOrder(
                buyerA,
                order.id
            )
        ).rejects.toMatchObject({
            statusCode: 409
        });

        await Promise.all([
            orderService.expireOrder(order.id),
            orderService.expireOrder(order.id)
        ]);

        const expired = await orderService.getOrder(
            buyerA,
            order.id
        );

        expect(expired.status).toBe("FAILED");

        expect(
            expired.reservations[0]!.status
        ).toBe("RELEASED");

        expect(
            await getStock(product.id)
        ).toBe(10);

        expect(
            await prisma.orderEvent.count({
                where: {
                    orderId: order.id,
                    eventType: "ORDER_EXPIRED"
                }
            })
        ).toBe(1);
    });

    it("does not expire an active reservation early", async () => {
        const product = await createProduct(10);

        const { order } = await placeOrder(
            buyerA,
            product.id,
            2
        );

        const result =
            await orderService.expireOrder(order.id);

        expect(result?.status).toBe("PENDING");

        expect(
            await getStock(product.id)
        ).toBe(8);
    });
});

describe("Redis distributed locks", () => {
    it("releases locks when an operation throws", async () => {
        const resource = `test:${randomUUID()}`;

        await expect(
            distributedLockService.withLocks(
                [resource],

                async () => {
                    throw new Error("Test failure");
                }
            )
        ).rejects.toThrow("Test failure");

        expect(
            await redis.get(`lock:${resource}`)
        ).toBeNull();
    });

    it("preserves another request's lock", async () => {
        const resource = `test:${randomUUID()}`;
        const key = `lock:${resource}`;
        const token = randomUUID();

        await redis.set(
            key,
            token,
            "PX",
            10000
        );

        try {
            await expect(
                distributedLockService.withLocks(
                    [resource],
                    async () => true,
                    {
                        waitTimeoutMs: 200,
                        retryDelayMs: 25
                    }
                )
            ).rejects.toMatchObject({
                statusCode: 503
            });

            expect(
                await redis.get(key)
            ).toBe(token);
        } finally {
            await redis.eval(
                `
                    if redis.call("GET", KEYS[1]) ==
                        ARGV[1] then
                        return redis.call("DEL", KEYS[1])
                    end

                    return 0
                `,
                1,
                key,
                token
            );
        }
    });

    it("renews a lease during a long operation", async () => {
        const resource = `test:${randomUUID()}`;

        await distributedLockService.withLocks(
            [resource],

            async lease => {
                await sleep(1800);

                lease.assertValid();

                expect(
                    await redis.get(`lock:${resource}`)
                ).not.toBeNull();
            },

            {
                ttlMs: 1200
            }
        );

        expect(
            await redis.get(`lock:${resource}`)
        ).toBeNull();
    });

    it("detects lost lock ownership", async () => {
        const resource = `test:${randomUUID()}`;
        const key = `lock:${resource}`;

        const foreignToken = randomUUID();

        try {
            await expect(
                distributedLockService.withLocks(
                    [resource],

                    async lease => {
                        await redis.set(
                            key,
                            foreignToken,
                            "PX",
                            10000
                        );

                        await sleep(800);

                        lease.assertValid();
                    },

                    {
                        ttlMs: 1200
                    }
                )
            ).rejects.toMatchObject({
                statusCode: 503
            });

            expect(
                await redis.get(key)
            ).toBe(foreignToken);
        } finally {
            await redis.eval(
                `
                    if redis.call("GET", KEYS[1]) ==
                        ARGV[1] then
                        return redis.call("DEL", KEYS[1])
                    end

                    return 0
                `,
                1,
                key,
                foreignToken
            );
        }
    });
});
