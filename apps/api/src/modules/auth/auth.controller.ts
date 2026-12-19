
import type { Request, Response, NextFunction } from "express";
import { authService } from "./auth.service.js";
import {
    loginSchema,
    registerSchema,
} from "./auth.validation.js";

export class AuthController {
    async register(
        req: Request,
        res: Response,
        next: NextFunction,
    ) {
        try {
            const input = registerSchema.parse(req.body);
            const result = await authService.register(
                input.email,
                input.password,
            );

            res.status(201).json({
                success: true,
                message: "Account created successfully",
                data: result,
            });
        } catch (error) {
            next(error);
        }
    }

    async login(
        req: Request,
        res: Response,
        next: NextFunction,
    ) {
        try {
            const input = loginSchema.parse(req.body);
            const result = await authService.login(
                input.email,
                input.password,
            );

            res.status(200).json({
                success: true,
                message: "Login successful",
                data: result,
            });
        } catch (error) {
            next(error);
        }
    }

    async getProfile(
        req: Request,
        res: Response,
        next: NextFunction,
    ) {
        try {
            const user = await authService.getProfile(req.user!.id);

            res.status(200).json({
                success: true,
                data: user,
            });
        } catch (error) {
            next(error);
        }
    }
}

export const authController = new AuthController();
