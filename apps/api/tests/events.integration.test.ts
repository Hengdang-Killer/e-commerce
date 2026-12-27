
import {
    randomUUID
} from "node:crypto";

import {
    beforeAll,
    afterAll,
    describe,
    it,
    expect
} from "vitest";

import {
    assertTestEnvironment,
    waitFor
} from "./test-environment.js";

assertTestEnvironment();

const runId = randomUUID();

// Isolate Kafka and queue resources for this run.
process.env.KAFKA_TOPIC_PREFIX =
    `ecommerce-test-${runId}`;

process.env.KAFKA_CONSUMER_GROUP =
    `ecommerce-test-${runId}`;

process.env.QUEUE_PREFIX =
    `ecommerce-test-${runId}`;

const { prisma } = await import(
    "../src/config/prisma.js"
);

const { redis } = await import(
    "../src/config/redis.js"
);

const { lockRedis } = await import(
    "../src/services/distributed-lock.service.js"
);

const { orderService } = await import(
    "../src/modules/orders/order.service.js"
);

const {
    notificationService
} = await import(
    "../src/modules/notifications/notification.service.js"
);

const {
    kafka,
    kafkaTopics
} = await import(
    "../src/infrastructure/kafka/kafka.client.js"
);

const { kafkaAdminService } = await import(
    "../src/infrastructure/kafka/kafka.admin.js"
);

const { kafkaProducerService } = await import(
    "../src/infrastructure/kafka/kafka.producer.js"
);

const { kafkaConsumerService } = await import(
    "../src/infrastructure/kafka/kafka.consumer.js"
);

const { outboxPublisher } = await import(
    "../src/events/outbox.publisher.js"
);

const { outboxRepository } = await import(
    "../src/events/outbox.repository.js"
);

const { queueService } = await import(
    "../src/infrastructure/queues/queue.service.js"
);

const { notificationWorker } = await import(
    "../src/workers/notification.worker.js"
);

const { expirationWorker } = await import(
    "../src/workers/expiration.worker.js"
);

const {
    reservationRecoveryService
} = await import(
    "../src/workers/reservation-recovery.service.js"
);

const { socketEmitterService } = await import(
    "../src/infrastructure/websocket/socket.emitter.js"
);

const { orderEventSchema } = await import(
    "../src/events/order-events.js"
);

let buyerId: string;
let otherBuyerId: string;

const userIds: string[] = [];
const productIds: string[] = [];

async function createBuyer(): Promise<string> {
    const user = await prisma.user.create({
        data: {
            email:
                `${randomUUID()}@test.example`,

            passwordHash:
                "unused-test-password-hash",

            role: "BUYER"
        }
    });

    userIds.push(user.id);

    return user.id;
}

async function createOrder() {
    const product =
        await prisma.product.create({
            data: {
                name:
                    `Test product ${randomUUID()}`,

                price: "100.00",
                stock: 10,
                isActive: true
            }
        });

    productIds.push(product.id);

    const { order } =
        await orderService.placeOrder({
            userId: buyerId,

            idempotencyKey: randomUUID(),

            items: [{
                productId: product.id,
                quantity: 2
            }]
        });

    const event =
        await prisma.orderEvent.findFirstOrThrow({
            where: {
                orderId: order.id,
                eventType: "ORDER_CREATED"
            }
        });

    return {
        product,
        order,
        event
    };
}

beforeAll(async () => {
    await prisma.$connect();

    await waitFor(async () =>
        redis.status === "ready" &&
        lockRedis.status === "ready"
    );

    await queueService.ready();

    await kafkaAdminService.initialize();

    await kafkaProducerService.connect();

    await notificationWorker.start();
    await expirationWorker.start();

    await kafkaConsumerService.start();

    buyerId = await createBuyer();
    otherBuyerId = await createBuyer();
}, 60000);

