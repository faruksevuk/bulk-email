import { z } from "zod";

export const updateMailSettingsSchema = z.object({
  closingText: z
    .string()
    .max(10_000, "Bitiş metni en fazla 10.000 karakter olabilir"),
});

export type UpdateMailSettingsInput = z.infer<
  typeof updateMailSettingsSchema
>;
