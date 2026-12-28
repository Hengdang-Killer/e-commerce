
import { Router } from "express";

import {
    authenticate
} from "../../middleware/authenticate.js";

import {
    authorize
} from "../../middleware/authorize.js";

import {
    cartController
} from "./cart.controller.js";

const router: Router = Router();

router.use(
    authenticate,
    authorize("BUYER")
);

router.get(
    "/",
    cartController.get
);

router.post(
    "/items",
    cartController.add
);

router.patch(
    "/items/:productId",
    cartController.update
);

router.delete(
    "/items/:productId",
    cartController.remove
);

router.delete(
    "/",
    cartController.clear
);

export default router;
