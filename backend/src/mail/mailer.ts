import type { SentMessageInfo, Transporter } from "nodemailer";
import { decrypt } from "../smtp/encryption";
import { createSmtpTransport } from "../smtp/smtp.transport";
import type { MailAttachment } from "./mail.types";

export type SmtpSettings = {
  id: string;
  name: string;
  host: string;
  port: number;
  username: string;
  passwordEncrypted: string;
  fromEmail: string;
  fromName: string | null;
  signatureHtml: string | null;
  signatureMode: "none" | "html" | "image";
  signatureImage: {
    content: Uint8Array;
    contentType: string;
    linkUrl: string | null;
  } | null;
};

export type SendMessageOptions = {
  to: string;
  cc?: string[];
  subject?: string;
  htmlContent?: string;
  attachments: MailAttachment[];
};

export function createSmtpTransporter(settings: SmtpSettings): Transporter {
  return createSmtpTransport({
    host: settings.host,
    port: settings.port,
    email: settings.username,
    password: decrypt(settings.passwordEncrypted),
  });
}

export async function sendMessage(
  transporter: Transporter,
  settings: SmtpSettings,
  options: SendMessageOptions
): Promise<SentMessageInfo> {
  return transporter.sendMail({
    from: settings.fromName
      ? { address: settings.fromEmail, name: settings.fromName }
      : settings.fromEmail,
    to: options.to,
    cc: options.cc?.length ? options.cc : undefined,
    subject: options.subject,
    html: options.htmlContent,
    attachments: options.attachments.map((attachment) => ({
      filename: attachment.filename,
      content: attachment.content,
      contentType: attachment.contentType,
      cid: attachment.cid,
    })),
  });
}
