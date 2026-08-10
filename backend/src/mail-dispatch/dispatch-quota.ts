export type DispatchPolicy = {
  hourlyRecipientLimit: number;
  dailyRecipientLimit: number;
  deliveryLeaseMs: number;
  maxAttempts: number;
};

export type QuotaEvent = {
  recipientUnits: number;
  quotaCountedAt: Date;
};

type QuotaDecision =
  | { allowed: true }
  | { allowed: false; retryAt: Date | null };

const HOUR_MS = 60 * 60 * 1_000;
const DAY_MS = 24 * HOUR_MS;

function windowRetryAt(
  events: QuotaEvent[],
  candidateUnits: number,
  limit: number,
  windowMs: number,
  now: Date
) {
  if (candidateUnits > limit) return null;

  const cutoff = now.getTime() - windowMs;
  const windowEvents = events
    .filter((event) => event.quotaCountedAt.getTime() > cutoff)
    .sort((left, right) =>
      left.quotaCountedAt.getTime() - right.quotaCountedAt.getTime()
    );
  let excess =
    windowEvents.reduce((total, event) => total + event.recipientUnits, 0) +
    candidateUnits -
    limit;
  if (excess <= 0) return undefined;

  for (const event of windowEvents) {
    excess -= event.recipientUnits;
    if (excess <= 0) {
      return new Date(event.quotaCountedAt.getTime() + windowMs);
    }
  }

  return null;
}

export function evaluateQuota(
  events: QuotaEvent[],
  candidateUnits: number,
  policy: DispatchPolicy,
  now: Date
): QuotaDecision {
  const retryTimes = [
    windowRetryAt(
      events,
      candidateUnits,
      policy.hourlyRecipientLimit,
      HOUR_MS,
      now
    ),
    windowRetryAt(
      events,
      candidateUnits,
      policy.dailyRecipientLimit,
      DAY_MS,
      now
    ),
  ];

  if (retryTimes.includes(null)) return { allowed: false, retryAt: null };
  const blocked = retryTimes.filter((value): value is Date => value instanceof Date);
  if (!blocked.length) return { allowed: true };

  return {
    allowed: false,
    retryAt: new Date(Math.max(...blocked.map((value) => value.getTime()))),
  };
}
