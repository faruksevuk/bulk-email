-- Add the column as nullable so existing metadata can be backfilled safely.
ALTER TABLE "mail_group_attachments" ADD COLUMN "sequence" INTEGER;

WITH ranked_attachments AS (
    SELECT
        "id",
        ROW_NUMBER() OVER (
            PARTITION BY "mail_group_id"
            ORDER BY "created_at", "id"
        ) AS "sequence"
    FROM "mail_group_attachments"
)
UPDATE "mail_group_attachments" AS attachment
SET "sequence" = ranked."sequence"
FROM ranked_attachments AS ranked
WHERE attachment."id" = ranked."id";

ALTER TABLE "mail_group_attachments"
ALTER COLUMN "sequence" SET NOT NULL,
ADD CONSTRAINT "mail_group_attachments_sequence_check" CHECK ("sequence" > 0);

DROP INDEX "mail_group_attachments_mail_group_id_idx";

CREATE UNIQUE INDEX "mail_group_attachments_mail_group_id_sequence_key"
ON "mail_group_attachments"("mail_group_id", "sequence");
