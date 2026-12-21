
import { randomUUID, randomInt } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import type { Redis } from "ioredis";

import { redis } from "../config/redis.js";
import { AppError } from "../utils/app-error.js";

const ACQUIRE_SCRIPT = `
    for i = 1, #KEYS do
        if redis.call("EXISTS", KEYS[i]) == 1 then
            return 0
        end
    end

    for i = 1, #KEYS do
        redis.call(
            "SET",
            KEYS[i],
            ARGV[1],
            "PX",
            ARGV[2]
        )
    end

    return 1
`;

const RELEASE_SCRIPT = `
    local released = 0

    for i = 1, #KEYS do
        if redis.call("GET", KEYS[i]) == ARGV[1] then
            released = released +
                redis.call("DEL", KEYS[i])
        end
    end

    return released
`;

const RENEW_SCRIPT = `
    for i = 1, #KEYS do
        if redis.call("GET", KEYS[i]) ~= ARGV[1] then
            return 0
        end
    end

    for i = 1, #KEYS do
        redis.call("PEXPIRE", KEYS[i], ARGV[2])
    end

    return 1
`;

export interface LockOptions {
    ttlMs: number;
    waitTimeoutMs: number;
    retryDelayMs: number;
}

export interface LockLease {
    assertValid(): void;
}

const DEFAULT_OPTIONS: LockOptions = {
    ttlMs: 15000,
    waitTimeoutMs: 2500,
    retryDelayMs: 50
};

export class DistributedLockService {
    constructor(
        private readonly client: Redis
    ) { }

    private async release(
        keys: string[],
        token: string
    ): Promise<void> {
        try {
            await this.client.eval(
                RELEASE_SCRIPT,
                keys.length,
                ...keys,
                token
            );
        } catch (error) {
            console.error(
                "Lock release failed:",
                error
            );
        }
    }

    async withLocks<T>(
        resources: string[],
        operation: (lease: LockLease) => Promise<T>,
        options: Partial<LockOptions> = {}
    ): Promise<T> {
        const config = {
            ...DEFAULT_OPTIONS,
            ...options
        };

        const keys = [...new Set(resources)]
            .sort()
            .map(resource => `lock:${resource}`);

        if (
            keys.length === 0 ||
            !Number.isSafeInteger(config.ttlMs) ||
            config.ttlMs < 1000 ||
            !Number.isSafeInteger(config.waitTimeoutMs) ||
            config.waitTimeoutMs <= 0 ||
            !Number.isSafeInteger(config.retryDelayMs) ||
            config.retryDelayMs <= 0
        ) {
            throw new Error("Invalid lock configuration");
        }

        const token = randomUUID();

        const deadline =
            performance.now() + config.waitTimeoutMs;

        let expiresAt = 0;

        while (true) {
            const startedAt = performance.now();

            if (startedAt >= deadline) {
                throw new AppError(
                    "Resource is busy. Please retry",
                    503
                );
            }

            let acquired: number;

            try {
                acquired = Number(
                    await this.client.eval(
                        ACQUIRE_SCRIPT,
                        keys.length,
                        ...keys,
                        token,
                        config.ttlMs
                    )
                );
            } catch (error) {
                await this.release(keys, token);

                console.error(
                    "Lock acquisition failed:",
                    error
                );

                throw new AppError(
                    "Inventory coordination unavailable",
                    503
                );
            }

            if (acquired === 1) {
                expiresAt = startedAt + config.ttlMs;

                if (
                    performance.now() >= expiresAt ||
                    performance.now() >= deadline
                ) {
                    await this.release(keys, token);

                    throw new AppError(
                        "Lock acquisition timed out",
                        503
                    );
                }

                break;
            }

            await sleep(
                config.retryDelayMs + randomInt(0, 50)
            );
        }

        let lost = false;
        let stopped = false;
        let renewal: Promise<void> | undefined;

        const renew = async (): Promise<void> => {
            const startedAt = performance.now();

            if (startedAt >= expiresAt) {
                lost = true;
                return;
            }

            try {
                const renewed = Number(
                    await this.client.eval(
                        RENEW_SCRIPT,
                        keys.length,
                        ...keys,
                        token,
                        config.ttlMs
                    )
                );

                if (
                    renewed !== 1 ||
                    performance.now() >= expiresAt
                ) {
                    lost = true;
                    return;
                }

                expiresAt = startedAt + config.ttlMs;
            } catch (error) {
                lost = true;

                console.error(
                    "Lock renewal failed:",
                    error
                );
            }
        };

        const timer = setInterval(() => {
            if (lost || stopped || renewal) {
                return;
            }

            renewal = renew().finally(() => {
                renewal = undefined;
            });
        }, Math.floor(config.ttlMs / 3));

        timer.unref();

        const lease: LockLease = {
            assertValid(): void {
                if (
                    lost ||
                    stopped ||
                    performance.now() >= expiresAt
                ) {
                    throw new AppError(
                        "Distributed lock lease expired",
                        503
                    );
                }
            }
        };

        try {
            lease.assertValid();

            return await operation(lease);
        } finally {
            stopped = true;

            clearInterval(timer);

            if (renewal) {
                await renewal;
            }

            await this.release(keys, token);
        }
    }
}

export const lockRedis = redis.duplicate({
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    commandTimeout: 2000
});

lockRedis.on("error", (error: Error) => {
    console.error(
        "Lock Redis connection error:",
        error.message
    );
});

export const distributedLockService =
    new DistributedLockService(lockRedis);
