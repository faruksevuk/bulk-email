import { Router, type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import { sendMailHandler } from "./mail.controller";
import { upload } from "./upload";

const router = Router();

router.post("/send", upload.array("attachments", 10), sendMailHandler);

router.use(
  (error: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (error instanceof multer.MulterError) {
      return res.status(400).json({
        error: "Dosya yüklenemedi",
        details: error.message,
      });
    }

    return next(error);
  }
);

export default router;
