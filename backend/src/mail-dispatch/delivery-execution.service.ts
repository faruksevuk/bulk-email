import { stat } from "node:fs/promises";
import { z } from "zod";
import { prisma } from "../database/prisma";
import type { SmtpSenderSettings, SendMessageOptions } from "../mail/mailer";
import type { FileMailAttachment } from "../mail/mail.types";
import { renderHtmlTemplate, renderSubjectTemplate } from "../mail/template";
import { prepareUnsubscribeFooter } from "../mail/unsubscribe-footer";
import { getStoredAttachmentPath } from "../mail-groups/mail-group.storage";
import { authorizeDeliverySend } from "./delivery-authorization.service";
import { settleProcessingDelivery } from "./delivery-lifecycle.service";

const snapshotSchema = z.object({
  firstName: z.string(),
  lastName: z.string().nullable(),
  salutation: z.string().nullable(),
  sector: z.string().nullable(),
  company: z.string().nullable(),
  location: z.string().nullable(),
  description: z.string().nullable(),
});

export type PreparedDelivery = {
  deliveryId: string;
  smtpCredentialId: string;
  attemptCount: number;
  smtpSettings: SmtpSenderSettings;
  message: SendMessageOptions;
};

async function failPreparation(options: {
  deliveryId: string;
  smtpCredentialId: string;
  workerId: string;
  reason: string;
  at: Date;
}) {
  const settled = await settleProcessingDelivery({
    ...options,
    outcome: "failed",
    error: options.reason,
  });
  return settled.applied
    ? { status: "failed" as const, reason: options.reason }
    : { status: "conflict" as const };
}

async function resolveAttachments(
  attachments: Array<{
    filename: string;
    storageKey: string;
    contentType: string;
    sizeBytes: number;
    cid: string | null;
  }>
): Promise<FileMailAttachment[]> {
  return Promise.all(
    attachments.map(async (attachment) => {
      const filePath = getStoredAttachmentPath(attachment.storageKey);
      const details = await stat(filePath);
      if (!details.isFile() || details.size !== attachment.sizeBytes) {
        throw new Error(`Attachment doğrulanamadı: ${attachment.filename}`);
      }
      return {
        filename: attachment.filename,
        path: filePath,
        contentType: attachment.contentType,
        ...(attachment.cid ? { cid: attachment.cid } : {}),
      };
    })
  );
}

export async function prepareDeliveryForSend(options: {
  deliveryId: string;
  smtpCredentialId: string;
  workerId: string;
  at?: Date;
}) {
  const at = options.at ?? new Date();
  const delivery = await prisma.mailDelivery.findUnique({
    where: { id: options.deliveryId },
    select: {
      id: true,
      status: true,
      leaseOwner: true,
      smtpCredentialId: true,
      contactId: true,
      recipientEmail: true,
      recipientSnapshot: true,
      attemptCount: true,
      messageId: true,
      mailGroup: {
        select: {
          subjectTemplate: true,
          htmlTemplate: true,
          cc: true,
          unsubscribeBaseUrlSnapshot: true,
          unsubscribeTextSnapshot: true,
          attachments: {
            orderBy: { sequence: "asc" },
            select: {
              filename: true,
              storageKey: true,
              contentType: true,
              sizeBytes: true,
              cid: true,
            },
          },
        },
      },
      smtpCredential: {
        select: {
          id: true,
          name: true,
          host: true,
          port: true,
          username: true,
          passwordEncrypted: true,
          fromEmail: true,
          fromName: true,
        },
      },
    },
  });
  if (
    !delivery ||
    delivery.status !== "processing" ||
    delivery.leaseOwner !== options.workerId ||
    delivery.smtpCredentialId !== options.smtpCredentialId
  ) {
    return { status: "conflict" as const };
  }

  if (!delivery.contactId) {
    const authorization = await authorizeDeliverySend({ ...options, at });
    if (authorization.status === "ready") {
      throw new Error("Contact olmadan delivery gönderime açılamaz");
    }
    return authorization;
  }

  const snapshot = snapshotSchema.safeParse(delivery.recipientSnapshot);
  if (!snapshot.success) {
    return failPreparation({
      ...options,
      reason: "Recipient snapshot geçersiz",
      at,
    });
  }

  let attachments: FileMailAttachment[];
  try {
    attachments = await resolveAttachments(delivery.mailGroup.attachments);
  } catch (error) {
    return failPreparation({
      ...options,
      reason: error instanceof Error ? error.message : "Attachment okunamadı",
      at,
    });
  }

  const recipient = {
    ...snapshot.data,
    email: delivery.recipientEmail,
  };
  const subject = renderSubjectTemplate(
    delivery.mailGroup.subjectTemplate,
    recipient
  );
  const html = renderHtmlTemplate(delivery.mailGroup.htmlTemplate, recipient);
  const content = prepareUnsubscribeFooter(html, delivery.contactId, {
    unsubscribeBaseUrl: delivery.mailGroup.unsubscribeBaseUrlSnapshot,
    unsubscribeText: delivery.mailGroup.unsubscribeTextSnapshot,
  });
  const authorization = await authorizeDeliverySend({ ...options, at });
  if (authorization.status !== "ready") return authorization;

  return {
    status: "ready" as const,
    delivery: {
      deliveryId: delivery.id,
      smtpCredentialId: delivery.smtpCredentialId,
      attemptCount: delivery.attemptCount,
      smtpSettings: delivery.smtpCredential,
      message: {
        to: delivery.recipientEmail,
        cc: delivery.mailGroup.cc,
        messageId: delivery.messageId,
        subject,
        htmlContent: content.htmlContent,
        textContent: content.textContent,
        unsubscribeUrl: content.unsubscribeUrl,
        attachments,
      },
    } satisfies PreparedDelivery,
  };
}
