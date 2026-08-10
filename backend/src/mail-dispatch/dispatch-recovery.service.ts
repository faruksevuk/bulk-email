import { env } from "../common/env";
import { prisma } from "../database/prisma";
import { transitionDeliveryWithinTransaction } from "./delivery-state.service";
import { getNextAvailableAt } from "./dispatch-timing";

type ExpiredLane = {
  smtpCredentialId: string;
};

type ExpiredDelivery = {
  id: string;
  mailGroupId: string;
  status: "processing" | "sending";
  leaseOwner: string;
  attemptCount: number;
};

export async function recoverNextExpiredLease(at = new Date()) {
  return prisma.$transaction(
    async (transaction) => {
      const [lane] = await transaction.$queryRaw<ExpiredLane[]>`
        SELECT smtp_credential_id AS "smtpCredentialId"
        FROM smtp_dispatch_states
        WHERE lease_owner IS NOT NULL
          AND lease_until <= ${at}
        ORDER BY lease_until, smtp_credential_id
        FOR UPDATE SKIP LOCKED
        LIMIT 1
      `;
      if (!lane) return { status: "idle" as const };

      const [delivery] = await transaction.$queryRaw<ExpiredDelivery[]>`
        SELECT
          id,
          mail_group_id AS "mailGroupId",
          status,
          lease_owner AS "leaseOwner",
          attempt_count AS "attemptCount"
        FROM mail_deliveries
        WHERE smtp_credential_id = ${lane.smtpCredentialId}::uuid
          AND status IN ('processing', 'sending')
          AND lease_until <= ${at}
        ORDER BY
          CASE status WHEN 'sending' THEN 0 ELSE 1 END,
          lease_until,
          id
        FOR UPDATE SKIP LOCKED
        LIMIT 1
      `;

      if (!delivery) {
        const activeCount = await transaction.mailDelivery.count({
          where: {
            smtpCredentialId: lane.smtpCredentialId,
            status: { in: ["processing", "sending"] },
          },
        });
        if (activeCount) return { status: "conflict" as const };

        await transaction.smtpDispatchState.update({
          where: { smtpCredentialId: lane.smtpCredentialId },
          data: { leaseOwner: null, leaseUntil: null },
        });
        return { status: "orphan_lane_released" as const };
      }

      const transition =
        delivery.status === "sending"
          ? await transitionDeliveryWithinTransaction(transaction, {
              deliveryId: delivery.id,
              from: "sending",
              to: "uncertain",
              leaseOwner: delivery.leaseOwner,
              error: "Worker sending sırasında lease kaybetti",
              at,
            })
          : delivery.attemptCount >= env.mailDispatchMaxAttempts
            ? await transitionDeliveryWithinTransaction(transaction, {
                deliveryId: delivery.id,
                from: "processing",
                to: "failed",
                leaseOwner: delivery.leaseOwner,
                error: "Worker recovery maksimum deneme sınırına ulaştı",
                at,
              })
            : await transitionDeliveryWithinTransaction(transaction, {
                deliveryId: delivery.id,
                from: "processing",
                to: "pending",
                leaseOwner: delivery.leaseOwner,
                nextAttemptAt: at,
                error: "Worker processing sırasında lease kaybetti",
                at,
              });
      if (!transition.applied) return { status: "conflict" as const };

      const remainingActive = await transaction.mailDelivery.count({
        where: {
          smtpCredentialId: lane.smtpCredentialId,
          status: { in: ["processing", "sending"] },
        },
      });
      if (!remainingActive) {
        await transaction.smtpDispatchState.update({
          where: { smtpCredentialId: lane.smtpCredentialId },
          data: {
            leaseOwner: null,
            leaseUntil: null,
            nextAvailableAt:
              delivery.status === "sending"
                ? getNextAvailableAt(at, {
                    minDelayMs: env.mailDispatchMinDelayMs,
                    maxDelayMs: env.mailDispatchMaxDelayMs,
                    retryBaseMs: env.mailDispatchRetryBaseMs,
                    retryMaxMs: env.mailDispatchRetryMaxMs,
                  })
                : at,
            ...(delivery.status === "sending"
              ? {
                  consecutiveFailureCount: { increment: 1 },
                  lastSentAt: at,
                }
              : {}),
          },
        });
      }

      return {
        status:
          delivery.status === "sending"
            ? ("marked_uncertain" as const)
            : transition.status === "failed"
              ? ("marked_failed" as const)
              : ("requeued" as const),
        deliveryId: delivery.id,
        mailGroupId: delivery.mailGroupId,
      };
    },
    { maxWait: 5_000, timeout: 10_000 }
  );
}
