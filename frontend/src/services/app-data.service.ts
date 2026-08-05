import { api } from "./api-client";
import type {
  AuditLog,
  Contact,
  MailSettings,
  SmtpCredential,
} from "../types/domain";

export async function getAppData() {
  const [contacts, smtpCredentials, auditLogs, mailSettings] =
    await Promise.all([
      api<Contact[]>("/contacts"),
      api<SmtpCredential[]>("/smtp-credentials"),
      api<AuditLog[]>("/audit-logs"),
      api<MailSettings>("/mail-settings"),
    ]);

  return { contacts, smtpCredentials, auditLogs, mailSettings };
}
