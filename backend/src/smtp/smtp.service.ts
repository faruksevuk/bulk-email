import { prisma } from "../database/prisma";
import { ApiError } from "../common/ApiError";
import { decrypt, encrypt } from "./encryption";
import { verifySmtpConnection } from "./smtp.verifier";
import { smtpCredentialSafeSelect } from "./smtp.select";
import { buildNewSignatureData } from "./smtp-signature.service";
import type {
  SignatureImageUpload,
  SmtpSignatureInput,
} from "./smtp-signature.types";
import type {
  CreateSmtpCredentialInput,
  EditSmtpCredentialInput,
  UpdateSmtpCredentialStatusInput,
} from "./smtp.types";

export async function createSmtpCredential(
  data: CreateSmtpCredentialInput,
  signature: SmtpSignatureInput,
  signatureImage?: SignatureImageUpload
) {
  const { password, email, ...credentialData } = data;
  const signatureData = buildNewSignatureData(signature, signatureImage);

  await verifyOrThrow({
    host: data.host,
    port: data.port,
    email,
    password,
  });

  return prisma.$transaction((transaction) =>
    transaction.smtpCredential.create({
      data: {
        ...credentialData,
        username: email,
        fromEmail: email,
        passwordEncrypted: encrypt(password),
        ...signatureData,
        dispatchState: { create: {} },
      },
      select: smtpCredentialSafeSelect,
    })
  );
}

export async function getSmtpCredentials() {
  return prisma.smtpCredential.findMany({
    orderBy: {
      name: "asc",
    },
    select: smtpCredentialSafeSelect,
  });
}

function getReason(error: unknown): string {
  return error instanceof Error ? error.message : "Bilinmeyen SMTP hatası";
}

async function verifyOrThrow(settings: {
  host: string;
  port: number;
  email: string;
  password: string;
}) {
  try {
    await verifySmtpConnection(settings);
  } catch (error) {
    throw new ApiError(
      422,
      `SMTP bağlantısı doğrulanamadı: ${getReason(error)}`
    );
  }
}

async function getExistingCredential(id: string) {
  const credential = await prisma.smtpCredential.findUnique({ where: { id } });

  if (!credential) {
    throw new ApiError(404, "SMTP hesabı bulunamadı");
  }

  return credential;
}

export async function editSmtpCredential(
  id: string,
  data: EditSmtpCredentialInput
) {
  const existing = await getExistingCredential(id);
  const password = data.password ?? decrypt(existing.passwordEncrypted);

  await verifyOrThrow({
    host: data.host,
    port: data.port,
    email: data.email,
    password,
  });

  return prisma.smtpCredential.update({
    where: { id },
    data: {
      name: data.name,
      host: data.host,
      port: data.port,
      username: data.email,
      fromEmail: data.email,
      ...(data.fromName !== undefined ? { fromName: data.fromName } : {}),
      ...(data.password ? { passwordEncrypted: encrypt(data.password) } : {}),
    },
    select: smtpCredentialSafeSelect,
  });
}

export async function updateSmtpCredentialStatus(
  id: string,
  data: UpdateSmtpCredentialStatusInput
) {
  if (data.isActive) {
    const existing = await getExistingCredential(id);
    await verifyOrThrow({
      host: existing.host,
      port: existing.port,
      email: existing.username,
      password: decrypt(existing.passwordEncrypted),
    });
  }

  return prisma.smtpCredential.update({
    where: { id },
    data: { isActive: data.isActive },
    select: smtpCredentialSafeSelect,
  });
}
