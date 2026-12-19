
import type { Request, Response, NextFunction } from "express";
import { tokenService } from "../services/token.service.js";
import { AppError } from "../utils/app-error.js";

export async function authenticate(
    req: Request,
    _res: Response,
    next: NextFunction,
) {
    try {
        const authorization = req.headers.authorization;

        if (!authorization?.startsWith("Bearer ")) {
            throw new AppError("Authentication required", 401);
        }

        const token = authorization.slice(7).trim();

        if (!token) {
            throw new AppError("Invalid access token", 401);
        }

        req.user = await tokenService.verifyAccessToken(token);

        next();
    } catch (error) {
        if (error instanceof AppError) {
            next(error);
            return;
        }

        next(new AppError("Invalid or expired access token", 401));
    }
}
