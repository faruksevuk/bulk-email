import "dotenv/config";
import path from "node:path";

const backendRoot = path.resolve(__dirname, "../..");

function requireEnv(key: string): string {
    const value = process.env[key];
    if (!value || value.trim() === "") {
        throw new Error(`Eksik environment variable: ${key}. .env dosyasını kontrol et.`);
    }
    return value;
}

function positiveInteger(key: string, fallback: number) {
    const value = Number(process.env[key] ?? fallback);
    if (!Number.isSafeInteger(value) || value < 1) {
        throw new Error(`${key} pozitif bir tam sayı olmalıdır.`);
    }
    return value;
}

const mailDispatchMinDelayMs = positiveInteger("MAIL_DISPATCH_MIN_DELAY_MS", 2_000);
const mailDispatchMaxDelayMs = positiveInteger("MAIL_DISPATCH_MAX_DELAY_MS", 6_000);
if (mailDispatchMaxDelayMs < mailDispatchMinDelayMs) {
    throw new Error("MAIL_DISPATCH_MAX_DELAY_MS minimum gecikmeden küçük olamaz.");
}
const mailDispatchBatchMinDelayMs = positiveInteger(
    "MAIL_DISPATCH_BATCH_MIN_DELAY_MS",
    30_000
);
const mailDispatchBatchMaxDelayMs = positiveInteger(
    "MAIL_DISPATCH_BATCH_MAX_DELAY_MS",
    90_000
);
if (mailDispatchBatchMaxDelayMs < mailDispatchBatchMinDelayMs) {
    throw new Error("MAIL_DISPATCH_BATCH_MAX_DELAY_MS minimum gecikmeden küçük olamaz.");
}

export const env = {
    port: Number(process.env.PORT ?? 4000),
    databaseUrl: requireEnv("DATABASE_URL"),
    encryptionKey: requireEnv("ENCRYPTION_KEY"),
    mailStorageRoot: path.resolve(
        backendRoot,
        process.env.MAIL_STORAGE_ROOT ?? "temp"
    ),
    mailDispatchHourlyLimit: positiveInteger("MAIL_DISPATCH_HOURLY_LIMIT", 350),
    mailDispatchDailyLimit: positiveInteger("MAIL_DISPATCH_DAILY_LIMIT", 1_800),
    mailDispatchLeaseMs: positiveInteger("MAIL_DISPATCH_LEASE_MS", 120_000),
    mailDispatchMaxAttempts: positiveInteger("MAIL_DISPATCH_MAX_ATTEMPTS", 3),
    mailDispatchMinDelayMs,
    mailDispatchMaxDelayMs,
    mailDispatchBatchMinDelayMs,
    mailDispatchBatchMaxDelayMs,
    mailDispatchRetryBaseMs: positiveInteger("MAIL_DISPATCH_RETRY_BASE_MS", 30_000),
    mailDispatchRetryMaxMs: positiveInteger("MAIL_DISPATCH_RETRY_MAX_MS", 600_000),
    mailWorkerIdleMs: positiveInteger("MAIL_WORKER_IDLE_MS", 1_000),
    mailWorkerErrorMs: positiveInteger("MAIL_WORKER_ERROR_MS", 5_000),
};
