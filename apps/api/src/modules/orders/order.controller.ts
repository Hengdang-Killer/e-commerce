
import type {
    Request,
    Response,
    NextFunction
} from "express";

import {
    OrderService,
    orderService
} from "./order.service.js";

import type {
    OrderWithDetails
} from "./order.types.js";

import {
    createOrderSchema,
    idempotencyKeySchema,
    orderIdSchema,
    listOrdersSchema
} from "./order.validation.js";

import { AppError } from "../../utils/app-error.js";

export class OrderController {
    constructor(
        private readonly service: OrderService
    ) { }

    private getUserId(req: Request): string {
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

    private serialize(order: OrderWithDetails) {
        return {
            id: order.id,
            status: order.status,

            totalAmount:
                order.totalAmount.toFixed(2),

            currency: "INR",
            createdAt: order.createdAt,
            updatedAt: order.updatedAt,
            confirmedAt: order.confirmedAt,
            cancelledAt: order.cancelledAt,

            items: order.items.map(item => ({
                id: item.id,
                productId: item.productId,
                quantity: item.quantity,

                unitPrice:
                    item.unitPrice.toFixed(2),

                subtotal:
                    item.unitPrice
                        .mul(item.quantity)
                        .toFixed(2)
            })),

            reservations:
                order.reservations.map(reservation => ({
                    productId: reservation.productId,
                    quantity: reservation.quantity,
                    status: reservation.status,
                    expiresAt: reservation.expiresAt
                }))
        };
    }

    create = async (
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> => {
        try {
            const userId = this.getUserId(req);

            const { items } =
                createOrderSchema.parse(req.body);

            const idempotencyKey =
                idempotencyKeySchema.parse(
                    req.get("Idempotency-Key")
                );

            const result =
                await this.service.placeOrder({
                    userId,
                    idempotencyKey,
                    items
                });

            res.setHeader(
                "Idempotency-Replayed",
                String(result.replayed)
            );

            res.setHeader(
                "Location",
                `/api/orders/${result.order.id}`
            );

            res.status(
                result.replayed ? 200 : 201
            ).json({
                success: true,

                message: result.replayed
                    ? "Existing order returned"
                    : "Order placed successfully",

                data: this.serialize(result.order)
            });
        } catch (error) {
            next(error);
        }
    };

    list = async (
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> => {
        try {
            const userId = this.getUserId(req);

            const pagination =
                listOrdersSchema.parse(req.query);

            const result =
                await this.service.listOrders(
                    userId,
                    pagination
                );

            res.status(200).json({
                success: true,

                data: {
                    orders: result.orders.map(
                        order => this.serialize(order)
                    ),

                    pagination: result.pagination
                }
            });
        } catch (error) {
            next(error);
        }
    };

    getById = async (
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> => {
        try {
            const userId = this.getUserId(req);

            const { id } =
                orderIdSchema.parse(req.params);

            const order =
                await this.service.getOrder(
                    userId,
                    id
                );

            res.status(200).json({
                success: true,
                data: this.serialize(order)
            });
        } catch (error) {
            next(error);
        }
    };

    confirm = async (
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> => {
        try {
            const userId = this.getUserId(req);

            const { id } =
                orderIdSchema.parse(req.params);

            const order =
                await this.service.confirmOrder(
                    userId,
                    id
                );

            res.status(200).json({
                success: true,
                message: "Order confirmed",
                data: this.serialize(order)
            });
        } catch (error) {
            next(error);
        }
    };

    cancel = async (
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> => {
        try {
            const userId = this.getUserId(req);

            const { id } =
                orderIdSchema.parse(req.params);

            const order =
                await this.service.cancelOrder(
                    userId,
                    id
                );

            res.status(200).json({
                success: true,
                message: "Order cancelled",
                data: this.serialize(order)
            });
        } catch (error) {
            next(error);
        }
    };
}

export const orderController =
    new OrderController(orderService);
