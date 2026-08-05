import "dotenv/config";

function requireEnv(key: string): string {
    const value = process.env[key];
    if (!value || value.trim() === "") {
        throw new Error(`Eksik environment variable: ${key}. .env dosyasını kontrol et.`);
    }
    return value;
}

export const env = {
    port: Number(process.env.PORT ?? 4000),
    databaseUrl: requireEnv("DATABASE_URL"),
    encryptionKey: requireEnv("ENCRYPTION_KEY"),
};