import type { Transporter } from "nodemailer";
import { ApiError } from "../common/ApiError";
import { prisma } from "../database/prisma";
import {
  getMailSettings,
  type MailSettings,
} from "../mail-settings/mail-settings.service";
import { createSmtpTransporter, sendMessage, type SmtpSettings } from "./mailer";
import type { MailAttachment, SendMailInput } from "./mail.types";
import { prepareSignature } from "./signature";
import {
  getSelectedRecipients,
  type SelectedRecipient,
} from "./recipient-selection";
import {
  renderHtmlTemplate,
  renderSubjectTemplate,
} from "./template";
import { prepareUnsubscribeFooter } from "./unsubscribe-footer";

type SendResult = {
  contactId: string;
  email: string;
  status: "sent" | "failed";
  reason?: string;
  messageId?: string;
};

type RenderedRecipientMail = {
  subject: string;
  htmlContent: string;
  textContent: string;
  unsubscribeUrl: string;
  inlineAttachments: MailAttachment[];
};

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

function renderRecipientMail(
  input: SendMailInput,
  smtpSettings: SmtpSettings & { id: string },
  recipient: SelectedRecipient,
  mailSettings: MailSettings
): RenderedRecipientMail {
  const subject = renderSubjectTemplate(input.subject ?? "", recipient);
  const preparedSignature = prepareSignature(
    input.htmlContent ?? "",
    smtpSettings
  );
  const renderedHtml = renderHtmlTemplate(
    preparedSignature.htmlContent,
    recipient
  );
  const preparedFooter = prepareUnsubscribeFooter(
    renderedHtml,
    recipient.id,
    mailSettings
  );

  return {
    subject,
    ...preparedFooter,
    inlineAttachments: preparedSignature.inlineAttachments,
  };
}

async function createAuditLog(
  recipient: SelectedRecipient,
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
  recipient: SelectedRecipient,
  mailSettings: MailSettings
): Promise<SendResult> {
  const rendered = renderRecipientMail(
    input,
    smtpSettings,
    recipient,
    mailSettings
  );

  try {
    const info = await sendMessage(transporter, smtpSettings, {
      to: recipient.email,
      cc: input.cc,
      subject: rendered.subject,
      htmlContent: rendered.htmlContent,
      textContent: rendered.textContent,
      unsubscribeUrl: rendered.unsubscribeUrl,
      attachments: [...attachments, ...rendered.inlineAttachments],
    });

    try {
      await createAuditLog(
        recipient,
        smtpSettings.id,
        rendered.subject,
        rendered.htmlContent,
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
        rendered.subject,
        rendered.htmlContent,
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
  const recipients = input.recipientSelection
    ? await getSelectedRecipients(input.recipientSelection)
    : [];

  if (recipients.length === 0) {
    return { total: 0, sent: 0, failed: 0, results: [] as SendResult[] };
  }

  const mailSettings = await getMailSettings();

  if (!mailSettings.unsubscribeBaseUrl) {
    throw new ApiError(
      400,
      "Gönderimden önce Ayarlar bölümünde abonelikten çıkma adresini tanımlayın"
    );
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
        const rendered = renderRecipientMail(
          input,
          smtpSettings,
          recipient,
          mailSettings
        );

        try {
          await createAuditLog(
            recipient,
            smtpSettings.id,
            rendered.subject,
            rendered.htmlContent,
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
        sendToRecipient(
          transporter,
          smtpSettings,
          input,
          attachments,
          recipient,
          mailSettings
        )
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
