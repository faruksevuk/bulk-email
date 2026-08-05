import { prisma } from "../database/prisma";
import type { UpdateMailSettingsInput } from "./mail-settings.types";

const MAIL_SETTINGS_ID = 1;
const mailSettingsSelect = { closingText: true } as const;

export async function getMailSettings() {
  const settings = await prisma.mailSettings.findUnique({
    where: { id: MAIL_SETTINGS_ID },
    select: mailSettingsSelect,
  });

  return { closingText: settings?.closingText ?? "" };
}

export async function updateMailSettings(data: UpdateMailSettingsInput) {
  const closingText = data.closingText.trim() || null;

  const settings = await prisma.mailSettings.upsert({
    where: { id: MAIL_SETTINGS_ID },
    create: { id: MAIL_SETTINGS_ID, closingText },
    update: { closingText },
    select: mailSettingsSelect,
  });

  return { closingText: settings.closingText ?? "" };
}
