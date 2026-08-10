import { z } from "zod";
import { emailSchema, recipientSelectionSchema } from "../mail/mail.types";

export const idempotencyKeySchema = z
  .string()
  .trim()
  .min(1, "Idempotency-Key zorunludur")
  .max(255, "Idempotency-Key en fazla 255 karakter olabilir");

export const createMailGroupSchema = z
  .object({
    name: z.string().trim().min(1, "Grup adı zorunludur").max(120),
    smtpCredentialId: z
      .string()
      .uuid("Geçerli bir SMTP credential ID gönderin"),
    recipientSelection: recipientSelectionSchema,
    cc: z
      .array(emailSchema)
      .max(20, "En fazla 20 CC adresi eklenebilir")
      .default([]),
    subject: z.string().max(998).default(""),
    htmlContent: z.string().max(90_000).default(""),
  })
  .strict();

export type CreateMailGroupInput = z.infer<typeof createMailGroupSchema>;

export const mailGroupActionSchema = z.enum(["pause", "resume", "cancel"]);
export type MailGroupAction = z.infer<typeof mailGroupActionSchema>;