afterAll(async () => {
    try {
        await outboxPublisher.stop();

        await reservationRecoveryService.stop();

        await kafkaConsumerService.stop();

        await kafkaConsumerService.disconnect();

        await notificationWorker.close();

        await expirationWorker.close();

        // Only delete this run's randomly
        // namespaced test queues.
        await queueService
            .notificationQueue.obliterate({
                force: true
            });

        await queueService
            .expirationQueue.obliterate({
                force: true
            });

        await kafkaProducerService.disconnect();

        const admin = kafka.admin();

        await admin.connect();

        try {
            await admin.deleteGroups([
                process.env.KAFKA_CONSUMER_GROUP!
            ]);

            await admin.deleteTopics({
                topics: [
                    kafkaTopics.orderEvents,
                    kafkaTopics.deadLetter
                ]
            });
        } finally {
            await admin.disconnect();
        }

        const orders =
            await prisma.order.findMany({
                where: {
                    userId: {
                        in: userIds
                    }
                },

                select: {
                    id: true
                }
            });

        const orderIds =
            orders.map(order => order.id);

        await prisma.$transaction([
            prisma.notification.deleteMany({
                where: {
                    userId: {
                        in: userIds
                    }
                }
            }),

            prisma.orderEvent.deleteMany({
                where: {
                    orderId: {
                        in: orderIds
                    }
                }
            }),

            prisma.inventoryReservation.deleteMany({
                where: {
                    orderId: {
                        in: orderIds
                    }
                }
            }),

            prisma.orderItem.deleteMany({
                where: {
                    orderId: {
                        in: orderIds
                    }
                }
            }),

            prisma.order.deleteMany({
                where: {
                    id: {
                        in: orderIds
                    }
                }
            }),

            prisma.product.deleteMany({
                where: {
                    id: {
                        in: productIds
                    }
                }
            }),

            prisma.user.deleteMany({
                where: {
                    id: {
                        in: userIds
                    }
                }
            })
        ]);
    } finally {
        await queueService.close();

        socketEmitterService.close();

        await prisma.$disconnect();

        redis.disconnect();
        lockRedis.disconnect();
    }
}, 60000);

