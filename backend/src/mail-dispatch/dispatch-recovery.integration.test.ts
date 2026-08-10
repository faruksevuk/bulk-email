import assert from "node:assert/strict";
import { after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { prisma } from "../database/prisma";
import { recoverNextExpiredLease } from "./dispatch-recovery.service";

after(() => prisma.$disconnect());

async function createExpiredFixture(
  status: "processing" | "sending",
  withNextBatch = false
) {
  const ids = {
    smtpId: randomUUID(),
    groupId: randomUUID(),
    batchId: randomUUID(),
    deliveryId: randomUUID(),
    nextBatchId: randomUUID(),
    nextDeliveryId: randomUUID(),
  };
  const now = new Date();
  const expiredAt = new Date(now.getTime() - 1_000);

  await prisma.smtpCredential.create({
    data: {
      id: ids.smtpId,
      name: `recovery-test-${ids.smtpId}`,
      host: "localhost",
      port: 25,
      username: "test",
      passwordEncrypted: "test",
      fromEmail: "sender@example.com",
      dispatchState: {
        create: {
          leaseOwner: "crashed-worker",
          leaseUntil: expiredAt,
          nextAvailableAt: expiredAt,
        },
      },
    },
  });
  await prisma.mailGroup.create({
    data: {
      id: ids.groupId,
      name: "Recovery integration test",
      idempotencyKey: `recovery-test-${ids.groupId}`,
      payloadHash: "c".repeat(64),
      smtpCredentialId: ids.smtpId,
      subjectTemplate: "Test",
      htmlTemplate: "<p>Test</p>",
      unsubscribeBaseUrlSnapshot: "https://example.com/unsubscribe",
      unsubscribeTextSnapshot: "Unsubscribe",
      status: "running",
      totalCount: withNextBatch ? 2 : 1,
      pendingCount: withNextBatch ? 1 : 0,
      processingCount: status === "processing" ? 1 : 0,
      sendingCount: status === "sending" ? 1 : 0,
      startedAt: expiredAt,
    },
  });
  await prisma.mailBatch.create({
    data: {
      id: ids.batchId,
      mailGroupId: ids.groupId,
      sequence: 1,
      status: "processing",
      availableAt: expiredAt,
      totalCount: 1,
      processingCount: status === "processing" ? 1 : 0,
      sendingCount: status === "sending" ? 1 : 0,
    },
  });
  if (withNextBatch) {
    await prisma.mailBatch.create({
      data: {
        id: ids.nextBatchId,
        mailGroupId: ids.groupId,
        sequence: 2,
        status: "pending",
        totalCount: 1,
        pendingCount: 1,
      },
    });
  }
  await prisma.mailDelivery.create({
    data: {
      id: ids.deliveryId,
      mailGroupId: ids.groupId,
      mailBatchId: ids.batchId,
      smtpCredentialId: ids.smtpId,
      recipientEmail: `${ids.deliveryId}@example.com`,
      recipientSnapshot: {},
      recipientUnits: 1,
      status,
      attemptCount: 1,
      nextAttemptAt: expiredAt,
      leaseOwner: "crashed-worker",
      leaseUntil: expiredAt,
      messageId: `<${ids.deliveryId}@example.com>`,
      quotaCountedAt: status === "sending" ? expiredAt : null,
      lastAttemptAt: expiredAt,
    },
  });
  if (withNextBatch) {
    await prisma.mailDelivery.create({
      data: {
        id: ids.nextDeliveryId,
        mailGroupId: ids.groupId,
        mailBatchId: ids.nextBatchId,
        smtpCredentialId: ids.smtpId,
        recipientEmail: `${ids.nextDeliveryId}@example.com`,
        recipientSnapshot: {},
        recipientUnits: 1,
        nextAttemptAt: now,
        messageId: `<${ids.nextDeliveryId}@example.com>`,
      },
    });
  }

  return { ...ids, now };
}

async function cleanup(groupId: string, smtpId: string) {
  await prisma.mailGroup.deleteMany({ where: { id: groupId } });
  await prisma.smtpCredential.deleteMany({ where: { id: smtpId } });
}

test("expired processing delivery güvenle pending durumuna döner", async () => {
  const fixture = await createExpiredFixture("processing");
  try {
    const result = await recoverNextExpiredLease(fixture.now);
    assert.equal(result.status, "requeued");

    const [delivery, group, lane] = await Promise.all([
      prisma.mailDelivery.findUniqueOrThrow({
        where: { id: fixture.deliveryId },
      }),
      prisma.mailGroup.findUniqueOrThrow({ where: { id: fixture.groupId } }),
      prisma.smtpDispatchState.findUniqueOrThrow({
        where: { smtpCredentialId: fixture.smtpId },
      }),
    ]);
    assert.equal(delivery.status, "pending");
    assert.equal(delivery.leaseOwner, null);
    assert.equal(group.pendingCount, 1);
    assert.equal(group.processingCount, 0);
    assert.equal(lane.leaseOwner, null);
  } finally {
    await cleanup(fixture.groupId, fixture.smtpId);
  }
});

test("expired sending uncertain olur ve sonraki batch gecikmeli açılır", async () => {
  const fixture = await createExpiredFixture("sending", true);
  try {
    const result = await recoverNextExpiredLease(fixture.now);
    assert.equal(result.status, "marked_uncertain");

    const [delivery, group, nextBatch, lane] = await Promise.all([
      prisma.mailDelivery.findUniqueOrThrow({
        where: { id: fixture.deliveryId },
      }),
      prisma.mailGroup.findUniqueOrThrow({ where: { id: fixture.groupId } }),
      prisma.mailBatch.findUniqueOrThrow({
        where: { id: fixture.nextBatchId },
      }),
      prisma.smtpDispatchState.findUniqueOrThrow({
        where: { smtpCredentialId: fixture.smtpId },
      }),
    ]);
    assert.equal(delivery.status, "uncertain");
    assert.ok(delivery.quotaCountedAt);
    assert.equal(group.uncertainCount, 1);
    assert.equal(group.pendingCount, 1);
    assert.equal(nextBatch.status, "available");
    assert.ok(nextBatch.availableAt);
    assert.ok(nextBatch.availableAt >= new Date(fixture.now.getTime() + 30_000));
    assert.ok(nextBatch.availableAt <= new Date(fixture.now.getTime() + 90_000));
    assert.equal(lane.leaseOwner, null);
  } finally {
    await cleanup(fixture.groupId, fixture.smtpId);
  }
});
