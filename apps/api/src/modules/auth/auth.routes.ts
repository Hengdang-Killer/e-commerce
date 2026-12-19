
import { Router } from "express";
import { authController } from "./auth.controller.js";
import { authenticate } from "../../middleware/authenticate.js";
import { rateLimit } from "../../middleware/rate-limit.js";

const router: Router = Router();

const authRateLimit = rateLimit({
    limit: 5,
    windowSeconds: 15 * 60,
    keyPrefix: "rate-limit:auth",
});

router.post(
    "/register",
    authRateLimit,
    authController.register,
);

router.post(
    "/login",
    authRateLimit,
    authController.login,
);

router.get(
    "/me",
    authenticate,
    authController.getProfile,
);

export default router;
