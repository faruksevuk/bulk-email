import { prisma } from "../database/prisma";
import { transitionDeliveryWithinTransaction } from "./delivery-state.service";
import { lockOwnedLane, releaseLane } from "./smtp-lane.service";

export async function settleProcessingDelivery(options: {
  deliveryId: string;
  smtpCredentialId: string;
  workerId: string;
  outcome: "pending" | "failed" | "skipped" | "cancelled";
  error?: string;
  nextAttemptAt?: Date;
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
      return { applied: false as const, reason: "lease_conflict" as const };
    }

    const transition =
      options.outcome === "pending"
        ? await transitionDeliveryWithinTransaction(transaction, {
            deliveryId: options.deliveryId,
            from: "processing",
            to: "pending",
            leaseOwner: options.workerId,
            nextAttemptAt: options.nextAttemptAt ?? at,
            error: options.error ?? "Delivery ertelendi",
            at,
          })
        : await transitionDeliveryWithinTransaction(transaction, {
            deliveryId: options.deliveryId,
            from: "processing",
            to: options.outcome,
            leaseOwner: options.workerId,
            error: options.error,
            at,
          });
    if (!transition.applied) return transition;

    await releaseLane(
      transaction,
      options.smtpCredentialId,
      options.workerId,
      at
    );
    return transition;
  });
}

export async function settleSendingDelivery(options: {
  deliveryId: string;
  smtpCredentialId: string;
  workerId: string;
  outcome: "sent" | "pending" | "failed" | "uncertain";
  nextAvailableAt: Date;
  nextAttemptAt?: Date;
  error?: string;
  at?: Date;
}) {
  const at = options.at ?? new Date();
  if (options.nextAvailableAt < at) {
    throw new Error("nextAvailableAt geçmişte olamaz");
  }

  return prisma.$transaction(async (transaction) => {
    if (
      !(await lockOwnedLane(
        transaction,
        options.smtpCredentialId,
        options.workerId,
        at,
        false
      ))
    ) {
      return { applied: false as const, reason: "lease_conflict" as const };
    }

    const transition =
      options.outcome === "pending"
        ? await transitionDeliveryWithinTransaction(transaction, {
            deliveryId: options.deliveryId,
            from: "sending",
            to: "pending",
            leaseOwner: options.workerId,
            nextAttemptAt: options.nextAttemptAt ?? at,
            error: options.error ?? "Geçici SMTP hatası",
            at,
          })
        : options.outcome === "sent"
          ? await transitionDeliveryWithinTransaction(transaction, {
              deliveryId: options.deliveryId,
              from: "sending",
              to: "sent",
              leaseOwner: options.workerId,
              at,
            })
          : await transitionDeliveryWithinTransaction(transaction, {
              deliveryId: options.deliveryId,
              from: "sending",
              to: options.outcome,
              leaseOwner: options.workerId,
              error: options.error ?? "SMTP gönderim hatası",
              at,
            });
    if (!transition.applied) return transition;

    const accepted = options.outcome === "sent";
    await releaseLane(
      transaction,
      options.smtpCredentialId,
      options.workerId,
      options.nextAvailableAt,
      {
        consecutiveFailureCount: accepted ? 0 : { increment: 1 },
        ...(options.outcome === "sent" || options.outcome === "uncertain"
          ? { lastSentAt: at }
          : {}),
      }
    );
    return transition;
  });
}
