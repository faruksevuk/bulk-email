import { createUnsubscribeUrl } from "../unsubscribe/unsubscribe.service";

type UnsubscribeSettings = {
  unsubscribeBaseUrl: string;
  unsubscribeText: string;
};

function appendHtml(content: string, footer: string) {
  return content.trim() ? `${content}\n<br><br>\n${footer}` : footer;
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function htmlToPlainText(value: string) {
  return value
    .replace(/<\s*br\s*\/?\s*>/gi, "\n")
    .replace(/<\/p\s*>/gi, "\n\n")
    .replace(/<\/div\s*>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replaceAll("&nbsp;", " ")
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export type PreparedUnsubscribeFooter = {
  htmlContent: string;
  textContent: string;
  unsubscribeUrl: string;
};

export function prepareUnsubscribeFooter(
  htmlContent: string,
  contactId: string,
  settings: UnsubscribeSettings
): PreparedUnsubscribeFooter {
  const unsubscribeUrl = createUnsubscribeUrl(
    settings.unsubscribeBaseUrl,
    contactId
  );
  const unsubscribeText = settings.unsubscribeText.trim();
  const footer = `<p style="margin:0;color:#65756c;font-size:12px;line-height:1.5"><a href="${escapeHtml(unsubscribeUrl)}" style="color:#245f49">${escapeHtml(unsubscribeText)}</a></p>`;

  return {
    htmlContent: appendHtml(htmlContent, footer),
    textContent: `${htmlToPlainText(htmlContent)}\n\n${unsubscribeText}: ${unsubscribeUrl}`.trim(),
    unsubscribeUrl,
  };
}
