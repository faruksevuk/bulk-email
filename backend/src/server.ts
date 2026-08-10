import app from "./app";
import { env } from "./common/env";
import { cleanupMailGroupStorage } from "./mail-groups/mail-group.cleanup";

void cleanupMailGroupStorage().catch((error) => {
  console.error("Mail storage temizliği tamamlanamadı:", error);
});

app.listen(env.port, () => {
  console.log(`Server ${env.port} portunda çalışıyor`);
});
