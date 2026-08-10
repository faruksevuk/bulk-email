import type { Request, Response } from "express";
import { ApiError } from "../common/ApiError";
import { createMailGroup, getMailGroups, updateMailGroup } from "./mail-group.service";
import {
  createMailGroupSchema,
  idempotencyKeySchema,
  mailGroupActionSchema,
} from "./mail-group.types";
import {
  cleanupUploadedFiles,
  getUploadedFiles,
} from "./mail-group.upload";
import { inspectUploadedFiles } from "./mail-group.storage";

function getRequestInput(req: Request) {
  if (req.is("application/json")) return req.body;
  if (!req.is("multipart/form-data")) {
    throw new ApiError(415, "JSON veya multipart/form-data isteği gönderin");
  }
  if (typeof req.body.payload !== "string") {
    throw new ApiError(400, "Multipart isteğinde payload alanı zorunludur");
  }

  try {
    return JSON.parse(req.body.payload) as unknown;
  } catch {
    throw new ApiError(400, "Payload geçerli JSON olmalıdır");
  }
}

export async function getMailGroupsHandler(_req: Request, res: Response) {
  return res.status(200).json(await getMailGroups());
}

export async function updateMailGroupHandler(req: Request, res: Response) {
  const action = mailGroupActionSchema.safeParse(req.body?.action);
  if (!action.success) throw new ApiError(400, "Geçersiz mail grubu işlemi");
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  if (!id) throw new ApiError(400, "Geçersiz mail grubu kimliği");
  return res.status(200).json(await updateMailGroup(id, action.data));
}

export async function createMailGroupHandler(req: Request, res: Response) {
  const files = getUploadedFiles(req);
  try {
    const input = createMailGroupSchema.safeParse(getRequestInput(req));
    if (!input.success) {
      throw new ApiError(
        400,
        "Geçersiz mail grubu verisi",
        input.error.flatten()
      );
    }

    const idempotencyKey = idempotencyKeySchema.safeParse(
      req.get("Idempotency-Key")
    );
    if (!idempotencyKey.success) {
      throw new ApiError(400, "Geçersiz Idempotency-Key");
    }

    const attachments = await inspectUploadedFiles(files);
    const group = await createMailGroup(
      input.data,
      idempotencyKey.data,
      attachments
    );
    return res.status(202).json(group);
  } finally {
    await cleanupUploadedFiles(files);
  }
}
