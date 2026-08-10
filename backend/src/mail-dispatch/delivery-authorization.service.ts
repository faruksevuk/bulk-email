import type { MailGroupStatus } from "../generated/prisma/enums";
import { prisma } from "../database/prisma";
import { transitionDeliveryWithinTransaction } from "./delivery-state.service";
import { lockOwnedLane, releaseLane } from "./smtp-lane.service";

type DeliveryAuthorizationRow = {
  contactId: string | null;
  isUnsubscribed: boolean | null;
  groupStatus: MailGroupStatus;
  smtpIsActive: boolean;
};

function getBlockingOutcome(delivery: DeliveryAuthorizationRow) {
  if (!delivery.smtpIsActive || delivery.groupStatus === "paused") {
    return {
      status: "pending" as const,
      reason: delivery.smtpIsActive
        ? "Mail grubu duraklatıldı"
        : "SMTP hesabı pasif",
    };
  }
  if (delivery.groupStatus === "cancelling") {
    return { status: "cancelled" as const, reason: "Mail grubu iptal ediliyor" };
  }
  if (!delivery.contactId || delivery.isUnsubscribed) {
    return {
      status: "skipped" as const,
      reason: delivery.contactId
        ? "Contact abonelikten çıkmış"
        : "Contact artık mevcut değil",
    };
  }
  if (!(["queued", "running"] as MailGroupStatus[]).includes(delivery.groupStatus)) {
    return {
      status: "cancelled" as const,
      reason: "Mail grubu gönderime açık değil",
    };
  }
  return null;
}

export async function authorizeDeliverySend(options: {
  deliveryId: string;
  smtpCredentialId: string;
  workerId: string;
  at?: Date;
}) {
  const at = options.at ?? new Date();
  return prisma.$transaction(async (transaction) => {
    if (
      !(await lockOwnedLane(
        transaction,
        options.smtpCredentialId,
        options.workerId,
        at,
        true
      ))
    ) {
      return { status: "conflict" as const };
    }

    const [delivery] = await transaction.$queryRaw<DeliveryAuthorizationRow[]>`
      SELECT
        delivery.contact_id AS "contactId",
        contact."isUnsubscribed" AS "isUnsubscribed",
        mail_group.status AS "groupStatus",
        smtp."isActive" AS "smtpIsActive"
      FROM mail_deliveries AS delivery
      JOIN mail_groups AS mail_group ON mail_group.id = delivery.mail_group_id
      JOIN smtp_credentials AS smtp ON smtp.id = delivery.smtp_credential_id
      LEFT JOIN contacts AS contact ON contact.id = delivery.contact_id
      WHERE delivery.id = ${options.deliveryId}::uuid
        AND delivery.smtp_credential_id = ${options.smtpCredentialId}::uuid
        AND delivery.status = 'processing'
        AND delivery.lease_owner = ${options.workerId}
        AND delivery.lease_until > ${at}
      LIMIT 1
    `;
    if (!delivery) return { status: "conflict" as const };

    const blocked = getBlockingOutcome(delivery);
    if (blocked) {
      const transition =
        blocked.status === "pending"
          ? await transitionDeliveryWithinTransaction(transaction, {
              deliveryId: options.deliveryId,
              from: "processing",
              to: "pending",
              leaseOwner: options.workerId,
              nextAttemptAt: at,
              error: blocked.reason,
              at,
            })
          : await transitionDeliveryWithinTransaction(transaction, {
              deliveryId: options.deliveryId,
              from: "processing",
              to: blocked.status,
              leaseOwner: options.workerId,
              error: blocked.reason,
              at,
            });
      if (!transition.applied) return { status: "conflict" as const };
      await releaseLane(
        transaction,
        options.smtpCredentialId,
        options.workerId,
        at
      );
      return blocked;
    }

    const transition = await transitionDeliveryWithinTransaction(transaction, {
      deliveryId: options.deliveryId,
      from: "processing",
      to: "sending",
      leaseOwner: options.workerId,
      at,
    });
    return transition.applied
      ? { status: "ready" as const }
      : { status: "conflict" as const };
  });
}
