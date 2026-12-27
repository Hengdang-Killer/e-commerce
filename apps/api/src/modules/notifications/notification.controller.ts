
import type {
    Request,
    Response,
    NextFunction
} from "express";

import { z } from "zod";

import {
    AppError
} from "../../utils/app-error.js";

import {
    NotificationService,
    notificationService
} from "./notification.service.js";

const paginationSchema = z.object({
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

const notificationIdSchema = z.object({
    id: z.string().uuid()
});

export class NotificationController {
    constructor(
        private readonly service:
            NotificationService
    ) {}

    private getUserId(
        req: Request
    ): string {
        if (!req.user) {
            throw new AppError(
                "Authentication required",
                401
            );
        }

        return req.user.id;
    }

    list = async (
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> => {
        try {
            const userId = this.getUserId(req);

            const { page, limit } =
                paginationSchema.parse(req.query);

            const result =
                await this.service.list(
                    userId,
                    page,
                    limit
                );

            res.status(200).json({
                success: true,
                data: result
            });
        } catch (error) {
            next(error);
        }
    };

    markRead = async (
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> => {
        try {
            const userId = this.getUserId(req);

            const { id } =
                notificationIdSchema.parse(
                    req.params
                );

            const notification =
                await this.service.markRead(
                    userId,
                    id
                );

            res.status(200).json({
                success: true,
                data: notification
            });
        } catch (error) {
            next(error);
        }
    };

    markAllRead = async (
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> => {
        try {
            const userId = this.getUserId(req);

            const result =
                await this.service.markAllRead(
                    userId
                );

            res.status(200).json({
                success: true,
                data: result
            });
        } catch (error) {
            next(error);
        }
    };
}

export const notificationController =
    new NotificationController(
        notificationService
    );
