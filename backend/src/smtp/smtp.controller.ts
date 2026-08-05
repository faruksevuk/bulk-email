import type { Request, Response } from "express";
import {
  createSmtpCredentialSchema,
  editSmtpCredentialSchema,
  updateSmtpCredentialStatusSchema,
} from "./smtp.types";
import {
  createSmtpCredential,
  editSmtpCredential,
  getSmtpCredentials,
  updateSmtpCredentialStatus,
} from "./smtp.service";
import { smtpSignatureSchema } from "./smtp-signature.types";
import { validateSignatureImage } from "./smtp-signature.upload";

export async function createSmtpCredentialHandler(
  req: Request,
  res: Response
) {
  const parsed = createSmtpCredentialSchema.safeParse(req.body);
  const parsedSignature = smtpSignatureSchema.safeParse({
    ...req.body,
    mode: req.body.mode ?? "none",
  });

  if (!parsed.success || !parsedSignature.success) {
    return res.status(400).json({
      error: "Geçersiz SMTP veya imza bilgisi",
      details: {
        ...(!parsed.success ? parsed.error.flatten().fieldErrors : {}),
        ...(!parsedSignature.success
          ? parsedSignature.error.flatten().fieldErrors
          : {}),
      },
    });
  }

  const smtpCredential = await createSmtpCredential(
    parsed.data,
    parsedSignature.data,
    validateSignatureImage(req.file)
  );

  return res.status(201).json(smtpCredential);
}

export async function getSmtpCredentialsHandler(
  req: Request,
  res: Response
) {
  const smtpCredentials = await getSmtpCredentials();

  return res.status(200).json(smtpCredentials);
}

export async function editSmtpCredentialHandler(
  req: Request<{ id: string }>,
  res: Response
) {
  const parsed = editSmtpCredentialSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: "Geçersiz SMTP bilgisi",
      details: parsed.error.flatten().fieldErrors,
    });
  }

  const smtpCredential = await editSmtpCredential(req.params.id, parsed.data);
  return res.status(200).json(smtpCredential);
}

export async function updateSmtpCredentialStatusHandler(
  req: Request<{ id: string }>,
  res: Response
) {
  const parsed = updateSmtpCredentialStatusSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: "Geçersiz SMTP bilgisi",
      details: parsed.error.flatten().fieldErrors,
    });
  }

  const smtpCredential = await updateSmtpCredentialStatus(
    req.params.id,
    parsed.data
  );
  return res.status(200).json(smtpCredential);
}
