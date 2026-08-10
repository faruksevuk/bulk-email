import assert from "node:assert/strict";
import test from "node:test";
import {
  createPayloadHash,
  normalizeMailGroupInput,
} from "./mail-group.payload";
import { createMailGroupSchema } from "./mail-group.types";

const baseInput = {
  name: "Ağustos duyurusu",
  smtpCredentialId: "5d6cf4dc-5883-4c59-ae8d-8490fbe734e8",
  recipientSelection: {
    mode: "sectors" as const,
    sectors: ["Finans", "Teknoloji"],
    excludeContactIds: ["c5d3e97a-514c-48f7-b51e-cdc36cc99143"],
  },
  cc: ["audit@example.com"],
  subject: "Merhaba",
  htmlContent: "<p>İçerik</p>",
};

test("eşdeğer listeler aynı idempotency hash değerini üretir", () => {
  const first = normalizeMailGroupInput(createMailGroupSchema.parse(baseInput));
  const second = normalizeMailGroupInput(
    createMailGroupSchema.parse({
      ...baseInput,
      recipientSelection: {
        ...baseInput.recipientSelection,
        sectors: ["Teknoloji", "Finans", "Finans"],
      },
      cc: ["audit@example.com", "audit@example.com"],
    })
  );

  assert.equal(createPayloadHash(first), createPayloadHash(second));
});

test("içerik değiştiğinde idempotency hash değeri değişir", () => {
  const first = normalizeMailGroupInput(createMailGroupSchema.parse(baseInput));
  const second = normalizeMailGroupInput(
    createMailGroupSchema.parse({ ...baseInput, subject: "Farklı konu" })
  );

  assert.notEqual(createPayloadHash(first), createPayloadHash(second));
});

test("attachment içeriği değiştiğinde idempotency hash değeri değişir", () => {
  const input = normalizeMailGroupInput(createMailGroupSchema.parse(baseInput));
  const attachment = {
    filename: "teklif.pdf",
    contentType: "application/pdf",
    sizeBytes: 10,
    checksumSha256: "a".repeat(64),
  };

  assert.notEqual(
    createPayloadHash(input, [attachment]),
    createPayloadHash(input, [
      { ...attachment, checksumSha256: "b".repeat(64) },
    ])
  );
});
