import { prisma } from "../database/prisma";
import {
  DEFAULT_UNSUBSCRIBE_TEXT,
  type UpdateMailSettingsInput,
} from "./mail-settings.types";

const MAIL_SETTINGS_ID = 1;
const mailSettingsSelect = {
  closingText: true,
  unsubscribeBaseUrl: true,
  unsubscribeText: true,
} as const;

export type MailSettings = {
  closingText: string;
  unsubscribeBaseUrl: string;
  unsubscribeText: string;
};

function normalizeUnsubscribeBaseUrl(value: string) {
  return value.replace(/\/+$/, "");
}

function toMailSettings(settings: {
  closingText: string | null;
  unsubscribeBaseUrl: string | null;
  unsubscribeText: string | null;
} | null): MailSettings {
  return {
    closingText: settings?.closingText ?? "",
    unsubscribeBaseUrl: settings?.unsubscribeBaseUrl ?? "",
    unsubscribeText: settings?.unsubscribeText ?? DEFAULT_UNSUBSCRIBE_TEXT,
  };
}

export async function getMailSettings() {
  const settings = await prisma.mailSettings.findUnique({
    where: { id: MAIL_SETTINGS_ID },
    select: mailSettingsSelect,
  });

  return toMailSettings(settings);
}

export async function updateMailSettings(data: UpdateMailSettingsInput) {
  const current = await prisma.mailSettings.findUnique({
    where: { id: MAIL_SETTINGS_ID },
    select: mailSettingsSelect,
  });
  const closingText = data.closingText.trim() || null;
  const unsubscribeBaseUrl =
    data.unsubscribeBaseUrl === undefined
      ? current?.unsubscribeBaseUrl ?? null
      : normalizeUnsubscribeBaseUrl(data.unsubscribeBaseUrl);
  const unsubscribeText =
    data.unsubscribeText === undefined
      ? current?.unsubscribeText ?? DEFAULT_UNSUBSCRIBE_TEXT
      : data.unsubscribeText;

  const settings = await prisma.mailSettings.upsert({
    where: { id: MAIL_SETTINGS_ID },
    create: {
      id: MAIL_SETTINGS_ID,
      closingText,
      unsubscribeBaseUrl,
      unsubscribeText,
    },
    update: { closingText, unsubscribeBaseUrl, unsubscribeText },
    select: mailSettingsSelect,
  });

  return toMailSettings(settings);
}
