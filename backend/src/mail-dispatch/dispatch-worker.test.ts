import assert from "node:assert/strict";
import test from "node:test";
import {
  runDispatchCycle,
  type DispatchCycleDependencies,
} from "./dispatch-worker";

test("boş kuyrukta idle döner", async () => {
  const unexpected = async () => {
    throw new Error("Bu dependency çağrılmamalı");
  };
  const dependencies: DispatchCycleDependencies = {
    recover: async () => ({ status: "idle" }),
    claim: async () => ({ status: "idle" }),
    prepare: unexpected,
    execute: unexpected,
    cleanup: unexpected,
  };

  assert.equal(await runDispatchCycle("worker-1", dependencies), "idle");
});

test("claim edilen delivery için prepare, execute ve cleanup sırasını çalıştırır", async () => {
  const calls: string[] = [];
  const preparedDelivery = {
    deliveryId: "delivery-1",
    smtpCredentialId: "smtp-1",
    attemptCount: 1,
    smtpSettings: {
      id: "smtp-1",
      name: "SMTP",
      host: "localhost",
      port: 25,
      username: "user",
      passwordEncrypted: "encrypted",
      fromEmail: "sender@example.com",
      fromName: null,
    },
    message: { to: "recipient@example.com", attachments: [] },
  };
  const dependencies: DispatchCycleDependencies = {
    recover: async () => ({ status: "idle" }),
    claim: async () => ({
      status: "claimed",
      delivery: {
        id: "delivery-1",
        smtpCredentialId: "smtp-1",
        mailGroupId: "group-1",
      },
    }),
    prepare: async () => {
      calls.push("prepare");
      return { status: "ready", delivery: preparedDelivery };
    },
    execute: async () => {
      calls.push("execute");
    },
    cleanup: async () => {
      calls.push("cleanup");
    },
  };

  assert.equal(await runDispatchCycle("worker-1", dependencies), "busy");
  assert.deepEqual(calls, ["prepare", "execute", "cleanup"]);
});
