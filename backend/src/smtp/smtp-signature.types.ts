import { z } from "zod";

const optionalHttpUrl = z.preprocess(
  (value) =>
    typeof value === "string" && value.trim() === "" ? undefined : value,
  z
    .string()
    .trim()
    .url("Geçerli bir bağlantı girin")
    .refine((value) => {
      const protocol = new URL(value).protocol;
      return protocol === "http:" || protocol === "https:";
    }, "Bağlantı http:// veya https:// ile başlamalı")
    .transform((value) => new URL(value).toString())
    .optional()
);

export const smtpSignatureSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("none") }),
  z.object({
    mode: z.literal("html"),
    html: z
      .string()
      .trim()
      .min(1, "İmza içeriği boş olamaz")
      .max(20_000, "Mail imzası en fazla 20.000 karakter olabilir"),
  }),
  z.object({
    mode: z.literal("image"),
    linkUrl: optionalHttpUrl,
  }),
]);

export type SmtpSignatureInput = z.infer<typeof smtpSignatureSchema>;

export type SignatureImageUpload = {
  content: Uint8Array<ArrayBuffer>;
  contentType: "image/png" | "image/jpeg" | "image/webp";
};
