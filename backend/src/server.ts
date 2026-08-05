import app from "./app";
import { env } from "./common/env";

app.listen(env.port, () => {
  console.log(`Server ${env.port} portunda çalışıyor`);
});