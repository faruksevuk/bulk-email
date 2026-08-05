import { Router } from "express";
import { createContactHandler, getContactHandler, updateContactHandler, deleteContactHandler } from "./contact.controller";

const router = Router();

router.post("/", createContactHandler);
router.get("/", getContactHandler);
router.put("/:id", updateContactHandler);
router.delete("/:id", deleteContactHandler);

export default router;