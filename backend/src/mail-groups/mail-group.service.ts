import { randomUUID } from "node:crypto";
import { ApiError } from "../common/ApiError";
import { prisma } from "../database/prisma";
import { Prisma } from "../generated/prisma/client";
import { getMailSettings } from "../mail-settings/mail-settings.service";
import { getSelectedRecipients } from "../mail/recipient-selection";
import { prepareSignature } from "../mail/signature";
import {
  createPayloadHash,
  normalizeMailGroupInput,
} from "./mail-group.payload";
import {
  cleanupStagedPaths,
  finalizeGroupAttachments,
  removeGroupStorage,
  stageBuffer,
  type StagedMailAttachment,
} from "./mail-group.storage";
import type { CreateMailGroupInput, MailGroupAction } from "./mail-group.types";

const BATCH_SIZE = 50;
const INSERT_SIZE = 1_000;
type BatchPlan = Prisma.MailBatchCreateManyInput & { id: string };

const summarySelect = {
  id: true,
  name: true,
  status: true,
  totalCount: true,
  pendingCount: true,
  processingCount: true,
  sendingCount: true,
  sentCount: true,
  failedCount: true,
  uncertainCount: true,
  skippedCount: true,
  cancelledCount: true,
  revision: true,
  createdAt: true,
  startedAt: true,
  completedAt: true,
  updatedAt: true,
} as const;

const groupDetailSelect = {
  ...summarySelect,
  smtpCredential: { select: { id: true, name: true, fromEmail: true } },
  batches: {
    orderBy: { sequence: "asc" },
    select: {
      id: true, sequence: true, status: true, availableAt: true, totalCount: true,
      pendingCount: true, processingCount: true, sendingCount: true, sentCount: true,
      failedCount: true, uncertainCount: true, skippedCount: true, cancelledCount: true,
      completedAt: true,
    },
  },
} as const;

async function findByIdempotencyKey(key: string) {
  return prisma.mailGroup.findUnique({
    where: { idempotencyKey: key },
    select: { ...summarySelect, payloadHash: true },
  });
}

function resolveExisting(
  existing: Awaited<ReturnType<typeof findByIdempotencyKey>>,
  payloadHash: string
) {
  if (!existing) return null;
  if (existing.payloadHash !== payloadHash) {
    throw new ApiError(
      409,
      "Idempotency-Key farklı bir gönderim için kullanılmış"
    );
  }

  const { payloadHash: _payloadHash, ...summary } = existing;
  return summary;
}

function createMessageId(deliveryId: string, fromEmail: string) {
  const domain = fromEmail.split("@").at(-1)?.toLowerCase() || "localhost";
  return `<${deliveryId}@${domain}>`;
}

