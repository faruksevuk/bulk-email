-- CreateTable
CREATE TABLE "unsubscribe_events" (
    "id" UUID NOT NULL,
    "contact_id" UUID NOT NULL,
    "source" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "unsubscribe_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "unsubscribe_events_contact_id_idx" ON "unsubscribe_events"("contact_id");

-- AddForeignKey
ALTER TABLE "unsubscribe_events" ADD CONSTRAINT "unsubscribe_events_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "contacts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
