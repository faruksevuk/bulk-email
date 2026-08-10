import assert from "node:assert/strict";
import { after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { prisma } from "../database/prisma";
import { transitionDelivery } from "./delivery-state.service";

after(() => prisma.$disconnect());

test("iki worker aynı delivery geçişini ve sayaçları iki kez uygulayamaz", async () => {
  const smtpId = randomUUID();
  const groupId = randomUUID();
  const batchId = randomUUID();
  const deliveryId = randomUUID();
  const now = new Date();

  try {
    await prisma.smtpCredential.create({
      data: {
        id: smtpId,
        name: `state-test-${smtpId}`,
        host: "localhost",
        port: 25,
        username: "test",
        passwordEncrypted: "test",
        fromEmail: "sender@example.com",
      },
    });
    await prisma.mailGroup.create({
      data: {
        id: groupId,
        name: "Delivery state integration test",
        idempotencyKey: `state-test-${groupId}`,
        payloadHash: "a".repeat(64),
        smtpCredentialId: smtpId,
        subjectTemplate: "Test",
        htmlTemplate: "<p>Test</p>",
        unsubscribeBaseUrlSnapshot: "https://example.com/unsubscribe",
        unsubscribeTextSnapshot: "Unsubscribe",
        status: "queued",
        totalCount: 1,
        pendingCount: 1,
      },
    });
    await prisma.mailBatch.create({
      data: {
        id: batchId,
        mailGroupId: groupId,
        sequence: 1,
        status: "available",
        availableAt: now,
        totalCount: 1,
        pendingCount: 1,
      },
    });
    await prisma.mailDelivery.create({
      data: {
        id: deliveryId,
        mailGroupId: groupId,
        mailBatchId: batchId,
        smtpCredentialId: smtpId,
        recipientEmail: `${deliveryId}@example.com`,
        recipientSnapshot: {},
        recipientUnits: 1,
        nextAttemptAt: now,
        messageId: `<${deliveryId}@example.com>`,
      },
    });

    const leaseUntil = new Date(now.getTime() + 60_000);
    const claims = await Promise.all(
      ["worker-1", "worker-2"].map((leaseOwner) =>
        transitionDelivery({
          deliveryId,
          from: "pending",
          to: "processing",
          leaseOwner,
          leaseUntil,
          at: now,
        })
      )
    );
    assert.equal(claims.filter((result) => result.applied).length, 1);

    const winner = claims[0]?.applied ? "worker-1" : "worker-2";
    assert.equal(
      (
        await transitionDelivery({
          deliveryId,
          from: "processing",
          to: "sending",
          leaseOwner: winner,
          at: now,
        })
      ).applied,
      true
    );
    assert.equal(
      (
        await transitionDelivery({
          deliveryId,
          from: "sending",
          to: "sent",
          leaseOwner: winner,
          at: now,
        })
      ).applied,
      true
    );

    const [group, batch, delivery] = await Promise.all([
      prisma.mailGroup.findUniqueOrThrow({ where: { id: groupId } }),
      prisma.mailBatch.findUniqueOrThrow({ where: { id: batchId } }),
      prisma.mailDelivery.findUniqueOrThrow({ where: { id: deliveryId } }),
    ]);
    assert.equal(group.status, "completed");
    assert.equal(group.sentCount, 1);
    assert.equal(group.revision, 3);
    assert.equal(batch.status, "completed");
    assert.equal(batch.sentCount, 1);
    assert.equal(delivery.status, "sent");
    assert.equal(delivery.attemptCount, 1);
    assert.ok(delivery.quotaCountedAt);
    assert.ok(delivery.sentAt);
  } finally {
    await prisma.mailGroup.deleteMany({ where: { id: groupId } });
    await prisma.smtpCredential.deleteMany({ where: { id: smtpId } });
  }
});
