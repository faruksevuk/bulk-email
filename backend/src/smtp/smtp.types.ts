import { z } from "zod";

const smtpCredentialFields = {
  name: z.string().trim().min(1, "SMTP adı zorunlu"),
  host: z.string().trim().min(1, "SMTP host zorunlu"),
  port: z.coerce
    .number()
    .int("Port tam sayı olmalı")
    .min(1, "Port 1–65535 arasında olmalı")
    .max(65535, "Port 1–65535 arasında olmalı"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Geçerli bir e-posta adresi girin"),
};

function normalizeLegacyEmail(value: unknown): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return value;
  }

  const body = value as Record<string, unknown>;
  if (body.email !== undefined) {
    return value;
  }

  return {
    ...body,
    email: body.fromEmail ?? body.username,
  };
}

export const createSmtpCredentialSchema = z.preprocess(
  normalizeLegacyEmail,
  z.object({
    ...smtpCredentialFields,
    password: z.string().min(1, "Parola zorunlu"),
    fromName: z.string().trim().min(1).optional(),
    isActive: z.boolean().optional().default(true),
  })
);

export const editSmtpCredentialSchema = z.preprocess(
  normalizeLegacyEmail,
  z.object({
    ...smtpCredentialFields,
    password: z.string().min(1, "Parola boş olamaz").optional(),
    fromName: z.string().trim().min(1).optional(),
  })
);

export const updateSmtpCredentialStatusSchema = z.object({
  isActive: z.boolean(),
});

export type CreateSmtpCredentialInput = z.infer<
  typeof createSmtpCredentialSchema
>;

export type EditSmtpCredentialInput = z.infer<
  typeof editSmtpCredentialSchema
>;

export type UpdateSmtpCredentialStatusInput = z.infer<
  typeof updateSmtpCredentialStatusSchema
>;
