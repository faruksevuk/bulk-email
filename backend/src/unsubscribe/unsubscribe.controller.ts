import type { Request, Response } from "express";
import {
  isUnsubscribeTokenValid,
  unsubscribeContact,
} from "./unsubscribe.service";

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function sendPage(res: Response, title: string, content: string, status = 200) {
  res
    .status(status)
    .set({
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "X-Robots-Tag": "noindex, nofollow",
    })
    .type("html")
    .send(`<!doctype html>
<html lang="tr">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(title)}</title>
    <style>
      body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px; box-sizing: border-box; color: #18312a; background: #eef2eb; font-family: Inter, system-ui, sans-serif; }
      main { width: min(100%, 460px); padding: 32px; background: #f9fbf7; border: 1px solid #d7e0d7; border-radius: 16px; box-shadow: 0 18px 42px rgba(30, 58, 46, .12); }
      h1 { margin: 0 0 12px; font-family: Georgia, serif; font-size: 28px; }
      p { color: #52695d; line-height: 1.55; }
      button { width: 100%; margin-top: 10px; padding: 12px 14px; border: 0; border-radius: 8px; color: #fff; background: #245f49; font: inherit; font-weight: 700; cursor: pointer; }
    </style>
  </head>
  <body><main>${content}</main></body>
</html>`);
}

export async function showUnsubscribePage(
  req: Request<{ token: string }>,
  res: Response
) {
  const token = req.params.token;

  if (!(await isUnsubscribeTokenValid(token))) {
    return sendPage(
      res,
      "Geçersiz bağlantı",
      "<h1>Bu bağlantı geçerli değil.</h1><p>Lütfen e-postanızdaki güncel abonelikten çıkma bağlantısını kullanın.</p>",
      404
    );
  }

  const action = `/unsubscribe/${encodeURIComponent(token)}`;
  return sendPage(
    res,
    "Abonelikten çık",
    `<h1>E-posta gönderimlerini durdur</h1>
     <p>Bu e-posta adresine ticari e-posta gönderimini durdurmak için onay verin.</p>
     <form method="post" action="${action}">
       <input type="hidden" name="List-Unsubscribe" value="One-Click">
       <button type="submit">Abonelikten çık</button>
     </form>`
  );
}

export async function confirmUnsubscribe(
  req: Request<{ token: string }>,
  res: Response
) {
  const result = await unsubscribeContact(req.params.token);

  if (result === "invalid") {
    return sendPage(
      res,
      "Geçersiz bağlantı",
      "<h1>Bu bağlantı geçerli değil.</h1><p>Lütfen e-postanızdaki güncel abonelikten çıkma bağlantısını kullanın.</p>",
      404
    );
  }

  const message =
    result === "already-unsubscribed"
      ? "Bu e-posta adresi zaten gönderim listesinden çıkarılmıştı."
      : "E-posta gönderiminiz durduruldu.";

  return sendPage(
    res,
    "İşlem tamamlandı",
    `<h1>İşlem tamamlandı</h1><p>${message}</p>`
  );
}
