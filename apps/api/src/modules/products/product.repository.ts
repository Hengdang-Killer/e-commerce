
import {
    Prisma,
    type Product,
} from "@prisma/client";
import { prisma } from "../../config/prisma.js";

export type ProductFilters = {
    page: number;
    limit: number;
    search?: string;
    minPrice?: number;
    maxPrice?: number;
    sortBy: "price" | "createdAt" | "name";
    sortOrder: "asc" | "desc";
    inStock?: "true" | "false";
};

export class ProductRepository {
    async create(data: Prisma.ProductCreateInput): Promise<Product> {
        return prisma.product.create({ data });
    }

    async findById(id: string): Promise<Product | null> {
        return prisma.product.findFirst({
            where: {
                id,
                isActive: true,
            },
        });
    }

    async findAdminById(id: string): Promise<Product | null> {
        return prisma.product.findUnique({
            where: { id },
        });
    }

    async findMany(filters: ProductFilters) {
        const {
            page,
            limit,
            search,
            minPrice,
            maxPrice,
            sortBy,
            sortOrder,
            inStock,
        } = filters;

        const where: Prisma.ProductWhereInput = {
            isActive: true,

            ...(search && {
                name: {
                    contains: search,
                    mode: "insensitive",
                },
            }),

            ...((minPrice !== undefined || maxPrice !== undefined) && {
                price: {
                    ...(minPrice !== undefined && { gte: minPrice }),
                    ...(maxPrice !== undefined && { lte: maxPrice }),
                },
            }),

            ...(inStock === "true" && {
                stock: { gt: 0 },
            }),

            ...(inStock === "false" && {
                stock: 0,
            }),
        };

        const orderBy: Prisma.ProductOrderByWithRelationInput = {
            [sortBy]: sortOrder,
        };

        const [products, total] = await prisma.$transaction([
            prisma.product.findMany({
                where,
                orderBy,
                skip: (page - 1) * limit,
                take: limit,
            }),

            prisma.product.count({ where }),
        ]);

        return { products, total };
    }

    async update(
        id: string,
        data: Prisma.ProductUpdateInput,
    ): Promise<Product> {
        return prisma.product.update({
            where: { id },
            data,
        });
    }

    async updateStock(
        id: string,
        stock: number,
        expectedStock: number
    ) {
        return prisma.$transaction(async tx => {
            const updated =
                await tx.product.updateMany({
                    where: {
                        id,
                        isActive: true,
                        stock: expectedStock
                    },

                    data: {
                        stock
                    }
                });

            if (updated.count !== 1) {
                return null;
            }

            return tx.product.findUniqueOrThrow({
                where: {
                    id
                }
            });
        });
    }
}

export const productRepository = new ProductRepository();
