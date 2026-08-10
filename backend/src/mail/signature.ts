import type { MemoryMailAttachment } from "./mail.types";
import type { SmtpSettings } from "./mailer";

type PreparedContent = {
  htmlContent: string;
  inlineAttachments: MemoryMailAttachment[];
};

function appendHtml(content: string, signature: string) {
  return content.trim() ? `${content}\n<br><br>\n${signature}` : signature;
}

function escapeHtmlAttribute(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function getImageExtension(contentType: string) {
  if (contentType === "image/jpeg") return "jpg";
  if (contentType === "image/webp") return "webp";
  return "png";
}

export function prepareSignature(
  content: string,
  settings: SmtpSettings
): PreparedContent {
  if (settings.signatureMode === "html") {
    const signature = settings.signatureHtml?.trim();
    return {
      htmlContent: signature ? appendHtml(content, signature) : content,
      inlineAttachments: [],
    };
  }

  if (settings.signatureMode !== "image" || !settings.signatureImage) {
    return { htmlContent: content, inlineAttachments: [] };
  }

  const { content: image, contentType, linkUrl } = settings.signatureImage;
  const cid = `signature-${settings.id}@posta-masasi`;
  const alt = escapeHtmlAttribute(`${settings.name} e-posta imzası`);
  const imageHtml = `<img src="cid:${cid}" alt="${alt}" style="display:block;max-width:100%;height:auto;border:0;">`;
  const signatureHtml = linkUrl
    ? `<a href="${escapeHtmlAttribute(linkUrl)}" target="_blank">${imageHtml}</a>`
    : imageHtml;

  return {
    htmlContent: appendHtml(content, signatureHtml),
    inlineAttachments: [
      {
        filename: `imza.${getImageExtension(contentType)}`,
        content: Buffer.from(image),
        contentType,
        cid,
      },
    ],
  };
}
