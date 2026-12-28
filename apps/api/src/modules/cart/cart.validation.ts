
import { z } from "zod";

export const addCartItemSchema = z.object({
    productId: z.string().uuid(),
    quantity: z.number()
        .int()
        .min(1)
        .max(100)
}).strict();

export const updateCartItemSchema = z.object({
    quantity: z.number()
        .int()
        .min(1)
        .max(100)
}).strict();

export const cartProductIdSchema = z.object({
    productId: z.string().uuid()
});
