import { Router, type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import { createMailGroupHandler, getMailGroupsHandler, updateMailGroupHandler } from "./mail-group.controller";
import {
  cleanupUploadedFiles,
  getUploadedFiles,
  mailGroupUpload,
} from "./mail-group.upload";

const router = Router();

router.get("/", getMailGroupsHandler);
router.post("/", mailGroupUpload, createMailGroupHandler);
router.patch("/:id", updateMailGroupHandler);

router.use(
  async (
    error: unknown,
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    try {
      await cleanupUploadedFiles(getUploadedFiles(req));
    } catch (cleanupError) {
      return next(cleanupError);
    }

    if (error instanceof multer.MulterError) {
      return res.status(400).json({
        error: "Attachment yüklenemedi",
        details: error.message,
      });
    }
    return next(error);
  }
);

export default router;
