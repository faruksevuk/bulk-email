import { Router, type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import {
  createSmtpCredentialHandler,
  editSmtpCredentialHandler,
  getSmtpCredentialsHandler,
  updateSmtpCredentialStatusHandler,
} from "./smtp.controller";
import {
  getSmtpSignatureImageHandler,
  updateSmtpSignatureHandler,
} from "./smtp-signature.controller";
import { signatureImageUpload } from "./smtp-signature.upload";

const router = Router();

router.post("/", signatureImageUpload, createSmtpCredentialHandler);
router.get("/", getSmtpCredentialsHandler);
router.put("/:id", editSmtpCredentialHandler);
router.patch("/:id", updateSmtpCredentialStatusHandler);
router.put("/:id/signature", signatureImageUpload, updateSmtpSignatureHandler);
router.get("/:id/signature-image", getSmtpSignatureImageHandler);

router.use(
  (error: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (error instanceof multer.MulterError) {
      const details =
        error.code === "LIMIT_FILE_SIZE"
          ? "İmza görseli en fazla 1 MB olabilir"
          : error.message;

      return res.status(400).json({
        error: "İmza görseli yüklenemedi",
        details,
      });
    }

    return next(error);
  }
);

export default router;
