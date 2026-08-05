import { prisma } from "../database/prisma";
import { CreateContactInput, UpdateContactInput } from "./contact.types";

export async function createContact(data: CreateContactInput) {
    return prisma.contact.create({ data });
}

export async function getContacts() {
    return prisma.contact.findMany({
        orderBy: { firstName: "asc" },
    });
}

export async function updateContact(id: string, data: UpdateContactInput) {
  return prisma.contact.update({
    where: { id },
    data,
  });
}

export async function deleteContact(id: string) {
  return prisma.contact.delete({
    where: { id },
  });
}