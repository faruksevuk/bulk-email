export type TemplateContact = {
  firstName: string;
  lastName: string | null;
  salutation: string | null;
  email: string;
  sector: string | null;
  company: string | null;
  location: string | null;
  description: string | null;
};

const tokenValues = (contact: TemplateContact) => ({
  firstName: contact.firstName,
  lastName: contact.lastName ?? "",
  fullName: [contact.firstName, contact.lastName].filter(Boolean).join(" "),
  salutation: contact.salutation ?? "",
  email: contact.email,
  sector: contact.sector ?? "",
  company: contact.company ?? "",
  location: contact.location ?? "",
  description: contact.description ?? "",
});

function renderTemplate(
  template: string,
  contact: TemplateContact,
  transformValue: (value: string) => string
) {
  const values = tokenValues(contact);

  return template.replace(/{{\s*([a-zA-Z][a-zA-Z0-9]*)\s*}}/g, (token, key) => {
    if (!(key in values)) {
      return token;
    }

    return transformValue(values[key as keyof typeof values]);
  });
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderSubjectTemplate(template: string, contact: TemplateContact) {
  return renderTemplate(template, contact, (value) => value);
}

export function renderHtmlTemplate(template: string, contact: TemplateContact) {
  return renderTemplate(template, contact, escapeHtml);
}
