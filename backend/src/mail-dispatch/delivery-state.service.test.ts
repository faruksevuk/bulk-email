import assert from "node:assert/strict";
import test from "node:test";
import {
  getCounterMove,
  validateDeliveryTransition,
  type DeliveryTransition,
} from "./delivery-state.service";

const now = new Date("2026-08-10T10:00:00.000Z");

test("durumları doğru snapshot sayaçlarına eşler", () => {
  assert.deepEqual(getCounterMove("pending", "processing"), {
    from: "pendingCount",
    to: "processingCount",
  });
  assert.deepEqual(getCounterMove("sending", "uncertain"), {
    from: "sendingCount",
    to: "uncertainCount",
  });
});

test("claim için gelecekte lease zorunludur", () => {
  const transition: DeliveryTransition = {
    deliveryId: "delivery-1",
    from: "pending",
    to: "processing",
    leaseOwner: "worker-1",
    leaseUntil: now,
  };

  assert.throws(
    () => validateDeliveryTransition(transition, now),
    /leaseUntil gelecekte olmalıdır/
  );
});

test("retry geçmiş bir zamana planlanamaz", () => {
  const transition: DeliveryTransition = {
    deliveryId: "delivery-1",
    from: "sending",
    to: "pending",
    leaseOwner: "worker-1",
    nextAttemptAt: new Date(now.getTime() - 1),
    error: "temporary failure",
  };

  assert.throws(
    () => validateDeliveryTransition(transition, now),
    /nextAttemptAt geçmişte olamaz/
  );
});

test("boş lease sahibi reddedilir", () => {
  const transition: DeliveryTransition = {
    deliveryId: "delivery-1",
    from: "processing",
    to: "sending",
    leaseOwner: "   ",
  };

  assert.throws(
    () => validateDeliveryTransition(transition, now),
    /leaseOwner boş olamaz/
  );
});
