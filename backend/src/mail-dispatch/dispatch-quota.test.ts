import assert from "node:assert/strict";
import test from "node:test";
import { evaluateQuota, type DispatchPolicy } from "./dispatch-quota";

const now = new Date("2026-08-10T12:00:00.000Z");
const policy: DispatchPolicy = {
  hourlyRecipientLimit: 350,
  dailyRecipientLimit: 1_800,
  deliveryLeaseMs: 120_000,
  maxAttempts: 3,
};

test("60 dakika ve 24 saat kotasında yer varsa izin verir", () => {
  assert.deepEqual(
    evaluateQuota(
      [{ recipientUnits: 100, quotaCountedAt: new Date(now.getTime() - 1_000) }],
      20,
      policy,
      now
    ),
    { allowed: true }
  );
});

test("saatlik limit dolduğunda en eski kaydın düşeceği zamanı döndürür", () => {
  const oldest = new Date(now.getTime() - 30 * 60_000);
  const decision = evaluateQuota(
    [
      { recipientUnits: 340, quotaCountedAt: oldest },
      { recipientUnits: 5, quotaCountedAt: new Date(now.getTime() - 1_000) },
    ],
    10,
    policy,
    now
  );

  assert.deepEqual(decision, {
    allowed: false,
    retryAt: new Date(oldest.getTime() + 60 * 60_000),
  });
});

test("iki pencere de doluysa daha geç açılan pencereyi bekler", () => {
  const hourlyRelease = new Date(now.getTime() + 10_000);
  const dailyRelease = new Date(now.getTime() + 20_000);
  const decision = evaluateQuota(
    [
      {
        recipientUnits: 350,
        quotaCountedAt: new Date(hourlyRelease.getTime() - 60 * 60_000),
      },
      {
        recipientUnits: 1_450,
        quotaCountedAt: new Date(dailyRelease.getTime() - 24 * 60 * 60_000),
      },
    ],
    1,
    policy,
    now
  );

  assert.deepEqual(decision, { allowed: false, retryAt: dailyRelease });
});

test("tek delivery limitten büyükse kalıcı quota ihlali döndürür", () => {
  assert.deepEqual(evaluateQuota([], 351, policy, now), {
    allowed: false,
    retryAt: null,
  });
});
