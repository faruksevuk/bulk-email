import type { Request, Response } from "express";
import { updateMailSettingsSchema } from "./mail-settings.types";
import { getMailSettings, updateMailSettings } from "./mail-settings.service";

export async function getMailSettingsHandler(_req: Request, res: Response) {
  return res.status(200).json(await getMailSettings());
}

export async function updateMailSettingsHandler(req: Request, res: Response) {
  const parsed = updateMailSettingsSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: "Geçersiz mail ayarı",
      details: parsed.error.flatten().fieldErrors,
    });
  }

  return res.status(200).json(await updateMailSettings(parsed.data));
}
