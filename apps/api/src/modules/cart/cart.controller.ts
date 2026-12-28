
import type {
    Request,
    Response,
    NextFunction
} from "express";

import {
    AppError
} from "../../utils/app-error.js";

import {
    CartService,
    cartService
} from "./cart.service.js";

import {
    addCartItemSchema,
    updateCartItemSchema,
    cartProductIdSchema
} from "./cart.validation.js";

export class CartController {
    constructor(
        private readonly service: CartService
    ) { }

    private getBuyerId(
        req: Request
    ): string {
        if (!req.user) {
            throw new AppError(
                "Authentication required",
                401
            );
        }

        if (req.user.role !== "BUYER") {
            throw new AppError(
                "Buyer access required",
                403
            );
        }

        return req.user.id;
    }

    get = async (
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> => {
        try {
            const cart =
                await this.service.getCart(
                    this.getBuyerId(req)
                );

            res.json({
                success: true,
                data: cart
            });
        } catch (error) {
            next(error);
        }
    };

    add = async (
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> => {
        try {
            const input =
                addCartItemSchema.parse(req.body);

            const cart =
                await this.service.addItem(
                    this.getBuyerId(req),
                    input.productId,
                    input.quantity
                );

            res.json({
                success: true,
                data: cart
            });
        } catch (error) {
            next(error);
        }
    };

    update = async (
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> => {
        try {
            const { productId } =
                cartProductIdSchema.parse(
                    req.params
                );

            const { quantity } =
                updateCartItemSchema.parse(
                    req.body
                );

            const cart =
                await this.service.updateItem(
                    this.getBuyerId(req),
                    productId,
                    quantity
                );

            res.json({
                success: true,
                data: cart
            });
        } catch (error) {
            next(error);
        }
    };

    remove = async (
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> => {
        try {
            const { productId } =
                cartProductIdSchema.parse(
                    req.params
                );

            const cart =
                await this.service.removeItem(
                    this.getBuyerId(req),
                    productId
                );

            res.json({
                success: true,
                data: cart
            });
        } catch (error) {
            next(error);
        }
    };

    clear = async (
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> => {
        try {
            await this.service.clearCart(
                this.getBuyerId(req)
            );

            res.json({
                success: true,
                message: "Cart cleared"
            });
        } catch (error) {
            next(error);
        }
    };
}

export const cartController =
    new CartController(cartService);
