
import { z } from "zod";

export const createOrderSchema = z.object({
    items: z.array(
        z.object({
            productId: z.string().uuid(),
            quantity: z.number().int().min(1).max(100)
        }).strict()
    ).min(1).max(20)
}).strict();

export const orderIdSchema = z.object({
    id: z.string().uuid()
});

export const idempotencyKeySchema = z.string()
    .min(16)
    .max(128)
    .regex(/^[a-zA-Z0-9_-]+$/);

export const listOrdersSchema = z.object({
    page: z.coerce.number()
        .int()
        .min(1)
        .max(10000)
        .default(1),

    limit: z.coerce.number()
        .int()
        .min(1)
        .max(50)
        .default(10)
});
