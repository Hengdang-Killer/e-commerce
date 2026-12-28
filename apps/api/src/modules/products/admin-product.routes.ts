
import { Router } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";

import {
    prisma
} from "../../config/prisma.js";

import {
    authenticate
} from "../../middleware/authenticate.js";

import {
    authorize
} from "../../middleware/authorize.js";

const querySchema = z.object({
    page: z.coerce.number()
        .int()
        .min(1)
        .max(10000)
        .default(1),

    limit: z.coerce.number()
        .int()
        .min(1)
        .max(50)
        .default(10),

    search: z.string()
        .trim()
        .max(150)
        .optional(),

    status: z.enum([
        "all",
        "active",
        "inactive"
    ]).default("all")
});

const router: Router = Router();

router.use(
    authenticate,
    authorize("ADMIN")
);

router.get("/", async (req, res, next) => {
    try {
        const {
            page,
            limit,
            search,
            status
        } = querySchema.parse(req.query);

        const where: Prisma.ProductWhereInput = {
            ...(search && {
                name: {
                    contains: search,
                    mode: "insensitive"
                }
            }),

            ...(status !== "all" && {
                isActive: status === "active"
            })
        };

        const [products, total] =
            await prisma.$transaction([
                prisma.product.findMany({
                    where,

                    orderBy: [
                        { createdAt: "desc" },
                        { id: "desc" }
                    ],

                    skip: (page - 1) * limit,
                    take: limit
                }),

                prisma.product.count({ where })
            ], {
                isolationLevel:
                    Prisma.TransactionIsolationLevel
                        .RepeatableRead
            });

        res.json({
            success: true,

            data: {
                products,

                pagination: {
                    page,
                    limit,
                    total,

                    totalPages:
                        Math.ceil(total / limit),

                    hasNextPage:
                        page * limit < total
                }
            }
        });
    } catch (error) {
        next(error);
    }
});

export default router;
