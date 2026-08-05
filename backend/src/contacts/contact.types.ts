import { z } from "zod";

export const createContactSchema = z.object({
    firstName: z.string().min(1, "Ad zorunlu"),
    lastName: z.string().optional(),
    email: z.string().trim().toLowerCase().email("Geçerli bir email adresi girin"),
    salutation: z.string().optional(),
    sector: z.string().optional(),
    company: z.string().optional(),
    location: z.string().optional(),
    description: z.string().optional(),
});

//create
export type CreateContactInput = z.infer<typeof createContactSchema>;

//update
export const updateContactSchema = createContactSchema
  .partial()
  .extend({
    isUnsubscribed: z.boolean().optional(),
  });
export type UpdateContactInput = z.infer<typeof updateContactSchema>;
