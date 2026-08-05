import { Router } from "express";
import {
  getMailSettingsHandler,
  updateMailSettingsHandler,
} from "./mail-settings.controller";

const router = Router();

router.get("/", getMailSettingsHandler);
router.put("/", updateMailSettingsHandler);

export default router;
