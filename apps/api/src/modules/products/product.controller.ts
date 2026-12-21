
import type { Request, Response, NextFunction } from "express";
import { productService } from "./product.service.js";
import {
    createProductSchema,
    listProductsSchema,
    productIdSchema,
    updateProductSchema,
    updateStockSchema,
} from "./product.validation.js";

export class ProductController {
    async create(req: Request, res: Response, next: NextFunction) {
        try {
            const input = createProductSchema.parse(req.body);
            const product = await productService.createProduct(input);

            res.status(201).json({
                success: true,
                message: "Product created successfully",
                data: product,
            });
        } catch (error) {
            next(error);
        }
    }

    async list(req: Request, res: Response, next: NextFunction) {
        try {
            const filters = listProductsSchema.parse(req.query);
            const result = await productService.listProducts(filters);

            res.status(200).json({
                success: true,
                data: result,
            });
        } catch (error) {
            next(error);
        }
    }

    async getById(req: Request, res: Response, next: NextFunction) {
        try {
            const { id } = productIdSchema.parse(req.params);
            const product = await productService.getProduct(id);

            res.status(200).json({
                success: true,
                data: product,
            });
        } catch (error) {
            next(error);
        }
    }

    async update(req: Request, res: Response, next: NextFunction) {
        try {
            const { id } = productIdSchema.parse(req.params);
            const input = updateProductSchema.parse(req.body);

            const product = await productService.updateProduct(id, input);

            res.status(200).json({
                success: true,
                message: "Product updated successfully",
                data: product,
            });
        } catch (error) {
            next(error);
        }
    }

    async updateStock(
        req: Request,
        res: Response,
        next: NextFunction
    ) {
        try {
            const { id } =
                productIdSchema.parse(req.params);

            const {
                stock,
                expectedStock
            } = updateStockSchema.parse(req.body);

            const product =
                await productService.updateStock(
                    id,
                    stock,
                    expectedStock
                );

            res.status(200).json({
                success: true,
                message: "Stock updated successfully",
                data: product
            });
        } catch (error) {
            next(error);
        }
    }

    async deactivate(
        req: Request,
        res: Response,
        next: NextFunction,
    ) {
        try {
            const { id } = productIdSchema.parse(req.params);
            const product = await productService.deactivateProduct(id);

            res.status(200).json({
                success: true,
                message: "Product deactivated successfully",
                data: product,
            });
        } catch (error) {
            next(error);
        }
    }
}

export const productController = new ProductController();
