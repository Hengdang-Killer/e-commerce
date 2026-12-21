
import { z } from "zod";

export const createProductSchema = z.object({
    name: z.string().trim().min(2).max(150),
    description: z.string().trim().max(2000).optional(),
    price: z.coerce.number().positive().finite(),
    stock: z.coerce.number().int().min(0).max(1_000_000),
});

export const updateProductSchema = z.object({
    name: z.string().trim().min(2).max(150).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    price: z.coerce.number().positive().finite().optional(),
    isActive: z.boolean().optional(),
}).refine(
    (data) => Object.keys(data).length > 0,
    { message: "At least one field must be provided" },
);

export const updateStockSchema = z.object({
    stock: z.number()
        .int()
        .min(0)
        .max(1000000),

    expectedStock: z.number()
        .int()
        .min(0)
        .max(2147483647)
}).strict();

export const productIdSchema = z.object({
    id: z.string().uuid(),
});

export const listProductsSchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(10),
    search: z.string().trim().max(150).optional(),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    sortBy: z.enum(["price", "createdAt", "name"]).default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
    inStock: z.enum(["true", "false"]).optional(),
}).refine(
    (data) =>
        data.minPrice === undefined ||
        data.maxPrice === undefined ||
        data.minPrice <= data.maxPrice,
    {
        message: "minPrice cannot exceed maxPrice",
        path: ["minPrice"],
    },
);
