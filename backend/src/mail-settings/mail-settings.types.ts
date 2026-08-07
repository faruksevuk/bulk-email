import { z } from "zod";

export const DEFAULT_UNSUBSCRIBE_TEXT = "Abonelikten çık";

const unsubscribeBaseUrlSchema = z
  .string()
  .trim()
  .url("Geçerli bir abonelikten çıkma adresi girin")
  .superRefine((value, context) => {
    const url = new URL(value);

    if (url.protocol !== "https:") {
      context.addIssue({
        code: "custom",
        message: "Abonelikten çıkma adresi HTTPS olmalı",
      });
    }

    if (url.search || url.hash) {
      context.addIssue({
        code: "custom",
        message: "Abonelikten çıkma adresinde sorgu veya hash bulunmamalı",
      });
    }
  });

export const updateMailSettingsSchema = z.object({
  closingText: z
    .string()
    .max(10_000, "Bitiş metni en fazla 10.000 karakter olabilir"),
  unsubscribeBaseUrl: unsubscribeBaseUrlSchema.optional(),
  unsubscribeText: z
    .string()
    .trim()
    .min(1, "Abonelikten çıkma metni boş olamaz")
    .max(500, "Abonelikten çıkma metni en fazla 500 karakter olabilir")
    .optional(),
});

export type UpdateMailSettingsInput = z.infer<
  typeof updateMailSettingsSchema
>;
