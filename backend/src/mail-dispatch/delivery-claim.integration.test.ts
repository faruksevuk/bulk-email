import assert from "node:assert/strict";
import { after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { prisma } from "../database/prisma";
import { claimNextDelivery } from "./delivery-claim.service";
import { prepareDeliveryForSend } from "./delivery-execution.service";
import { executePreparedDelivery } from "./delivery-sender.service";
import type { DispatchPolicy } from "./dispatch-quota";

after(() => prisma.$disconnect());

const policy: DispatchPolicy = {
  hourlyRecipientLimit: 350,
  dailyRecipientLimit: 1_800,
  deliveryLeaseMs: 60_000,
  maxAttempts: 3,
};

test("iki worker aynı SMTP lane üzerinden aynı anda delivery claim edemez", async () => {
  const smtpId = randomUUID();
  const groupId = randomUUID();
  const batchId = randomUUID();
  const deliveryId = randomUUID();
  const skippedDeliveryId = randomUUID();
  const contactId = randomUUID();
  const skippedContactId = randomUUID();
  const now = new Date();

  try {
    await prisma.smtpCredential.create({
      data: {
        id: smtpId,
        name: `claim-test-${smtpId}`,
        host: "localhost",
        port: 25,
        username: "test",
        passwordEncrypted: "test",
        fromEmail: "sender@example.com",
        dispatchState: { create: { nextAvailableAt: now } },
      },
    });
    await prisma.mailGroup.create({
      data: {
        id: groupId,
        name: "Delivery claim integration test",
        idempotencyKey: `claim-test-${groupId}`,
        payloadHash: "b".repeat(64),
        smtpCredentialId: smtpId,
        subjectTemplate: "Test",
        htmlTemplate: "<p>Test</p>",
        unsubscribeBaseUrlSnapshot: "https://example.com/unsubscribe",
        unsubscribeTextSnapshot: "Unsubscribe",
        status: "queued",
        totalCount: 2,
        pendingCount: 2,
      },
    });
    await prisma.contact.create({
      data: {
        id: contactId,
        firstName: "Ada",
        email: `${deliveryId}@example.com`,
      },
    });
    await prisma.contact.create({
      data: {
        id: skippedContactId,
        firstName: "Grace",
        email: `${skippedDeliveryId}@example.com`,
      },
    });
    await prisma.mailBatch.create({
      data: {
        id: batchId,
        mailGroupId: groupId,
        sequence: 1,
        status: "available",
        availableAt: now,
        totalCount: 2,
        pendingCount: 2,
      },
    });
    await prisma.mailDelivery.create({
      data: {
        id: deliveryId,
        mailGroupId: groupId,
        mailBatchId: batchId,
        smtpCredentialId: smtpId,
        contactId,
        recipientEmail: `${deliveryId}@example.com`,
        recipientSnapshot: {
          firstName: "Ada",
          lastName: null,
          salutation: null,
          sector: null,
          company: null,
          location: null,
          description: null,
        },
        recipientUnits: 1,
        nextAttemptAt: now,
        messageId: `<${deliveryId}@example.com>`,
        createdAt: new Date(now.getTime() - 2),
      },
    });
    await prisma.mailDelivery.create({
      data: {
        id: skippedDeliveryId,
        mailGroupId: groupId,
        mailBatchId: batchId,
        smtpCredentialId: smtpId,
        contactId: skippedContactId,
        recipientEmail: `${skippedDeliveryId}@example.com`,
        recipientSnapshot: {
          firstName: "Grace",
          lastName: null,
          salutation: null,
          sector: null,
          company: null,
          location: null,
          description: null,
        },
        recipientUnits: 1,
        nextAttemptAt: now,
        messageId: `<${skippedDeliveryId}@example.com>`,
        createdAt: new Date(now.getTime() - 1),
      },
    });

    const claims = await Promise.all(
      ["worker-1", "worker-2"].map((workerId) =>
        claimNextDelivery({ workerId, at: now, policy })
      )
    );
    const claimed = claims.filter((result) => result.status === "claimed");
    assert.equal(claimed.length, 1);
    assert.equal(claims.filter((result) => result.status === "idle").length, 1);

    const [delivery, group, batch, dispatchState] = await Promise.all([
      prisma.mailDelivery.findUniqueOrThrow({ where: { id: deliveryId } }),
      prisma.mailGroup.findUniqueOrThrow({ where: { id: groupId } }),
      prisma.mailBatch.findUniqueOrThrow({ where: { id: batchId } }),
      prisma.smtpDispatchState.findUniqueOrThrow({
        where: { smtpCredentialId: smtpId },
      }),
    ]);
    assert.equal(delivery.status, "processing");
    assert.equal(delivery.attemptCount, 1);
    assert.equal(delivery.leaseOwner, dispatchState.leaseOwner);
    assert.equal(group.pendingCount, 1);
    assert.equal(group.processingCount, 1);
    assert.equal(batch.pendingCount, 1);
    assert.equal(batch.processingCount, 1);

    const prepared = await prepareDeliveryForSend({
      deliveryId,
      smtpCredentialId: smtpId,
      workerId: dispatchState.leaseOwner!,
      at: now,
    });
    assert.equal(prepared.status, "ready");
    if (prepared.status !== "ready") throw new Error("Delivery hazırlanamadı");
    assert.equal(prepared.delivery.message.messageId, `<${deliveryId}@example.com>`);

    const completed = await executePreparedDelivery({
      delivery: prepared.delivery,
      workerId: dispatchState.leaseOwner!,
      sender: async () => ({ accepted: [`${deliveryId}@example.com`] }),
      now: () => now,
      random: () => 0,
    });
    assert.equal(completed.status, "sent");

    const [sentDelivery, activeGroup, releasedLane] = await Promise.all([
      prisma.mailDelivery.findUniqueOrThrow({ where: { id: deliveryId } }),
      prisma.mailGroup.findUniqueOrThrow({ where: { id: groupId } }),
      prisma.smtpDispatchState.findUniqueOrThrow({
        where: { smtpCredentialId: smtpId },
      }),
    ]);
    assert.equal(sentDelivery.status, "sent");
    assert.equal(activeGroup.status, "running");
    assert.equal(releasedLane.leaseOwner, null);
    assert.equal(releasedLane.consecutiveFailureCount, 0);

    await prisma.contact.update({
      where: { id: skippedContactId },
      data: { isUnsubscribed: true },
    });
    const secondAt = new Date(now.getTime() + 2_000);
    const secondClaim = await claimNextDelivery({
      workerId: "worker-3",
      at: secondAt,
      policy,
    });
    assert.equal(secondClaim.status, "claimed");
    if (secondClaim.status !== "claimed") throw new Error("İkinci claim alınamadı");
    assert.equal(secondClaim.delivery.id, skippedDeliveryId);

    const skipped = await prepareDeliveryForSend({
      deliveryId: skippedDeliveryId,
      smtpCredentialId: smtpId,
      workerId: "worker-3",
      at: secondAt,
    });
    assert.equal(skipped.status, "skipped");

    const [finalGroup, finalDelivery, finalLane] = await Promise.all([
      prisma.mailGroup.findUniqueOrThrow({ where: { id: groupId } }),
      prisma.mailDelivery.findUniqueOrThrow({
        where: { id: skippedDeliveryId },
      }),
      prisma.smtpDispatchState.findUniqueOrThrow({
        where: { smtpCredentialId: smtpId },
      }),
    ]);
    assert.equal(finalDelivery.status, "skipped");
    assert.equal(finalGroup.status, "completed");
    assert.equal(finalGroup.sentCount, 1);
    assert.equal(finalGroup.skippedCount, 1);
    assert.equal(finalLane.leaseOwner, null);
  } finally {
    await prisma.mailGroup.deleteMany({ where: { id: groupId } });
    await prisma.contact.deleteMany({
      where: { id: { in: [contactId, skippedContactId] } },
    });
    await prisma.smtpCredential.deleteMany({ where: { id: smtpId } });
  }
});
