
import { Router } from "express";

import {
    authenticate
} from "../../middleware/authenticate.js";

import {
    notificationController
} from "./notification.controller.js";

const router: Router = Router();

router.use(authenticate);

router.get(
    "/",
    notificationController.list
);

router.patch(
    "/read-all",
    notificationController.markAllRead
);

router.patch(
    "/:id/read",
    notificationController.markRead
);

export default router;
