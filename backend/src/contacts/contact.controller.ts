import { Request, Response } from "express";
import { createContactSchema } from "./contact.types";
import { createContact, getContacts } from "./contact.service";
import { updateContactSchema } from "./contact.types";
import { updateContact, deleteContact } from "./contact.service";

export async function createContactHandler(req: Request, res: Response) {
    const parsed = createContactSchema.safeParse(req.body);

    if (!parsed.success) {
        return res.status(400).json({
            error: "Geçersiz veri",
            details: parsed.error.flatten().fieldErrors,
        });
    }

    const contact = await createContact(parsed.data);
    return res.status(201).json(contact);
}

export async function getContactHandler(req: Request, res: Response) {
    const contacts = await getContacts();
    return res.status(200).json(contacts);
}

export async function updateContactHandler(req: Request<{ id: string }>, res: Response) {
  const parsed = updateContactSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: "Geçersiz veri",
      details: parsed.error.flatten().fieldErrors,
    });
  }

  const contact = await updateContact(req.params.id, parsed.data);
  return res.status(200).json(contact);
}

export async function deleteContactHandler(req: Request<{ id: string }>, res: Response) {
  await deleteContact(req.params.id);
  return res.status(204).send();
}