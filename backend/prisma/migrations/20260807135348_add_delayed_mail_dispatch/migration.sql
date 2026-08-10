-- CreateEnum
CREATE TYPE "mail_group_status" AS ENUM ('preparing', 'queued', 'running', 'paused', 'cancelling', 'completed', 'cancelled', 'failed');

-- CreateEnum
CREATE TYPE "mail_batch_status" AS ENUM ('pending', 'available', 'processing', 'completed', 'cancelled');

-- CreateEnum
CREATE TYPE "mail_delivery_status" AS ENUM ('pending', 'processing', 'sending', 'sent', 'failed', 'uncertain', 'skipped', 'cancelled');

-- CreateTable
CREATE TABLE "mail_groups" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "payload_hash" TEXT NOT NULL,
    "smtp_credential_id" UUID NOT NULL,
    "subject_template" TEXT NOT NULL,
    "html_template" TEXT NOT NULL,
    "cc" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "unsubscribe_base_url_snapshot" TEXT NOT NULL,
    "unsubscribe_text_snapshot" TEXT NOT NULL,
    "status" "mail_group_status" NOT NULL DEFAULT 'preparing',
    "total_count" INTEGER NOT NULL DEFAULT 0,
    "pending_count" INTEGER NOT NULL DEFAULT 0,
    "processing_count" INTEGER NOT NULL DEFAULT 0,
    "sending_count" INTEGER NOT NULL DEFAULT 0,
    "sent_count" INTEGER NOT NULL DEFAULT 0,
    "failed_count" INTEGER NOT NULL DEFAULT 0,
    "uncertain_count" INTEGER NOT NULL DEFAULT 0,
    "skipped_count" INTEGER NOT NULL DEFAULT 0,
    "cancelled_count" INTEGER NOT NULL DEFAULT 0,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "started_at" TIMESTAMPTZ(3),
    "completed_at" TIMESTAMPTZ(3),
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "mail_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mail_batches" (
    "id" UUID NOT NULL,
    "mail_group_id" UUID NOT NULL,
    "sequence" INTEGER NOT NULL,
    "available_at" TIMESTAMPTZ(3),
    "status" "mail_batch_status" NOT NULL DEFAULT 'pending',
    "total_count" INTEGER NOT NULL DEFAULT 0,
    "pending_count" INTEGER NOT NULL DEFAULT 0,
    "processing_count" INTEGER NOT NULL DEFAULT 0,
    "sending_count" INTEGER NOT NULL DEFAULT 0,
    "sent_count" INTEGER NOT NULL DEFAULT 0,
    "failed_count" INTEGER NOT NULL DEFAULT 0,
    "uncertain_count" INTEGER NOT NULL DEFAULT 0,
    "skipped_count" INTEGER NOT NULL DEFAULT 0,
    "cancelled_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(3),
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "mail_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mail_deliveries" (
    "id" UUID NOT NULL,
    "mail_group_id" UUID NOT NULL,
    "mail_batch_id" UUID NOT NULL,
    "smtp_credential_id" UUID NOT NULL,
    "contact_id" UUID,
    "recipient_email" TEXT NOT NULL,
    "recipient_snapshot" JSONB NOT NULL,
    "recipient_units" INTEGER NOT NULL,
    "status" "mail_delivery_status" NOT NULL DEFAULT 'pending',
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lease_owner" TEXT,
    "lease_until" TIMESTAMPTZ(3),
    "message_id" TEXT NOT NULL,
    "last_error" TEXT,
    "last_attempt_at" TIMESTAMPTZ(3),
    "quota_counted_at" TIMESTAMPTZ(3),
    "sent_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "mail_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mail_group_attachments" (
    "id" UUID NOT NULL,
    "mail_group_id" UUID NOT NULL,
    "filename" TEXT NOT NULL,
    "storage_key" TEXT NOT NULL,
    "content_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "checksum_sha256" TEXT NOT NULL,
    "cid" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mail_group_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "smtp_dispatch_states" (
    "smtp_credential_id" UUID NOT NULL,
    "lease_owner" TEXT,
    "lease_until" TIMESTAMPTZ(3),
    "next_available_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paused_until" TIMESTAMPTZ(3),
    "pause_reason" TEXT,
    "consecutive_failure_count" INTEGER NOT NULL DEFAULT 0,
    "last_sent_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "smtp_dispatch_states_pkey" PRIMARY KEY ("smtp_credential_id")
);

-- Domain invariants
ALTER TABLE "mail_groups"
ADD CONSTRAINT "mail_groups_name_check" CHECK (BTRIM("name") <> ''),
ADD CONSTRAINT "mail_groups_idempotency_key_check" CHECK (CHAR_LENGTH("idempotency_key") BETWEEN 1 AND 255),
ADD CONSTRAINT "mail_groups_payload_hash_check" CHECK ("payload_hash" ~ '^[0-9a-f]{64}$'),
ADD CONSTRAINT "mail_groups_nonnegative_counters_check" CHECK (
    LEAST(
        "total_count",
        "pending_count",
        "processing_count",
        "sending_count",
        "sent_count",
        "failed_count",
        "uncertain_count",
        "skipped_count",
        "cancelled_count",
        "revision"
    ) >= 0
),
ADD CONSTRAINT "mail_groups_counter_invariant_check" CHECK (
    "total_count" =
        "pending_count" +
        "processing_count" +
        "sending_count" +
        "sent_count" +
        "failed_count" +
        "uncertain_count" +
        "skipped_count" +
        "cancelled_count"
);

ALTER TABLE "mail_batches"
ADD CONSTRAINT "mail_batches_sequence_check" CHECK ("sequence" > 0),
ADD CONSTRAINT "mail_batches_nonnegative_counters_check" CHECK (
    LEAST(
        "total_count",
        "pending_count",
        "processing_count",
        "sending_count",
        "sent_count",
        "failed_count",
        "uncertain_count",
        "skipped_count",
        "cancelled_count"
    ) >= 0
),
ADD CONSTRAINT "mail_batches_counter_invariant_check" CHECK (
    "total_count" =
        "pending_count" +
        "processing_count" +
        "sending_count" +
        "sent_count" +
        "failed_count" +
        "uncertain_count" +
        "skipped_count" +
        "cancelled_count"
);

ALTER TABLE "mail_deliveries"
ADD CONSTRAINT "mail_deliveries_recipient_email_check" CHECK (
    "recipient_email" <> '' AND "recipient_email" = LOWER(BTRIM("recipient_email"))
),
ADD CONSTRAINT "mail_deliveries_recipient_units_check" CHECK ("recipient_units" > 0),
ADD CONSTRAINT "mail_deliveries_attempt_count_check" CHECK ("attempt_count" >= 0),
ADD CONSTRAINT "mail_deliveries_message_id_check" CHECK (BTRIM("message_id") <> ''),
ADD CONSTRAINT "mail_deliveries_lease_check" CHECK (
    ("status" IN ('processing', 'sending')) =
    ("lease_owner" IS NOT NULL AND "lease_until" IS NOT NULL)
),
ADD CONSTRAINT "mail_deliveries_quota_status_check" CHECK (
    "quota_counted_at" IS NULL OR "status" IN ('sending', 'sent', 'uncertain')
),
ADD CONSTRAINT "mail_deliveries_sent_at_check" CHECK (
    "sent_at" IS NULL OR "status" = 'sent'
);

ALTER TABLE "mail_group_attachments"
ADD CONSTRAINT "mail_group_attachments_filename_check" CHECK (BTRIM("filename") <> ''),
ADD CONSTRAINT "mail_group_attachments_storage_key_check" CHECK (BTRIM("storage_key") <> ''),
ADD CONSTRAINT "mail_group_attachments_content_type_check" CHECK (BTRIM("content_type") <> ''),
ADD CONSTRAINT "mail_group_attachments_size_check" CHECK ("size_bytes" BETWEEN 1 AND 10485760),
ADD CONSTRAINT "mail_group_attachments_checksum_check" CHECK ("checksum_sha256" ~ '^[0-9a-f]{64}$');

ALTER TABLE "smtp_dispatch_states"
ADD CONSTRAINT "smtp_dispatch_states_failure_count_check" CHECK ("consecutive_failure_count" >= 0),
ADD CONSTRAINT "smtp_dispatch_states_lease_check" CHECK (
    ("lease_owner" IS NULL AND "lease_until" IS NULL) OR
    ("lease_owner" IS NOT NULL AND "lease_until" IS NOT NULL)
);

-- CreateIndex
CREATE UNIQUE INDEX "mail_groups_idempotency_key_key" ON "mail_groups"("idempotency_key");

-- CreateIndex
CREATE INDEX "mail_groups_smtp_credential_id_idx" ON "mail_groups"("smtp_credential_id");

-- CreateIndex
CREATE INDEX "mail_groups_status_created_at_idx" ON "mail_groups"("status", "created_at");

-- CreateIndex
CREATE INDEX "mail_batches_status_available_at_idx" ON "mail_batches"("status", "available_at");

-- CreateIndex
CREATE UNIQUE INDEX "mail_batches_mail_group_id_sequence_key" ON "mail_batches"("mail_group_id", "sequence");

-- CreateIndex
CREATE INDEX "mail_deliveries_mail_batch_id_status_idx" ON "mail_deliveries"("mail_batch_id", "status");

-- CreateIndex
CREATE INDEX "mail_deliveries_smtp_credential_id_status_next_attempt_at_idx" ON "mail_deliveries"("smtp_credential_id", "status", "next_attempt_at");

-- CreateIndex
CREATE INDEX "mail_deliveries_status_lease_until_idx" ON "mail_deliveries"("status", "lease_until");

-- CreateIndex
CREATE INDEX "mail_deliveries_contact_id_idx" ON "mail_deliveries"("contact_id");

-- CreateIndex
CREATE INDEX "mail_deliveries_mail_group_id_created_at_id_idx" ON "mail_deliveries"("mail_group_id", "created_at", "id");

-- CreateIndex
CREATE INDEX "mail_deliveries_smtp_credential_id_quota_counted_at_idx" ON "mail_deliveries"("smtp_credential_id", "quota_counted_at") WHERE ("quota_counted_at" IS NOT NULL);

-- CreateIndex
CREATE UNIQUE INDEX "mail_deliveries_mail_group_id_recipient_email_key" ON "mail_deliveries"("mail_group_id", "recipient_email");

-- CreateIndex
CREATE UNIQUE INDEX "mail_deliveries_message_id_key" ON "mail_deliveries"("message_id");

-- CreateIndex
CREATE UNIQUE INDEX "mail_group_attachments_storage_key_key" ON "mail_group_attachments"("storage_key");

-- CreateIndex
CREATE INDEX "mail_group_attachments_mail_group_id_idx" ON "mail_group_attachments"("mail_group_id");

-- AddForeignKey
ALTER TABLE "mail_groups" ADD CONSTRAINT "mail_groups_smtp_credential_id_fkey" FOREIGN KEY ("smtp_credential_id") REFERENCES "smtp_credentials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mail_batches" ADD CONSTRAINT "mail_batches_mail_group_id_fkey" FOREIGN KEY ("mail_group_id") REFERENCES "mail_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mail_deliveries" ADD CONSTRAINT "mail_deliveries_mail_group_id_fkey" FOREIGN KEY ("mail_group_id") REFERENCES "mail_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mail_deliveries" ADD CONSTRAINT "mail_deliveries_mail_batch_id_fkey" FOREIGN KEY ("mail_batch_id") REFERENCES "mail_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mail_deliveries" ADD CONSTRAINT "mail_deliveries_smtp_credential_id_fkey" FOREIGN KEY ("smtp_credential_id") REFERENCES "smtp_credentials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mail_deliveries" ADD CONSTRAINT "mail_deliveries_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "contacts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mail_group_attachments" ADD CONSTRAINT "mail_group_attachments_mail_group_id_fkey" FOREIGN KEY ("mail_group_id") REFERENCES "mail_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "smtp_dispatch_states" ADD CONSTRAINT "smtp_dispatch_states_smtp_credential_id_fkey" FOREIGN KEY ("smtp_credential_id") REFERENCES "smtp_credentials"("id") ON DELETE CASCADE ON UPDATE CASCADE;
