
import {
    type OrderEvent,
    type PrismaClient
} from "@prisma/client";

import {
    prisma
} from "../config/prisma.js";

import {
    eventsEnv
} from "../config/events.env.js";

export class OutboxRepository {
    constructor(
        private readonly db: PrismaClient
    ) {}

    async claimBatch(
        token: string
    ): Promise<OrderEvent[]> {
        return this.db.$queryRaw<OrderEvent[]>`
            WITH candidates AS (
                SELECT e.id
                FROM "OrderEvent" AS e

                WHERE e."publishedAt" IS NULL

                AND e."nextAttemptAt" <= clock_timestamp()

                AND (
                    e."claimedUntil" IS NULL
                    OR e."claimedUntil" <= clock_timestamp()
                )

                AND NOT EXISTS (
                    SELECT 1
                    FROM "OrderEvent" AS earlier

                    WHERE earlier."orderId" = e."orderId"

                    AND earlier."publishedAt" IS NULL

                    AND (
                        earlier."createdAt",
                        earlier.id
                    ) < (
                        e."createdAt",
                        e.id
                    )
                )

                ORDER BY e."createdAt", e.id

                LIMIT ${eventsEnv.OUTBOX_BATCH_SIZE}

                FOR UPDATE OF e SKIP LOCKED
            )

            UPDATE "OrderEvent" AS event

            SET
                "claimToken" = ${token}::uuid,

                "claimedUntil" =
                    clock_timestamp() +
                    (
                        ${eventsEnv.OUTBOX_CLAIM_TTL_MS}
                        * interval '1 millisecond'
                    ),

                attempts = event.attempts + 1

            FROM candidates

            WHERE event.id = candidates.id

            RETURNING event.*
        `;
    }

    async renewClaim(
        eventId: string,
        token: string
    ): Promise<boolean> {
        const count = await this.db.$executeRaw`
            UPDATE "OrderEvent"

            SET "claimedUntil" =
                clock_timestamp() +
                (
                    ${eventsEnv.OUTBOX_CLAIM_TTL_MS}
                    * interval '1 millisecond'
                )

            WHERE id = ${eventId}::uuid

            AND "claimToken" = ${token}::uuid

            AND "publishedAt" IS NULL

            AND "claimedUntil" > clock_timestamp()
        `;

        return count === 1;
    }

    async markPublished(
        eventId: string,
        token: string
    ): Promise<boolean> {
        const result =
            await this.db.orderEvent.updateMany({
                where: {
                    id: eventId,
                    claimToken: token,
                    publishedAt: null
                },

                data: {
                    publishedAt: new Date(),
                    claimToken: null,
                    claimedUntil: null,
                    lastError: null
                }
            });

        return result.count === 1;
    }

    async markFailed(
        eventId: string,
        token: string,
        attempts: number,
        error: unknown
    ): Promise<void> {
        const backoff = Math.min(
            300000,
            1000 * Math.pow(
                2,
                Math.min(attempts - 1, 9)
            )
        );

        const jitter =
            Math.floor(Math.random() * 1000);

        const message =
            error instanceof Error
                ? error.message
                : String(error);

        await this.db.orderEvent.updateMany({
            where: {
                id: eventId,
                claimToken: token,
                publishedAt: null
            },

            data: {
                claimToken: null,
                claimedUntil: null,

                lastError: message.slice(0, 1000),

                nextAttemptAt: new Date(
                    Date.now() + backoff + jitter
                )
            }
        });
    }
}

export const outboxRepository =
    new OutboxRepository(prisma);
