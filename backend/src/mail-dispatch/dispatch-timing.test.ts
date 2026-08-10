import assert from "node:assert/strict";
import test from "node:test";
import {
  getNextAvailableAt,
  getNextBatchAvailableAt,
  getRetryAt,
  type DispatchTimingPolicy,
} from "./dispatch-timing";

const at = new Date("2026-08-10T12:00:00.000Z");
const policy: DispatchTimingPolicy = {
  minDelayMs: 2_000,
  maxDelayMs: 6_000,
  retryBaseMs: 30_000,
  retryMaxMs: 600_000,
};

test("mail arası gecikmeyi tanımlı aralıkta üretir", () => {
  assert.equal(getNextAvailableAt(at, policy, () => 0).getTime(), at.getTime() + 2_000);
  assert.equal(
    getNextAvailableAt(at, policy, () => 0.999999).getTime(),
    at.getTime() + 6_000
  );
});

test("retry gecikmesini exponential artırıp üst sınırda tutar", () => {
  assert.equal(getRetryAt(at, 1, policy).getTime(), at.getTime() + 30_000);
  assert.equal(getRetryAt(at, 3, policy).getTime(), at.getTime() + 120_000);
  assert.equal(getRetryAt(at, 10, policy).getTime(), at.getTime() + 600_000);
});

test("batch gecikmesini 30-90 saniye aralığında üretir", () => {
  assert.equal(
    getNextBatchAvailableAt(at, 30_000, 90_000, () => 0).getTime(),
    at.getTime() + 30_000
  );
  assert.equal(
    getNextBatchAvailableAt(at, 30_000, 90_000, () => 0.999999).getTime(),
    at.getTime() + 90_000
  );
});
