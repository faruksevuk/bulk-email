import { env } from "../common/env";
import { prisma } from "../database/prisma";
import {
  transitionDeliveryWithinTransaction,
} from "./delivery-state.service";
import {
  evaluateQuota,
  type DispatchPolicy,
} from "./dispatch-quota";

const INVALID_QUOTA_PAUSE_MS = 5 * 60_000;

const defaultPolicy: DispatchPolicy = {
  hourlyRecipientLimit: env.mailDispatchHourlyLimit,
  dailyRecipientLimit: env.mailDispatchDailyLimit,
  deliveryLeaseMs: env.mailDispatchLeaseMs,
  maxAttempts: env.mailDispatchMaxAttempts,
};

type LaneRow = { smtpCredentialId: string };
type DeliveryRow = {
  id: string;
  mailGroupId: string;
  mailBatchId: string;
  smtpCredentialId: string;
  recipientUnits: number;
  attemptCount: number;
};

export type DeliveryClaimResult =
  | { status: "claimed"; delivery: DeliveryRow; leaseUntil: Date }
  | { status: "idle" }
  | { status: "quota_limited"; smtpCredentialId: string; retryAt: Date }
  | { status: "quota_exceeded"; smtpCredentialId: string };

function validateOptions(workerId: string, policy: DispatchPolicy) {
  if (!workerId.trim() || workerId.length > 255) {
    throw new Error("workerId 1-255 karakter arasında olmalıdır");
  }
  for (const [key, value] of Object.entries(policy)) {
    if (!Number.isSafeInteger(value) || value < 1) {
      throw new Error(`${key} pozitif bir tam sayı olmalıdır`);
    }
  }
}

export async function claimNextDelivery(options: {
  workerId: string;
  at?: Date;
  policy?: DispatchPolicy;
}): Promise<DeliveryClaimResult> {
  const workerId = options.workerId.trim();
  const at = options.at ?? new Date();
  const policy = options.policy ?? defaultPolicy;
  validateOptions(workerId, policy);
  const leaseUntil = new Date(at.getTime() + policy.deliveryLeaseMs);
  const dailyCutoff = new Date(at.getTime() - 24 * 60 * 60_000);

  return prisma.$transaction(
    async (transaction) => {
      const [lane] = await transaction.$queryRaw<LaneRow[]>`
        SELECT state.smtp_credential_id AS "smtpCredentialId"
        FROM smtp_dispatch_states AS state
        JOIN smtp_credentials AS smtp
          ON smtp.id = state.smtp_credential_id
        WHERE smtp."isActive" = TRUE
          AND state.next_available_at <= ${at}
          AND (state.paused_until IS NULL OR state.paused_until <= ${at})
          AND (state.lease_until IS NULL OR state.lease_until <= ${at})
          AND NOT EXISTS (
            SELECT 1
            FROM mail_deliveries AS active_delivery
            WHERE active_delivery.smtp_credential_id = state.smtp_credential_id
              AND active_delivery.status IN ('processing', 'sending')
          )
          AND EXISTS (
            SELECT 1
            FROM mail_deliveries AS delivery
            JOIN mail_batches AS batch ON batch.id = delivery.mail_batch_id
            JOIN mail_groups AS mail_group ON mail_group.id = delivery.mail_group_id
            WHERE delivery.smtp_credential_id = state.smtp_credential_id
              AND delivery.status = 'pending'
              AND delivery.next_attempt_at <= ${at}
              AND delivery.attempt_count < ${policy.maxAttempts}
              AND batch.status IN ('available', 'processing')
              AND batch.available_at <= ${at}
              AND mail_group.status IN ('queued', 'running')
          )
        ORDER BY state.next_available_at, state.updated_at, state.smtp_credential_id
        FOR UPDATE OF state SKIP LOCKED
        LIMIT 1
      `;
      if (!lane) return { status: "idle" };

      const [delivery] = await transaction.$queryRaw<DeliveryRow[]>`
        SELECT
          delivery.id,
          delivery.mail_group_id AS "mailGroupId",
          delivery.mail_batch_id AS "mailBatchId",
          delivery.smtp_credential_id AS "smtpCredentialId",
          delivery.recipient_units AS "recipientUnits",
          delivery.attempt_count AS "attemptCount"
        FROM mail_deliveries AS delivery
        JOIN mail_batches AS batch ON batch.id = delivery.mail_batch_id
        JOIN mail_groups AS mail_group ON mail_group.id = delivery.mail_group_id
        WHERE delivery.smtp_credential_id = ${lane.smtpCredentialId}::uuid
          AND delivery.status = 'pending'
          AND delivery.next_attempt_at <= ${at}
          AND delivery.attempt_count < ${policy.maxAttempts}
          AND batch.status IN ('available', 'processing')
          AND batch.available_at <= ${at}
          AND mail_group.status IN ('queued', 'running')
        ORDER BY mail_group.created_at, batch.sequence, delivery.created_at, delivery.id
        FOR UPDATE OF delivery SKIP LOCKED
        LIMIT 1
      `;
      if (!delivery) return { status: "idle" };

      const quotaEvents = await transaction.mailDelivery.findMany({
        where: {
          smtpCredentialId: lane.smtpCredentialId,
          quotaCountedAt: { gt: dailyCutoff },
        },
        orderBy: { quotaCountedAt: "asc" },
        select: { recipientUnits: true, quotaCountedAt: true },
      });
      const quota = evaluateQuota(
        quotaEvents.map((event) => {
          if (!event.quotaCountedAt) {
            throw new Error("Quota timestamp invariant'ı bozulmuş");
          }
          return { ...event, quotaCountedAt: event.quotaCountedAt };
        }),
        delivery.recipientUnits,
        policy,
        at
      );

      if (!quota.allowed) {
        if (!quota.retryAt) {
          await transaction.smtpDispatchState.update({
            where: { smtpCredentialId: lane.smtpCredentialId },
            data: {
              leaseOwner: null,
              leaseUntil: null,
              pausedUntil: new Date(at.getTime() + INVALID_QUOTA_PAUSE_MS),
              pauseReason: "Delivery recipientUnits quota limitini aşıyor",
            },
          });
          return {
            status: "quota_exceeded",
            smtpCredentialId: lane.smtpCredentialId,
          };
        }

        await transaction.smtpDispatchState.update({
          where: { smtpCredentialId: lane.smtpCredentialId },
          data: {
            leaseOwner: null,
            leaseUntil: null,
            nextAvailableAt: quota.retryAt,
          },
        });
        return {
          status: "quota_limited",
          smtpCredentialId: lane.smtpCredentialId,
          retryAt: quota.retryAt,
        };
      }

      const transition = await transitionDeliveryWithinTransaction(transaction, {
        deliveryId: delivery.id,
        from: "pending",
        to: "processing",
        leaseOwner: workerId,
        leaseUntil,
        at,
      });
      if (!transition.applied) return { status: "idle" };

      await transaction.smtpDispatchState.update({
        where: { smtpCredentialId: lane.smtpCredentialId },
        data: {
          leaseOwner: workerId,
          leaseUntil,
          pausedUntil: null,
          pauseReason: null,
        },
      });

      return {
        status: "claimed",
        delivery: { ...delivery, attemptCount: delivery.attemptCount + 1 },
        leaseUntil,
      };
    },
    { maxWait: 5_000, timeout: 10_000 }
  );
}