export async function createMailGroup(
  input: CreateMailGroupInput,
  idempotencyKey: string,
  uploadedAttachments: StagedMailAttachment[] = []
) {
  const normalized = normalizeMailGroupInput(input);
  const payloadHash = createPayloadHash(normalized, uploadedAttachments);
  const existing = resolveExisting(
    await findByIdempotencyKey(idempotencyKey),
    payloadHash
  );
  if (existing) return existing;

  const [smtpCredential, mailSettings] = await Promise.all([
    prisma.smtpCredential.findFirst({
      where: { id: normalized.smtpCredentialId, isActive: true },
      include: { signatureImage: true },
    }),
    getMailSettings(),
  ]);

  if (!smtpCredential) {
    throw new ApiError(400, "Aktif SMTP hesabı bulunamadı");
  }
  if (!mailSettings.unsubscribeBaseUrl) {
    throw new ApiError(400, "Önce abonelikten çıkma adresini tanımlayın");
  }

  const preparedSignature = prepareSignature(
    normalized.htmlContent,
    smtpCredential
  );
  const groupId = randomUUID();
  const stagedSignatureAttachments: StagedMailAttachment[] = [];
  let keepGroupStorage = false;

  try {
    for (const attachment of preparedSignature.inlineAttachments) {
      stagedSignatureAttachments.push(
        await stageBuffer({
          filename: attachment.filename,
          contentType: attachment.contentType,
          content: attachment.content,
          cid: attachment.cid,
        })
      );
    }

    const recipients = await getSelectedRecipients(
      normalized.recipientSelection
    );
    const now = new Date();
    const batchCount = Math.ceil(recipients.length / BATCH_SIZE);
    const batches: BatchPlan[] = Array.from(
      { length: batchCount },
      (_, index) => {
        const totalCount = Math.min(
          BATCH_SIZE,
          recipients.length - index * BATCH_SIZE
        );
        return {
          id: randomUUID(),
          mailGroupId: groupId,
          sequence: index + 1,
          status: index === 0 ? "available" : "pending",
          availableAt: index === 0 ? now : null,
          totalCount,
          pendingCount: totalCount,
          createdAt: now,
          updatedAt: now,
        };
      }
    );
    const storedAttachments = await finalizeGroupAttachments(groupId, [
      ...uploadedAttachments,
      ...stagedSignatureAttachments,
    ]);

    const group = await prisma.$transaction(
      async (transaction) => {
        await transaction.smtpDispatchState.upsert({
          where: { smtpCredentialId: normalized.smtpCredentialId },
          create: { smtpCredentialId: normalized.smtpCredentialId },
          update: {},
        });
        const group = await transaction.mailGroup.create({
          data: {
            id: groupId,
            name: normalized.name,
            idempotencyKey,
            payloadHash,
            smtpCredentialId: normalized.smtpCredentialId,
            subjectTemplate: normalized.subject,
            htmlTemplate: preparedSignature.htmlContent,
            cc: normalized.cc,
            unsubscribeBaseUrlSnapshot: mailSettings.unsubscribeBaseUrl,
            unsubscribeTextSnapshot: mailSettings.unsubscribeText,
            status: recipients.length ? "queued" : "completed",
            totalCount: recipients.length,
            pendingCount: recipients.length,
            completedAt: recipients.length ? null : now,
            createdAt: now,
            updatedAt: now,
          },
          select: summarySelect,
        });

        if (storedAttachments.length) {
          await transaction.mailGroupAttachment.createMany({
            data: storedAttachments.map((attachment) => ({
              id: randomUUID(),
              mailGroupId: groupId,
              sequence: attachment.sequence,
              filename: attachment.filename,
              storageKey: attachment.storageKey,
              contentType: attachment.contentType,
              sizeBytes: attachment.sizeBytes,
              checksumSha256: attachment.checksumSha256,
              cid: attachment.cid,
              createdAt: now,
            })),
          });
        }

        if (!recipients.length) return group;
        await transaction.mailBatch.createMany({ data: batches });

        for (let offset = 0; offset < recipients.length; offset += INSERT_SIZE) {
          const data: Prisma.MailDeliveryCreateManyInput[] = recipients
            .slice(offset, offset + INSERT_SIZE)
            .map((recipient, index) => {
              const deliveryId = randomUUID();
              const batch = batches[Math.floor((offset + index) / BATCH_SIZE)];
              if (!batch) {
                throw new Error("Mail batch planı oluşturulamadı");
              }
              return {
                id: deliveryId,
                mailGroupId: groupId,
                mailBatchId: batch.id,
                smtpCredentialId: normalized.smtpCredentialId,
                contactId: recipient.id,
                recipientEmail: recipient.email,
                recipientSnapshot: {
                  firstName: recipient.firstName,
                  lastName: recipient.lastName,
                  salutation: recipient.salutation,
                  sector: recipient.sector,
                  company: recipient.company,
                  location: recipient.location,
                  description: recipient.description,
                },
                recipientUnits: new Set([
                  recipient.email,
                  ...normalized.cc,
                ]).size,
                nextAttemptAt: now,
                messageId: createMessageId(
                  deliveryId,
                  smtpCredential.fromEmail
                ),
                createdAt: now,
                updatedAt: now,
              };
            });

          await transaction.mailDelivery.createMany({ data });
        }

        return group;
      },
      { maxWait: 5_000, timeout: 60_000 }
    );
    keepGroupStorage = true;
    return group;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const raced = resolveExisting(
        await findByIdempotencyKey(idempotencyKey),
        payloadHash
      );
      if (raced) return raced;
    }
    throw error;
  } finally {
    await cleanupStagedPaths(
      stagedSignatureAttachments.map((attachment) => attachment.stagingPath)
    );
    if (!keepGroupStorage) await removeGroupStorage(groupId);
  }
}

export function getMailGroups() {
  return prisma.mailGroup.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    select: groupDetailSelect,
  });
}

export async function updateMailGroup(
  id: string,
  action: MailGroupAction
) {
  const now = new Date();
  return prisma.$transaction(async (transaction) => {
    const group = await transaction.mailGroup.findUnique({
      where: { id },
      select: { id: true, status: true },
    });
    if (!group) throw new ApiError(404, "Mail grubu bulunamadı");

    if (action === "pause") {
      if (!["queued", "running"].includes(group.status)) {
        throw new ApiError(409, "Bu mail grubu duraklatılamaz");
      }
      await transaction.mailGroup.update({ where: { id }, data: { status: "paused" } });
    } else if (action === "resume") {
      if (group.status !== "paused") {
        throw new ApiError(409, "Yalnızca duraklatılmış grup devam ettirilebilir");
      }
      await transaction.mailGroup.update({ where: { id }, data: { status: "queued", completedAt: null } });
    } else {
      if (!["queued", "running", "paused", "cancelling"].includes(group.status)) {
        throw new ApiError(409, "Bu mail grubu iptal edilemez");
      }
      const cancelled = await transaction.mailDelivery.groupBy({
        by: ["mailBatchId"],
        where: { mailGroupId: id, status: "pending" },
        _count: { _all: true },
      });
      const total = cancelled.reduce((sum, item) => sum + item._count._all, 0);
      if (total) {
        await transaction.mailDelivery.updateMany({
          where: { mailGroupId: id, status: "pending" },
          data: { status: "cancelled", lastError: "Mail grubu kullanıcı tarafından iptal edildi", updatedAt: now },
        });
        for (const batch of cancelled) {
          await transaction.mailBatch.update({
            where: { id: batch.mailBatchId },
            data: { pendingCount: { decrement: batch._count._all }, cancelledCount: { increment: batch._count._all } },
          });
        }
        await transaction.mailGroup.update({
          where: { id },
          data: { pendingCount: { decrement: total }, cancelledCount: { increment: total }, revision: { increment: 1 } },
        });
      }
      const active = await transaction.mailDelivery.count({
        where: { mailGroupId: id, status: { in: ["processing", "sending"] } },
      });
      await transaction.mailGroup.update({
        where: { id },
        data: active ? { status: "cancelling" } : { status: "cancelled", completedAt: now },
      });
    }
    return transaction.mailGroup.findUniqueOrThrow({ where: { id }, select: groupDetailSelect });
  });
}