describe("Event-driven order processing", () => {
    it("publishes an outbox event and creates a notification", async () => {
        const { event } = await createOrder();

        await outboxPublisher.publishOnce();

        await waitFor(async () => {
            const notification =
                await prisma.notification.findUnique({
                    where: {
                        eventId: event.id
                    }
                });

            return notification !== null;
        });

        const updated =
            await prisma.orderEvent.findUniqueOrThrow({
                where: {
                    id: event.id
                }
            });

        expect(updated.publishedAt)
            .not.toBeNull();

        expect(updated.claimToken)
            .toBeNull();

        const notification =
            await prisma.notification.findUniqueOrThrow({
                where: {
                    eventId: event.id
                }
            });

        expect(notification.userId)
            .toBe(buyerId);

        expect(notification.type)
            .toBe("ORDER_CREATED");
    });

    it("deduplicates concurrent notification processing", async () => {
        const { event } = await createOrder();

        const [first, second] =
            await Promise.all([
                notificationService.processEvent(
                    event.id
                ),

                notificationService.processEvent(
                    event.id
                )
            ]);

        expect(first.notification.id)
            .toBe(second.notification.id);

        expect(
            await prisma.notification.count({
                where: {
                    eventId: event.id
                }
            })
        ).toBe(1);
    });

    it("deduplicates duplicate Kafka deliveries", async () => {
        const { event } = await createOrder();

        const envelope =
            orderEventSchema.parse({
                eventId: event.id,
                eventType: event.eventType,
                orderId: event.orderId,

                createdAt:
                    event.createdAt.toISOString(),

                payload: event.payload
            });

        await kafkaProducerService
            .publishOrderEvent(envelope);

        await kafkaProducerService
            .publishOrderEvent(envelope);

        await waitFor(async () => {
            const count =
                await prisma.notification.count({
                    where: {
                        eventId: event.id
                    }
                });

            return count === 1;
        });

        expect(
            await prisma.notification.count({
                where: {
                    eventId: event.id
                }
            })
        ).toBe(1);
    });

    it("uses exclusive outbox claims", async () => {
        const { event } = await createOrder();

        const firstToken = randomUUID();
        const secondToken = randomUUID();

        const [first, second] =
            await Promise.all([
                outboxRepository.claimBatch(
                    firstToken
                ),

                outboxRepository.claimBatch(
                    secondToken
                )
            ]);

        try {
            const firstIds =
                first.map(item => item.id);

            const secondIds =
                second.map(item => item.id);

            expect(
                firstIds.filter(
                    id => secondIds.includes(id)
                )
            ).toHaveLength(0);

            expect(
                [...firstIds, ...secondIds]
            ).toContain(event.id);
        } finally {
            await prisma.orderEvent.updateMany({
                where: {
                    claimToken: {
                        in: [
                            firstToken,
                            secondToken
                        ]
                    }
                },

                data: {
                    claimToken: null,
                    claimedUntil: null
                }
            });
        }
    });

    it("rejects notification access by another buyer", async () => {
        const { event } = await createOrder();

        const result =
            await notificationService.processEvent(
                event.id
            );

        await expect(
            notificationService.markRead(
                otherBuyerId,

                result.notification.id
            )
        ).rejects.toMatchObject({
            statusCode: 404
        });
    });

    it("marks notifications as read idempotently", async () => {
        const { event } = await createOrder();

        const { notification } =
            await notificationService.processEvent(
                event.id
            );

        const first =
            await notificationService.markRead(
                buyerId,
                notification.id
            );

        const second =
            await notificationService.markRead(
                buyerId,
                notification.id
            );

        expect(first.readAt).not.toBeNull();

        expect(second.readAt)
            .toEqual(first.readAt);
    });

    it("recovers overdue inventory reservations", async () => {
        const { product, order } =
            await createOrder();

        await prisma.inventoryReservation
            .updateMany({
                where: {
                    orderId: order.id
                },

                data: {
                    expiresAt:
                        new Date(Date.now() - 60000)
                }
            });

        await reservationRecoveryService
            .recoverOnce();

        await waitFor(async () => {
            const latest =
                await prisma.order.findUnique({
                    where: {
                        id: order.id
                    }
                });

            return latest?.status === "FAILED";
        });

        const updated =
            await prisma.product.findUniqueOrThrow({
                where: {
                    id: product.id
                }
            });

        expect(updated.stock).toBe(10);

        expect(
            await prisma.orderEvent.count({
                where: {
                    orderId: order.id,
                    eventType: "ORDER_EXPIRED"
                }
            })
        ).toBe(1);
    });

    it("does not expire confirmed orders", async () => {
        const { product, order } =
            await createOrder();

        await orderService.confirmOrder(
            buyerId,
            order.id
        );

        await queueService.scheduleExpiration(
            order.id,
            new Date()
        );

        await waitFor(async () => {
            const job =
                await queueService.expirationQueue
                    .getJob(
                        `expiration-${order.id}`
                    );

            return (
                await job?.getState()
            ) === "completed";
        });

        const latest =
            await orderService.getOrder(
                buyerId,
                order.id
            );

        expect(latest.status)
            .toBe("CONFIRMED");

        const updated =
            await prisma.product.findUniqueOrThrow({
                where: {
                    id: product.id
                }
            });

        expect(updated.stock).toBe(8);
    });

    it("recovers expired outbox claims", async () => {
        const { event } = await createOrder();

        const expiredToken = randomUUID();

        await prisma.orderEvent.update({
            where: {
                id: event.id
            },

            data: {
                claimToken: expiredToken,

                claimedUntil:
                    new Date(Date.now() - 1000)
            }
        });

        const token = randomUUID();

        try {
            const claimed =
                await outboxRepository.claimBatch(
                    token
                );

            expect(
                claimed.map(item => item.id)
            ).toContain(event.id);

            const updated =
                await prisma.orderEvent
                    .findUniqueOrThrow({
                        where: {
                            id: event.id
                        }
                    });

            expect(updated.claimToken)
                .toBe(token);
        } finally {
            await prisma.orderEvent.updateMany({
                where: {
                    claimToken: token
                },

                data: {
                    claimToken: null,
                    claimedUntil: null
                }
            });
        }
    });
});
