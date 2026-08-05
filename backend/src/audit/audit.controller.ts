import type { Request, Response } from "express";
import { getAuditLogs } from "./audit.service";

export async function getAuditLogsHandler(_req: Request, res: Response) {
  const auditLogs = await getAuditLogs();
  return res.status(200).json(auditLogs);
}
