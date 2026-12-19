
import { Router } from "express";
import { UserRole } from "@prisma/client";
import { productController } from "./product.controller.js";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";

const router: Router = Router();

// Public endpoints
router.get("/", productController.list);
router.get("/:id", productController.getById);

// Admin-only endpoints
router.post(
    "/",
    authenticate,
    authorize(UserRole.ADMIN),
    productController.create,
);

router.patch(
    "/:id",
    authenticate,
    authorize(UserRole.ADMIN),
    productController.update,
);

router.patch(
    "/:id/stock",
    authenticate,
    authorize(UserRole.ADMIN),
    productController.updateStock,
);

router.delete(
    "/:id",
    authenticate,
    authorize(UserRole.ADMIN),
    productController.deactivate,
);

export default router;
