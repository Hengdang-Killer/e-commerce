
import {
    setTimeout as sleep
} from "node:timers/promises";

import {
    type PrismaClient
} from "@prisma/client";

import {
    prisma
} from "../config/prisma.js";

import {
    eventsEnv
} from "../config/events.env.js";

import {
    QueueService,
    queueService
} from "../infrastructure/queues/queue.service.js";

export class ReservationRecoveryService {
    private controller?: AbortController;
    private running?: Promise<void>;

    private cursor?: string;

    constructor(
        private readonly db: PrismaClient,

        private readonly queues: QueueService
    ) {}

    async recoverOnce(): Promise<number> {
        const cursor = this.cursor ?? null;

        const orders =
            await this.db.$queryRaw<
                { id: string }[]
            >`
                SELECT o.id

                FROM "Order" AS o

                WHERE o.status = 'PENDING'

                AND (
                    ${cursor}::uuid IS NULL
                    OR o.id > ${cursor}::uuid
                )

                AND EXISTS (
                    SELECT 1

                    FROM "InventoryReservation" AS r

                    WHERE r."orderId" = o.id

                    AND r.status = 'ACTIVE'

                    AND r."expiresAt" <=
                        clock_timestamp()
                )

                ORDER BY o.id

                LIMIT ${
                    eventsEnv
                        .RESERVATION_RECOVERY_BATCH_SIZE
                }
            `;

        let recovered = 0;

        for (const order of orders) {
            try {
                await this.queues.recoverExpiration(
                    order.id
                );

                recovered++;
            } catch (error) {
                console.error(
                    "Reservation recovery failed:",
                    order.id,
                    error
                );
            }
        }

        const lastOrder = orders.at(-1);

        this.cursor =
            orders.length ===
                eventsEnv
                    .RESERVATION_RECOVERY_BATCH_SIZE

                ? lastOrder?.id
                : undefined;

        return recovered;
    }

    start(): void {
        if (this.running) {
            return;
        }

        this.controller =
            new AbortController();

        this.running = this.run(
            this.controller.signal
        );
    }

    private async run(
        signal: AbortSignal
    ): Promise<void> {
        while (!signal.aborted) {
            try {
                await this.recoverOnce();
            } catch (error) {
                console.error(
                    "Reservation recovery error:",
                    error
                );
            }

            try {
                await sleep(
                    eventsEnv
                        .RESERVATION_RECOVERY_INTERVAL_MS,

                    undefined,

                    { signal }
                );
            } catch {
                if (signal.aborted) {
                    break;
                }
            }
        }
    }

    async stop(): Promise<void> {
        this.controller?.abort();

        await this.running;

        this.running = undefined;
        this.controller = undefined;
    }
}

export const reservationRecoveryService =
    new ReservationRecoveryService(
        prisma,
        queueService
    );
