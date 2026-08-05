import multer from "multer";
import { ApiError } from "../common/ApiError";
import type { SignatureImageUpload } from "./smtp-signature.types";

export const MAX_SIGNATURE_IMAGE_SIZE = 1024 * 1024;

export const signatureImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_SIGNATURE_IMAGE_SIZE, files: 1 },
}).single("image");

export function validateSignatureImage(
  file?: Express.Multer.File
): SignatureImageUpload | undefined {
  if (!file) return undefined;

  const { buffer } = file;
  const isPng =
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    );
  const isJpeg =
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff;
  const isWebp =
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP";

  const contentType = isPng
    ? "image/png"
    : isJpeg
      ? "image/jpeg"
      : isWebp
        ? "image/webp"
        : undefined;

  if (!contentType) {
    throw new ApiError(
      400,
      "İmza görseli PNG, JPEG veya WebP biçiminde olmalı"
    );
  }

  return { content: Uint8Array.from(buffer), contentType };
}
