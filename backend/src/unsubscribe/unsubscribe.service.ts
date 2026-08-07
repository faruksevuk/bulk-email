import { prisma } from "../database/prisma";
import {
  createUnsubscribeToken,
  getContactIdFromUnsubscribeToken,
} from "./unsubscribe-token";

export function createUnsubscribeUrl(baseUrl: string, contactId: string) {
  return `${baseUrl.replace(/\/+$/, "")}/${createUnsubscribeToken(contactId)}`;
}

async function getContactForToken(token: string) {
  const contactId = getContactIdFromUnsubscribeToken(token);

  if (!contactId) return null;

  return prisma.contact.findUnique({
    where: { id: contactId },
    select: { id: true, isUnsubscribed: true },
  });
}

export async function isUnsubscribeTokenValid(token: string) {
  return Boolean(await getContactForToken(token));
}

export async function unsubscribeContact(token: string) {
  const contact = await getContactForToken(token);

  if (!contact) return "invalid" as const;

  if (contact.isUnsubscribed) return "already-unsubscribed" as const;

  const updated = await prisma.$transaction(async (transaction) => {
    const result = await transaction.contact.updateMany({
      where: { id: contact.id, isUnsubscribed: false },
      data: { isUnsubscribed: true },
    });

    if (!result.count) return false;

    await transaction.unsubscribeEvent.create({
      data: { contactId: contact.id, source: "email_link" },
    });

    return true;
  });

  return updated ? ("unsubscribed" as const) : ("already-unsubscribed" as const);
}
