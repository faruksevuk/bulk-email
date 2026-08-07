export type Page = "mail" | "contacts" | "audit" | "settings";

export type Contact = {
  id: string;
  firstName: string;
  lastName: string | null;
  email: string;
  sector: string | null;
  company: string | null;
  location: string | null;
  description: string | null;
  salutation: string | null;
  isUnsubscribed: boolean;
};

export type SignatureMode = "none" | "html" | "image";

export type SmtpCredential = {
  id: string;
  name: string;
  host: string;
  port: number;
  username: string;
  fromEmail: string;
  fromName: string | null;
  signatureHtml: string | null;
  signatureMode: SignatureMode;
  signatureImage: {
    contentType: string;
    linkUrl: string | null;
  } | null;
  isActive: boolean;
};

export type MailSettings = {
  closingText: string;
  unsubscribeBaseUrl: string;
  unsubscribeText: string;
};

export type SendSummary = {
  total: number;
  sent: number;
  failed: number;
};

export type Notice = {
  kind: "success" | "warning";
  message: string;
};

export type AuditLog = {
  id: string;
  recipientEmail: string | null;
  subject: string;
  renderedContent: string;
  status: "sent" | "failed";
  reason: string | null;
  sentAt: string;
  contact: Pick<Contact, "id" | "firstName" | "lastName" | "email"> | null;
  smtpCredential: Pick<SmtpCredential, "id" | "name" | "fromEmail">;
};
