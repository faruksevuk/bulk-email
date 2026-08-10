import { randomUUID } from "node:crypto";
import { hostname } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { env } from "./common/env";
import { prisma } from "./database/prisma";
import { runDispatchCycle } from "./mail-dispatch/dispatch-worker";
import { cleanupMailGroupStorage } from "./mail-groups/mail-group.cleanup";

async function wait(ms: number, signal: AbortSignal) {
  try {
    await delay(ms, undefined, { signal });
  } catch (error) {
    if (!(error instanceof Error) || error.name !== "AbortError") throw error;
  }
}

async function run(workerId: string, signal: AbortSignal) {
  while (!signal.aborted) {
    try {
      const activity = await runDispatchCycle(workerId);
      if (activity === "idle") await wait(env.mailWorkerIdleMs, signal);
    } catch (error) {
      console.error("Mail worker cycle başarısız:", error);
      await wait(env.mailWorkerErrorMs, signal);
    }
  }
}

async function main() {
  const workerId = `${hostname()}:${process.pid}:${randomUUID()}`;
  const shutdown = new AbortController();
  const stop = (signal: NodeJS.Signals) => {
    console.log(`Mail worker ${signal} aldı, aktif işi tamamlayıp kapanıyor`);
    shutdown.abort();
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);

  try {
    await cleanupMailGroupStorage();
  } catch (error) {
    console.error("Mail worker storage temizliği tamamlanamadı:", error);
  }

  console.log(`Mail worker başladı: ${workerId}`);
  try {
    await run(workerId, shutdown.signal);
  } finally {
    await prisma.$disconnect();
    console.log("Mail worker durdu");
  }
}

void main().catch((error) => {
  console.error("Mail worker başlatılamadı:", error);
  process.exitCode = 1;
});
