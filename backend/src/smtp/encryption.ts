import crypto from "crypto";
import { env } from "../common/env";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 16; // GCM için önerilen IV uzunluğu

function getKeyBuffer(): Buffer {
  const key = Buffer.from(env.encryptionKey, "hex");
  if (key.length !== 32) {
    throw new Error(
      "ENCRYPTION_KEY 32 byte (64 hex karakter) olmalı. .env dosyanı kontrol et."
    );
  }
  return key;
}

export function encrypt(plainText: string): string {
  const iv = crypto.randomBytes(IV_LENGTH);
  const key = getKeyBuffer();
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const encrypted = Buffer.concat([
    cipher.update(plainText, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  // iv + authTag + encrypted veriyi tek bir string'de birleştiriyoruz (hex, ':' ile ayrılmış)
  return [iv.toString("hex"), authTag.toString("hex"), encrypted.toString("hex")].join(":");
}

export function decrypt(cipherText: string): string {
  const [ivHex, authTagHex, encryptedHex] = cipherText.split(":");

  if (!ivHex || !authTagHex || !encryptedHex) {
    throw new Error("Geçersiz şifreli veri formatı");
  }

  const key = getKeyBuffer();
  const iv = Buffer.from(ivHex, "hex");
  const authTag = Buffer.from(authTagHex, "hex");
  const encrypted = Buffer.from(encryptedHex, "hex");

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString("utf8");
}