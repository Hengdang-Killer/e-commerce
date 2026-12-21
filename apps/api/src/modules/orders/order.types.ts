
import type { Prisma } from "@prisma/client";

export interface OrderItemInput {
    productId: string;
    quantity: number;
}

export interface PlaceOrderInput {
    userId: string;
    idempotencyKey: string;
    items: OrderItemInput[];
}

export interface OrderPagination {
    page: number;
    limit: number;
}

export type OrderAction =
    | "CONFIRM"
    | "CANCEL"
    | "EXPIRE";

export const orderInclude = {
    items: true,
    reservations: true
} satisfies Prisma.OrderInclude;

export type OrderWithDetails =
    Prisma.OrderGetPayload<{
        include: typeof orderInclude
    }>;

export interface PlaceOrderResult {
    order: OrderWithDetails;
    replayed: boolean;
}
