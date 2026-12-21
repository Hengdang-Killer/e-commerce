
import { Prisma } from "@prisma/client";
import {
    productRepository,
    type ProductFilters,
} from "./product.repository.js";
import { AppError } from "../../utils/app-error.js";
import { distributedLockService } from "../../services/distributed-lock.service.js";
import { inventoryService } from "../../services/inventory.service.js";
import { prisma } from "../../config/prisma.js";

export class ProductService {
    async createProduct(input: {
        name: string;
        description?: string;
        price: number;
        stock: number;
    }) {
        return productRepository.create({
            name: input.name,
            description: input.description,
            price: new Prisma.Decimal(input.price),
            stock: input.stock,
        });
    }

    async listProducts(filters: ProductFilters) {
        const { products, total } =
            await productRepository.findMany(filters);

        return {
            products,
            pagination: {
                page: filters.page,
                limit: filters.limit,
                total,
                totalPages: Math.ceil(total / filters.limit),
                hasNextPage: filters.page * filters.limit < total,
                hasPreviousPage: filters.page > 1,
            },
        };
    }

    async getProduct(id: string) {
        const product = await productRepository.findById(id);

        if (!product) {
            throw new AppError("Product not found", 404);
        }

        return product;
    }

    async updateProduct(
        id: string,
        input: {
            name?: string;
            description?: string | null;
            price?: number;
            isActive?: boolean;
        },
    ) {
        const existing = await productRepository.findAdminById(id);

        if (!existing) {
            throw new AppError("Product not found", 404);
        }

        const { price, ...rest } = input;

        return productRepository.update(id, {
            ...rest,
            ...(price !== undefined && {
                price: new Prisma.Decimal(price),
            }),
        });
    }

    async updateStock(
        id: string,
        stock: number,
        expectedStock: number
    ) {
        return distributedLockService.withLocks(
            inventoryService.getLockResources([id]),

            async lease => {
                const product =
                    await prisma.product.findUnique({
                        where: {
                            id
                        }
                    });

                if (!product) {
                    throw new AppError(
                        "Product not found",
                        404
                    );
                }

                if (!product.isActive) {
                    throw new AppError(
                        "Cannot update inactive product",
                        409
                    );
                }

                lease.assertValid();

                const updated =
                    await productRepository.updateStock(
                        id,
                        stock,
                        expectedStock
                    );

                if (!updated) {
                    throw new AppError(
                        "Inventory has changed. Refresh and retry",
                        409
                    );
                }

                return updated;
            }
        );
    }

    async deactivateProduct(id: string) {
        const existing = await productRepository.findAdminById(id);

        if (!existing) {
            throw new AppError("Product not found", 404);
        }

        if (!existing.isActive) {
            throw new AppError("Product is already inactive", 400);
        }

        return productRepository.update(id, {
            isActive: false,
        });
    }
}

export const productService = new ProductService();
