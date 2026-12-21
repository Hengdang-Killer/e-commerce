
import { Router } from "express";

import {
    authenticate
} from "../../middleware/authenticate.js";

import {
    orderController
} from "./order.controller.js";

const router: Router = Router();

router.use(authenticate);

router.post(
    "/",
    orderController.create
);

router.get(
    "/",
    orderController.list
);

router.get(
    "/:id",
    orderController.getById
);

router.post(
    "/:id/confirm",
    orderController.confirm
);

router.post(
    "/:id/cancel",
    orderController.cancel
);

export default router;
