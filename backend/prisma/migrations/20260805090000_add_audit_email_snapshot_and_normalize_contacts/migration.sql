-- Preserve the actual recipient address even if the related contact changes or is deleted.
ALTER TABLE "audit_logs" ADD COLUMN "recipientEmail" TEXT;

UPDATE "audit_logs" AS audit_log
SET "recipientEmail" = contact."email"
FROM "contacts" AS contact
WHERE audit_log."contactId" = contact."id"
  AND audit_log."recipientEmail" IS NULL;

-- Normalize existing addresses before enforcing case-insensitive uniqueness.
UPDATE "contacts"
SET "email" = LOWER(BTRIM("email"));

CREATE UNIQUE INDEX "contacts_email_normalized_key"
ON "contacts" (LOWER("email"));
