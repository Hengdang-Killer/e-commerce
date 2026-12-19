
import type { Request, Response, NextFunction } from "express";
import type { UserRole } from "@prisma/client";
import { AppError } from "../utils/app-error.js";

export function authorize(...allowedRoles: UserRole[]) {
    return (
        req: Request,
        _res: Response,
        next: NextFunction,
    ) => {
        if (!req.user) {
            next(new AppError("Authentication required", 401));
            return;
        }

        if (!allowedRoles.includes(req.user.role)) {
            next(new AppError("You do not have permission", 403));
            return;
        }

        next();
    };
}
