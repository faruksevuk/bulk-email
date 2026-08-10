import { prisma } from "../database/prisma";
import type { Prisma } from "../generated/prisma/client";
import type { RecipientSelection } from "./mail.types";
import type { TemplateContact } from "./template";

export type SelectedRecipient = TemplateContact & { id: string };

export async function getSelectedRecipients(
  selection: RecipientSelection
): Promise<SelectedRecipient[]> {
  const conditions: Prisma.ContactWhereInput[] = [{ isUnsubscribed: false }];

  if (selection.mode === "sectors") {
    conditions.push({ sector: { in: selection.sectors } });
  }

  if (selection.mode === "contacts") {
    conditions.push({ id: { in: selection.contactIds } });
  }

  if (selection.excludeSectors?.length) {
    conditions.push({
      OR: [{ sector: null }, { sector: { notIn: selection.excludeSectors } }],
    });
  }

  if (selection.excludeContactIds?.length) {
    conditions.push({ id: { notIn: selection.excludeContactIds } });
  }

  return prisma.contact.findMany({
    where: { AND: conditions },
    orderBy: [{ email: "asc" }, { id: "asc" }],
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
