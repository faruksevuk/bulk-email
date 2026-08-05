import { z } from "zod";

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Geçerli bir e-posta adresi girin");

const contactIdSchema = z.string().uuid("Geçerli bir contact ID gönderin");
const sectorSchema = z.string().trim().max(100);

export const recipientSelectionSchema = z
  .discriminatedUnion("mode", [
    z.object({
      mode: z.literal("all"),
      excludeSectors: z.array(sectorSchema).optional(),
      excludeContactIds: z.array(contactIdSchema).optional(),
    }),
    z.object({
      mode: z.literal("sectors"),
      sectors: z.array(sectorSchema).min(1, "En az bir sektör seçin"),
      excludeSectors: z.array(sectorSchema).optional(),
      excludeContactIds: z.array(contactIdSchema).optional(),
    }),
    z.object({
      mode: z.literal("contacts"),
      contactIds: z.array(contactIdSchema).min(1, "En az bir contact seçin"),
      excludeSectors: z.array(sectorSchema).optional(),
      excludeContactIds: z.array(contactIdSchema).optional(),
    }),
  ])
  .optional();

export const sendMailSchema = z.object({
  smtpCredentialId: z
    .string()
    .uuid("Geçerli bir SMTP credential ID gönderin")
    .optional(),
  recipientSelection: recipientSelectionSchema,
  cc: z.array(emailSchema).optional(),
  subject: z.string().optional(),
  htmlContent: z.string().optional(),
});

export type SendMailInput = z.infer<typeof sendMailSchema>;

/**
 * Dosyalar JSON body'sinden değil multipart/form-data isteğinden gelir.
 * Controller, Multer ile aldığı dosyaları bu biçime dönüştürecek.
 */
export type MailAttachment = {
  filename: string;
  content: Buffer;
  contentType: string;
  cid?: string;
};
