import type { Transporter } from "nodemailer";
import { ApiError } from "../common/ApiError";
import { prisma } from "../database/prisma";
import type { Prisma } from "../generated/prisma/client";
import { createSmtpTransporter, sendMessage, type SmtpSettings } from "./mailer";
import type { MailAttachment, SendMailInput } from "./mail.types";
import { prepareSignature } from "./signature";
import {
  renderHtmlTemplate,
  renderSubjectTemplate,
  type TemplateContact,
} from "./template";

type Recipient = TemplateContact & {
  id: string;
};

type SendResult = {
  contactId: string;
  email: string;
  status: "sent" | "failed";
  reason?: string;
  messageId?: string;
};

async function getRecipients(input: SendMailInput): Promise<Recipient[]> {
  const selection = input.recipientSelection;

  if (!selection) {
    return [];
  }

  const conditions: Prisma.ContactWhereInput[] = [{ isUnsubscribed: false }];

  if (selection.mode === "sectors") {
    conditions.push({ sector: { in: selection.sectors ?? [] } });
  }

  if (selection.mode === "contacts") {
    conditions.push({ id: { in: selection.contactIds ?? [] } });
  }

  if (selection.excludeSectors?.length) {
    conditions.push({
      OR: [
        { sector: null },
        { sector: { notIn: selection.excludeSectors } },
      ],
    });
  }

  if (selection.excludeContactIds?.length) {
    conditions.push({ id: { notIn: selection.excludeContactIds } });
  }

  return prisma.contact.findMany({
    where: {
      AND: conditions,
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      salutation: true,
      email: true,
      sector: true,
      company: true,
      location: true,
      description: true,
    },
  });
}

async function getSmtpSettings(
  smtpCredentialId?: string
): Promise<SmtpSettings | null> {
  if (smtpCredentialId) {
    return prisma.smtpCredential.findFirst({
      where: { id: smtpCredentialId, isActive: true },
      include: { signatureImage: true },
    });
  }

  return prisma.smtpCredential.findFirst({
    where: { isActive: true },
    orderBy: { name: "asc" },
    include: { signatureImage: true },
  });
}

function getReason(error: unknown) {
  return error instanceof Error ? error.message : "Bilinmeyen gönderim hatası";
}

async function createAuditLog(
  recipient: Recipient,
  smtpCredentialId: string,
  subject: string,
  renderedContent: string,
  status: "sent" | "failed",
  reason?: string
) {
  return prisma.auditLog.create({
    data: {
      contactId: recipient.id,
      recipientEmail: recipient.email,
      smtpCredentialId,
      subject,
      renderedContent,
      status,
      reason,
    },
  });
}

async function sendToRecipient(
  transporter: Transporter,
  smtpSettings: SmtpSettings & { id: string },
  input: SendMailInput,
  attachments: MailAttachment[],
  recipient: Recipient
): Promise<SendResult> {
  const subject = renderSubjectTemplate(input.subject ?? "", recipient);
  const preparedContent = prepareSignature(
    input.htmlContent ?? "",
    smtpSettings
  );
  const htmlContent = renderHtmlTemplate(
    preparedContent.htmlContent,
    recipient
  );

  try {
    const info = await sendMessage(transporter, smtpSettings, {
      to: recipient.email,
      cc: input.cc,
      subject,
      htmlContent,
      attachments: [...attachments, ...preparedContent.inlineAttachments],
    });

    try {
      await createAuditLog(
        recipient,
        smtpSettings.id,
        subject,
        htmlContent,
        "sent"
      );
    } catch (auditError) {
      console.error("Gönderilen e-posta için audit kaydı yazılamadı:", auditError);
    }

    return {
      contactId: recipient.id,
      email: recipient.email,
      status: "sent",
      messageId: info.messageId,
    };
  } catch (error) {
    const reason = getReason(error);

    try {
      await createAuditLog(
        recipient,
        smtpSettings.id,
        subject,
        htmlContent,
        "failed",
        reason
      );
    } catch (auditError) {
      console.error("Başarısız e-posta için audit kaydı yazılamadı:", auditError);
    }

    return {
      contactId: recipient.id,
      email: recipient.email,
      status: "failed",
      reason,
    };
  }
}

export async function sendMailToContacts(
  input: SendMailInput,
  attachments: MailAttachment[]
) {
  const recipients = await getRecipients(input);

  if (recipients.length === 0) {
    return { total: 0, sent: 0, failed: 0, results: [] as SendResult[] };
  }

  const smtpSettings = await getSmtpSettings(input.smtpCredentialId);

  if (!smtpSettings) {
    throw new ApiError(400, "Aktif bir SMTP hesabı bulunamadı");
  }

  let transporter: Transporter | undefined;

  try {
    transporter = createSmtpTransporter(smtpSettings);
    await transporter.verify();
  } catch (error) {
    transporter?.close();
    const reason = getReason(error);
    const results = await Promise.all(
      recipients.map(async (recipient) => {
        const subject = renderSubjectTemplate(input.subject ?? "", recipient);
        const preparedContent = prepareSignature(
          input.htmlContent ?? "",
          smtpSettings
        );
        const htmlContent = renderHtmlTemplate(
          preparedContent.htmlContent,
          recipient
        );

        try {
          await createAuditLog(
            recipient,
            smtpSettings.id,
            subject,
            htmlContent,
            "failed",
            reason
          );
        } catch (auditError) {
          console.error("SMTP doğrulama hatası için audit kaydı yazılamadı:", auditError);
        }

        return {
          contactId: recipient.id,
          email: recipient.email,
          status: "failed" as const,
          reason,
        };
      })
    );

    return { total: results.length, sent: 0, failed: results.length, results };
  }

  try {
    const results = await Promise.all(
      recipients.map((recipient) =>
        sendToRecipient(transporter, smtpSettings, input, attachments, recipient)
      )
    );

    return {
      total: results.length,
      sent: results.filter((result) => result.status === "sent").length,
      failed: results.filter((result) => result.status === "failed").length,
      results,
    };
  } finally {
    transporter?.close();
  }
}
