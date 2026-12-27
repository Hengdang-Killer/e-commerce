
import {
    createServer
} from "node:http";

import type {
    AddressInfo
} from "node:net";

import {
    randomUUID
} from "node:crypto";

import {
    describe,
    beforeAll,
    afterAll,
    it,
    expect
} from "vitest";

import {
    io,
    type Socket
} from "socket.io-client";

import {
    assertTestEnvironment
} from "./test-environment.js";

assertTestEnvironment();

process.env.SOCKET_REDIS_KEY =
    `ecommerce-test-socket-${randomUUID()}`;

const { prisma } = await import(
    "../src/config/prisma.js"
);

const { redis } = await import(
    "../src/config/redis.js"
);

const { tokenService } = await import(
    "../src/services/token.service.js"
);

const { socketServer } = await import(
    "../src/infrastructure/websocket/socket.server.js"
);

const { socketEmitterService } = await import(
    "../src/infrastructure/websocket/socket.emitter.js"
);

const httpServer = createServer();

const clients: Socket[] = [];

const userIds: string[] = [];

let url: string;

let userAId: string;
let userBId: string;

let tokenA: string;
let tokenB: string;

async function createUser() {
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

    const token =
        await tokenService.generateAccessToken({
            id: user.id,
            role: user.role
        });

    return {
        id: user.id,
        token
    };
}

function createClient(
    token?: string
): Socket {
    const client = io(url, {
        transports: ["websocket"],

        forceNew: true,
        autoConnect: false,
        reconnection: false,

        auth: token
            ? { token }
            : {}
    });

    clients.push(client);

    return client;
}

function connect(
    client: Socket
): Promise<void> {
    return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
            cleanup();

            reject(
                new Error(
                    "Socket connection timeout"
                )
            );
        }, 5000);

        function cleanup() {
            clearTimeout(timeout);

            client.off(
                "socket.ready",
                onReady
            );

            client.off(
                "connect_error",
                onError
            );
        }

        function onReady() {
            cleanup();
            resolve();
        }

        function onError(error: Error) {
            cleanup();
            reject(error);
        }

        client.once(
            "socket.ready",
            onReady
        );

        client.once(
            "connect_error",
            onError
        );

        client.connect();
    });
}

beforeAll(async () => {
    await prisma.$connect();

    const userA = await createUser();
    const userB = await createUser();

    userAId = userA.id;
    userBId = userB.id;

    tokenA = userA.token;
    tokenB = userB.token;

    await socketServer.initialize(
        httpServer
    );

    await new Promise<void>(resolve => {
        httpServer.listen(
            0,
            "127.0.0.1",
            resolve
        );
    });

    const address =
        httpServer.address() as AddressInfo;

    url =
        `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
    for (const client of clients) {
        client.disconnect();
    }

    await socketServer.close();

    socketEmitterService.close();

    try {
        await prisma.user.deleteMany({
            where: {
                id: {
                    in: userIds
                }
            }
        });
    } finally {
        await prisma.$disconnect();

        redis.disconnect();
    }
});

describe("Socket.IO authentication", () => {
    it("rejects missing access tokens", async () => {
        const client = createClient();

        await expect(
            connect(client)
        ).rejects.toThrow("Unauthorized");
    });

    it("rejects invalid access tokens", async () => {
        const client =
            createClient("invalid-token");

        await expect(
            connect(client)
        ).rejects.toThrow("Unauthorized");
    });

    it("accepts a valid authenticated buyer", async () => {
        const client =
            createClient(tokenA);

        await connect(client);

        expect(client.connected)
            .toBe(true);
    });

    it("delivers events only to the authenticated owner", async () => {
        const clientA =
            createClient(tokenA);

        const clientB =
            createClient(tokenB);

        await Promise.all([
            connect(clientA),
            connect(clientB)
        ]);

        let receivedByB = false;

        const eventId = randomUUID();

        clientB.on(
            "order.updated",

            event => {
                if (
                    event.eventId === eventId
                ) {
                    receivedByB = true;
                }
            }
        );

        const receivedByA =
            new Promise<{
                eventId: string;
                orderId: string;
            }>((resolve, reject) => {
                const timeout = setTimeout(() => {
                    reject(
                        new Error(
                            "Order event timeout"
                        )
                    );
                }, 5000);

                clientA.once(
                    "order.updated",

                    event => {
                        clearTimeout(timeout);

                        resolve(event);
                    }
                );
            });

        const orderId = randomUUID();

        socketEmitterService.emitOrderUpdate({
            eventId,
            orderId,
            eventType: "ORDER_CONFIRMED",

            createdAt:
                new Date().toISOString(),

            payload: {
                version: 1,
                orderId,
                userId: userAId,

                status: "CONFIRMED",

                currency: "INR",
                totalAmount: "100.00",

                occurredAt:
                    new Date().toISOString()
            }
        });

        const event = await receivedByA;

        expect(event.eventId)
            .toBe(eventId);

        expect(event.orderId)
            .toBe(orderId);

        await new Promise(
            resolve => setTimeout(resolve, 300)
        );

        expect(receivedByB).toBe(false);

        expect(userAId)
            .not.toBe(userBId);
    });
});