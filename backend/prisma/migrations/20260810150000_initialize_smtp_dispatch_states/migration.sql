INSERT INTO "smtp_dispatch_states" (
    "smtp_credential_id",
    "next_available_at",
    "created_at",
    "updated_at"
)
SELECT
    "id",
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "smtp_credentials"
ON CONFLICT ("smtp_credential_id") DO NOTHING;
