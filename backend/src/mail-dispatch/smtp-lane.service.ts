import { Prisma } from "../generated/prisma/client";

type OwnedLane = { smtpCredentialId: string };

export async function lockOwnedLane(
  transaction: Prisma.TransactionClient,
  smtpCredentialId: string,
  workerId: string,
  at: Date,
  requireActiveLease: boolean
) {
  const rows = requireActiveLease
    ? await transaction.$queryRaw<OwnedLane[]>`
        SELECT smtp_credential_id AS "smtpCredentialId"
        FROM smtp_dispatch_states
        WHERE smtp_credential_id = ${smtpCredentialId}::uuid
          AND lease_owner = ${workerId}
          AND lease_until > ${at}
        FOR UPDATE
      `
    : await transaction.$queryRaw<OwnedLane[]>`
        SELECT smtp_credential_id AS "smtpCredentialId"
        FROM smtp_dispatch_states
        WHERE smtp_credential_id = ${smtpCredentialId}::uuid
          AND lease_owner = ${workerId}
        FOR UPDATE
      `;
  return rows[0] ?? null;
}

export async function releaseLane(
  transaction: Prisma.TransactionClient,
  smtpCredentialId: string,
  workerId: string,
  nextAvailableAt: Date,
  data: Prisma.SmtpDispatchStateUpdateManyMutationInput = {}
) {
  const released = await transaction.smtpDispatchState.updateMany({
    where: { smtpCredentialId, leaseOwner: workerId },
    data: {
      ...data,
      leaseOwner: null,
      leaseUntil: null,
      nextAvailableAt,
    },
  });
  if (released.count !== 1) throw new Error("SMTP lane lease kaybedildi");
}
