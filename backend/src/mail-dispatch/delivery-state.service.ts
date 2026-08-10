import { Prisma } from "../generated/prisma/client";
import type { MailDeliveryStatus } from "../generated/prisma/enums";
import { prisma } from "../database/prisma";
import { completeBatchAndScheduleNext } from "./batch-progression.service";

type TransitionBase = {
  deliveryId: string;
  at?: Date;
};

export type DeliveryTransition =
  | (TransitionBase & {
      from: "pending";
      to: "processing";
      leaseOwner: string;
      leaseUntil: Date;
    })
  | (TransitionBase & {
      from: "processing";
      to: "sending";
      leaseOwner: string;
    })
  | (TransitionBase & {
      from: "processing" | "sending";
      to: "pending";
      leaseOwner: string;
      nextAttemptAt: Date;
      error: string;
    })
  | (TransitionBase & {
      from: "processing";
      to: "failed" | "skipped" | "cancelled";
      leaseOwner: string;
      error?: string;
    })
  | (TransitionBase & {
      from: "sending";
      to: "sent";
      leaseOwner: string;
    })
  | (TransitionBase & {
      from: "sending";
      to: "failed" | "uncertain";
      leaseOwner: string;
      error: string;
    });

type CounterField =
  | "pendingCount"
  | "processingCount"
  | "sendingCount"
  | "sentCount"
  | "failedCount"
  | "uncertainCount"
  | "skippedCount"
  | "cancelledCount";

const counterByStatus: Record<MailDeliveryStatus, CounterField> = {
  pending: "pendingCount",
  processing: "processingCount",
  sending: "sendingCount",
  sent: "sentCount",
  failed: "failedCount",
  uncertain: "uncertainCount",
  skipped: "skippedCount",
  cancelled: "cancelledCount",
};

function requiredText(value: string, field: string) {
  if (!value.trim()) throw new Error(`${field} boş olamaz`);
}

export function validateDeliveryTransition(input: DeliveryTransition, at: Date) {
  requiredText(input.deliveryId, "deliveryId");
  requiredText(input.leaseOwner, "leaseOwner");

  if (input.to === "processing" && input.leaseUntil <= at) {
    throw new Error("leaseUntil gelecekte olmalıdır");
  }
  if (input.to === "pending" && input.nextAttemptAt < at) {
    throw new Error("nextAttemptAt geçmişte olamaz");
  }
}

export function getCounterMove(from: MailDeliveryStatus, to: MailDeliveryStatus) {
  return { from: counterByStatus[from], to: counterByStatus[to] } as const;
}

function cleanError(value: string | undefined) {
  const error = value?.trim();
  return error ? error.slice(0, 4_000) : null;
}

function deliveryUpdate(input: DeliveryTransition, at: Date) {
  const data: Prisma.MailDeliveryUpdateManyMutationInput = {
    status: input.to,
  };

  if (input.to === "processing") {
    return {
      ...data,
      attemptCount: { increment: 1 },
      lastAttemptAt: at,
      lastError: null,
      leaseOwner: input.leaseOwner.trim(),
      leaseUntil: input.leaseUntil,
    } satisfies Prisma.MailDeliveryUpdateManyMutationInput;
  }

  if (input.to === "sending") {
    return { ...data, quotaCountedAt: at };
  }

  data.leaseOwner = null;
  data.leaseUntil = null;

  if (input.to === "pending") {
    data.nextAttemptAt = input.nextAttemptAt;
    data.lastError = cleanError(input.error);
    if (input.from === "sending") data.quotaCountedAt = null;
  } else if (input.to === "sent") {
    data.sentAt = at;
    data.lastError = null;
  } else {
    data.lastError = cleanError(input.error);
    if (input.to === "failed") data.quotaCountedAt = null;
  }

  return data;
}

function counterUpdate(from: CounterField, to: CounterField) {
  return {
    [from]: { decrement: 1 },
    [to]: { increment: 1 },
  };
}

function counterGuard(id: string, field: CounterField) {
  return { id, [field]: { gt: 0 } };
}

async function updateAggregateCounters(
  transaction: Prisma.TransactionClient,
  ids: { batchId: string; groupId: string },
  from: CounterField,
  to: CounterField
) {
  const data = counterUpdate(from, to);
  const batch = await transaction.mailBatch.updateMany({
    where: counterGuard(ids.batchId, from),
    data,
  });
  const group = await transaction.mailGroup.updateMany({
    where: counterGuard(ids.groupId, from),
    data: { ...data, revision: { increment: 1 } },
  });

  if (batch.count !== 1 || group.count !== 1) {
    throw new Error("Mail sayaç invariant'ı bozulmuş");
  }
}

async function updateAggregateStatuses(
  transaction: Prisma.TransactionClient,
  ids: { batchId: string; groupId: string },
  transition: DeliveryTransition,
  at: Date
) {
  if (transition.from === "pending" && transition.to === "processing") {
    await transaction.mailBatch.updateMany({
      where: { id: ids.batchId, status: "available" },
      data: { status: "processing" },
    });
    await transaction.mailGroup.updateMany({
      where: { id: ids.groupId, status: "queued" },
      data: { status: "running", startedAt: at },
    });
  }

  await completeBatchAndScheduleNext(transaction, ids.batchId, at);
  await transaction.mailGroup.updateMany({
    where: {
      id: ids.groupId,
      status: { in: ["queued", "running", "paused"] },
      pendingCount: 0,
      processingCount: 0,
      sendingCount: 0,
    },
    data: { status: "completed", completedAt: at },
  });
  await transaction.mailGroup.updateMany({
    where: {
      id: ids.groupId,
      status: "cancelling",
      pendingCount: 0,
      processingCount: 0,
      sendingCount: 0,
    },
    data: { status: "cancelled", completedAt: at },
  });
}

export async function transitionDeliveryWithinTransaction(
  transaction: Prisma.TransactionClient,
  input: DeliveryTransition
) {
  const at = input.at ?? new Date();
  validateDeliveryTransition(input, at);

  const delivery = await transaction.mailDelivery.findUnique({
    where: { id: input.deliveryId },
    select: { mailBatchId: true, mailGroupId: true },
  });
  if (!delivery) return { applied: false as const, reason: "not_found" as const };

  const updated = await transaction.mailDelivery.updateMany({
    where: {
      id: input.deliveryId,
      status: input.from,
      ...(input.from === "pending"
        ? { nextAttemptAt: { lte: at } }
        : { leaseOwner: input.leaseOwner.trim() }),
    },
    data: deliveryUpdate(input, at),
  });
  if (updated.count !== 1) {
    return { applied: false as const, reason: "conflict" as const };
  }

  const move = getCounterMove(input.from, input.to);
  const ids = {
    batchId: delivery.mailBatchId,
    groupId: delivery.mailGroupId,
  };
  await updateAggregateCounters(transaction, ids, move.from, move.to);
  await updateAggregateStatuses(transaction, ids, input, at);

  return { applied: true as const, status: input.to };
}

export function transitionDelivery(input: DeliveryTransition) {
  return prisma.$transaction((transaction) =>
    transitionDeliveryWithinTransaction(transaction, input)
  );
}
