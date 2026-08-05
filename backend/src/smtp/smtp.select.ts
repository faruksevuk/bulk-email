export const smtpCredentialSafeSelect = {
  id: true,
  name: true,
  host: true,
  port: true,
  username: true,
  fromEmail: true,
  fromName: true,
  signatureMode: true,
  signatureHtml: true,
  signatureImage: {
    select: {
      contentType: true,
      linkUrl: true,
    },
  },
  isActive: true,
} as const;
