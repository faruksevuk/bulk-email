export type TokenTarget = "subject" | "htmlContent";

export type DynamicField = {
  label: string;
  token: string;
  sample: string;
};

export const TOKEN_TRANSFER_TYPE = "application/x-posta-masasi-token";

export const DYNAMIC_FIELDS: DynamicField[] = [
  { label: "Hitap", token: "{{salutation}}", sample: "Sayın" },
  { label: "Ad", token: "{{firstName}}", sample: "Ayşe" },
  { label: "Soyad", token: "{{lastName}}", sample: "Yılmaz" },
  { label: "Ad soyad", token: "{{fullName}}", sample: "Ayşe Yılmaz" },
  { label: "Şirket", token: "{{company}}", sample: "Acme" },
  { label: "Sektör", token: "{{sector}}", sample: "Teknoloji" },
  { label: "E-posta", token: "{{email}}", sample: "ayse@…" },
  { label: "Konum", token: "{{location}}", sample: "İstanbul" },
];
