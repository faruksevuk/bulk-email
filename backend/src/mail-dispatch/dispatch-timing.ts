export type DispatchTimingPolicy = {
  minDelayMs: number;
  maxDelayMs: number;
  retryBaseMs: number;
  retryMaxMs: number;
};

export function getNextAvailableAt(
  at: Date,
  policy: DispatchTimingPolicy,
  random = Math.random
) {
  const delay = Math.floor(
    policy.minDelayMs + random() * (policy.maxDelayMs - policy.minDelayMs + 1)
  );
  return new Date(at.getTime() + Math.min(delay, policy.maxDelayMs));
}

export function getRetryAt(
  at: Date,
  attemptCount: number,
  policy: DispatchTimingPolicy
) {
  const exponent = Math.max(0, attemptCount - 1);
  const delay = Math.min(
    policy.retryBaseMs * 2 ** exponent,
    policy.retryMaxMs
  );
  return new Date(at.getTime() + delay);
}

export function getNextBatchAvailableAt(
  at: Date,
  minDelayMs: number,
  maxDelayMs: number,
  random = Math.random
) {
  const delay = Math.floor(
    minDelayMs + random() * (maxDelayMs - minDelayMs + 1)
  );
  return new Date(at.getTime() + Math.min(delay, maxDelayMs));
}
