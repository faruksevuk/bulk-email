-- CreateEnum
CREATE TYPE "signature_mode" AS ENUM ('none', 'html', 'image');

-- AlterTable
ALTER TABLE "smtp_credentials" ADD COLUMN     "signature_mode" "signature_mode" NOT NULL DEFAULT 'none';

-- Preserve HTML signatures created before signature modes were introduced.
UPDATE "smtp_credentials"
SET "signature_mode" = 'html'
WHERE "signature_html" IS NOT NULL
  AND BTRIM("signature_html") <> '';

-- CreateTable
CREATE TABLE "smtp_signature_images" (
    "smtp_credential_id" UUID NOT NULL,
    "content" BYTEA NOT NULL,
    "content_type" TEXT NOT NULL,
    "link_url" TEXT,

    CONSTRAINT "smtp_signature_images_pkey" PRIMARY KEY ("smtp_credential_id"),
    CONSTRAINT "smtp_signature_images_content_size_check" CHECK (OCTET_LENGTH("content") BETWEEN 1 AND 1048576),
    CONSTRAINT "smtp_signature_images_content_type_check" CHECK ("content_type" IN ('image/png', 'image/jpeg', 'image/webp')),
    CONSTRAINT "smtp_signature_images_link_url_check" CHECK ("link_url" IS NULL OR "link_url" ~ '^https?://')
);

-- AddForeignKey
ALTER TABLE "smtp_signature_images" ADD CONSTRAINT "smtp_signature_images_smtp_credential_id_fkey" FOREIGN KEY ("smtp_credential_id") REFERENCES "smtp_credentials"("id") ON DELETE CASCADE ON UPDATE CASCADE;
