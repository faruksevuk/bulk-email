import type { Request, Response } from "express";
import { sendMailToContacts } from "./mail.service";
import { sendMailSchema, type MailAttachment } from "./mail.types";

function parseArrayField(value: unknown): unknown {
  if (value === undefined || Array.isArray(value)) {
    return value;
  }

  if (typeof value !== "string") {
    return value;
  }

  const trimmed = value.trim();

  if (trimmed.startsWith("[")) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return value;
    }
  }

  return [value];
}

function parseObjectField(value: unknown): unknown {
  if (typeof value !== "string") {
    return value;
  }

  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

export async function sendMailHandler(req: Request, res: Response) {
  const parsed = sendMailSchema.safeParse({
    ...req.body,
    recipientSelection: parseObjectField(req.body.recipientSelection),
    cc: parseArrayField(req.body.cc),
  });

  if (!parsed.success) {
    return res.status(400).json({
      error: "Geçersiz e-posta verisi",
      details: parsed.error.flatten().fieldErrors,
    });
  }

  const files = Array.isArray(req.files) ? req.files : [];
  const attachments: MailAttachment[] = files.map((file) => ({
    filename: file.originalname,
    content: file.buffer,
    contentType: file.mimetype,
  }));

  const result = await sendMailToContacts(parsed.data, attachments);

  if (result.total > 0 && result.failed === result.total) {
    const firstFailure = result.results.find(
      (item) => item.status === "failed"
    );
    const reason = firstFailure?.reason;

    return res.status(502).json({
      error: reason
        ? `E-posta gönderimi başarısız: ${reason}`
        : "E-posta gönderimi başarısız",
      details: result,
    });
  }

  return res.status(200).json(result);
}
