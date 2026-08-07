import crypto from "crypto";
import { env } from "../common/env";

const TOKEN_VERSION = "v1";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getSigningKey() {
  const key = Buffer.from(env.encryptionKey, "hex");

  if (key.length !== 32) {
    throw new Error("ENCRYPTION_KEY 32 byte (64 hex karakter) olmalı.");
  }

  return key;
}

function signContactId(contactId: string) {
  return crypto
    .createHmac("sha256", getSigningKey())
    .update(`${TOKEN_VERSION}:${contactId}`)
    .digest("base64url");
}

export function createUnsubscribeToken(contactId: string) {
  return `${contactId}.${signContactId(contactId)}`;
}

export function getContactIdFromUnsubscribeToken(token: string) {
  const separator = token.lastIndexOf(".");

  if (separator < 1) return null;

  const contactId = token.slice(0, separator);
  const signature = token.slice(separator + 1);

  if (!UUID_PATTERN.test(contactId) || !signature) return null;

  const expected = Buffer.from(signContactId(contactId));
  const received = Buffer.from(signature);

  if (
    expected.length !== received.length ||
    !crypto.timingSafeEqual(expected, received)
  ) {
    return null;
  }

  return contactId;
}
