import { Router } from "express";
import {
  confirmUnsubscribe,
  showUnsubscribePage,
} from "./unsubscribe.controller";

const router = Router();

router.get("/:token", showUnsubscribePage);
router.post("/:token", confirmUnsubscribe);

export default router;
