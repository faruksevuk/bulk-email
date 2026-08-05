import type { Request, Response } from "express";
import {
  getSmtpSignatureImage,
  updateSmtpSignature,
} from "./smtp-signature.service";
import { smtpSignatureSchema } from "./smtp-signature.types";
import { validateSignatureImage } from "./smtp-signature.upload";

export async function updateSmtpSignatureHandler(
  req: Request<{ id: string }>,
  res: Response
) {
  const parsed = smtpSignatureSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: "Geçersiz imza ayarı",
      details: parsed.error.flatten().fieldErrors,
    });
  }

  const smtpCredential = await updateSmtpSignature(
    req.params.id,
    parsed.data,
    validateSignatureImage(req.file)
  );

  return res.status(200).json(smtpCredential);
}

export async function getSmtpSignatureImageHandler(
  req: Request<{ id: string }>,
  res: Response
) {
  const signatureImage = await getSmtpSignatureImage(req.params.id);

  res.setHeader("Content-Type", signatureImage.contentType);
  res.setHeader("Content-Length", signatureImage.content.byteLength);
  res.setHeader("Cache-Control", "no-store");
  return res.status(200).send(Buffer.from(signatureImage.content));
}
