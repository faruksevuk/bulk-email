import { ApiError } from "../common/ApiError";
import { prisma } from "../database/prisma";
import { smtpCredentialSafeSelect } from "./smtp.select";
import type {
  SignatureImageUpload,
  SmtpSignatureInput,
} from "./smtp-signature.types";

export function buildNewSignatureData(
  input: SmtpSignatureInput,
  image?: SignatureImageUpload
) {
  if (input.mode === "none") {
    return {
      signatureMode: "none" as const,
      signatureHtml: null,
    };
  }

  if (input.mode === "html") {
    return {
      signatureMode: "html" as const,
      signatureHtml: input.html,
    };
  }

  if (!image) {
    throw new ApiError(400, "Görsel imza için bir dosya seçin");
  }

  return {
    signatureMode: "image" as const,
    signatureHtml: null,
    signatureImage: {
      create: {
        content: image.content,
        contentType: image.contentType,
        linkUrl: input.linkUrl ?? null,
      },
    },
  };
}

async function ensureCredentialExists(id: string) {
  const credential = await prisma.smtpCredential.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!credential) throw new ApiError(404, "SMTP hesabı bulunamadı");
}

export async function updateSmtpSignature(
  id: string,
  input: SmtpSignatureInput,
  image?: SignatureImageUpload
) {
  await ensureCredentialExists(id);

  await prisma.$transaction(async (transaction) => {
    if (input.mode === "none") {
      await transaction.smtpCredential.update({
        where: { id },
        data: { signatureMode: "none", signatureHtml: null },
      });
      await transaction.smtpSignatureImage.deleteMany({
        where: { smtpCredentialId: id },
      });
      return;
    }

    if (input.mode === "html") {
      await transaction.smtpCredential.update({
        where: { id },
        data: { signatureMode: "html", signatureHtml: input.html },
      });
      await transaction.smtpSignatureImage.deleteMany({
        where: { smtpCredentialId: id },
      });
      return;
    }

    const existingImage = await transaction.smtpSignatureImage.findUnique({
      where: { smtpCredentialId: id },
      select: { smtpCredentialId: true },
    });

    if (!image && !existingImage) {
      throw new ApiError(400, "Görsel imza için bir dosya seçin");
    }

    if (image) {
      await transaction.smtpSignatureImage.upsert({
        where: { smtpCredentialId: id },
        create: {
          smtpCredentialId: id,
          content: image.content,
          contentType: image.contentType,
          linkUrl: input.linkUrl ?? null,
        },
        update: {
          content: image.content,
          contentType: image.contentType,
          linkUrl: input.linkUrl ?? null,
        },
      });
    } else {
      await transaction.smtpSignatureImage.update({
        where: { smtpCredentialId: id },
        data: { linkUrl: input.linkUrl ?? null },
      });
    }

    await transaction.smtpCredential.update({
      where: { id },
      data: { signatureMode: "image", signatureHtml: null },
    });
  });

  return prisma.smtpCredential.findUniqueOrThrow({
    where: { id },
    select: smtpCredentialSafeSelect,
  });
}

export async function getSmtpSignatureImage(id: string) {
  const image = await prisma.smtpSignatureImage.findUnique({
    where: { smtpCredentialId: id },
    select: { content: true, contentType: true },
  });

  if (!image) throw new ApiError(404, "İmza görseli bulunamadı");
  return image;
}
