import { Request, Response, NextFunction } from "express";
import { Prisma } from "../generated/prisma/client";
import { ApiError } from "./ApiError";

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  next: NextFunction
) {
  // Bilerek fırlattığımız hatalar
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      error: err.message,
      details: err.details,
    });
  }

  // Prisma'nın bilinen hataları (unique constraint, not found vb.)
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
        const cause = (err.meta?.driverAdapterError as any)?.cause;
        const fields: string[] | undefined = cause?.constraint?.fields;
        return res.status(409).json({
            error: `Bu değer zaten kayıtlı: ${fields?.join(", ") ?? "bilinmeyen alan"}`,
    });
    }
    if (err.code === "P2025") {
      return res.status(404).json({
        error: "Kayıt bulunamadı",
      });
    }
  }

  // Beklenmeyen her şey
  console.error(err);
  return res.status(500).json({
    error: "Sunucu hatası oluştu",
  });
}