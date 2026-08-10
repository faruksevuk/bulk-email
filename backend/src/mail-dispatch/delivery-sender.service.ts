import { env } from "../common/env";
import {
  createSmtpTransporter,
  sendMessage,
} from "../mail/mailer";
import type { PreparedDelivery } from "./delivery-execution.service";
import { settleSendingDelivery } from "./delivery-lifecycle.service";
import {
  getNextAvailableAt,
  getRetryAt,
  type DispatchTimingPolicy,
} from "./dispatch-timing";
import {
  classifySmtpError,
  classifySmtpInfo,
} from "./smtp-outcome";

type SendInfo = { accepted?: unknown[]; rejected?: unknown[] };
export type DeliverySender = (delivery: PreparedDelivery) => Promise<SendInfo>;

const timingPolicy: DispatchTimingPolicy = {
  minDelayMs: env.mailDispatchMinDelayMs,
  maxDelayMs: env.mailDispatchMaxDelayMs,
  retryBaseMs: env.mailDispatchRetryBaseMs,
  retryMaxMs: env.mailDispatchRetryMaxMs,
};

async function sendWithNodemailer(delivery: PreparedDelivery) {
  let transporter;
  try {
    transporter = createSmtpTransporter(delivery.smtpSettings);
  } catch (error) {
    throw Object.assign(
      new Error(error instanceof Error ? error.message : "SMTP transport oluşturulamadı"),
      { code: "EPRESEND" }
    );
  }

  try {
    return await sendMessage(
      transporter,
      delivery.smtpSettings,
      delivery.message
    );
  } finally {
    transporter.close();
  }
}

export async function executePreparedDelivery(options: {
  delivery: PreparedDelivery;
  workerId: string;
  sender?: DeliverySender;
  now?: () => Date;
  random?: () => number;
}) {
  const sender = options.sender ?? sendWithNodemailer;
  const now = options.now ?? (() => new Date());
  let outcome;

  try {
    const info = await sender(options.delivery);
    outcome = classifySmtpInfo(info, options.delivery.message.to);
  } catch (error) {
    outcome = classifySmtpError(
      error,
      options.delivery.message.to,
      options.delivery.attemptCount,
      env.mailDispatchMaxAttempts
    );
  }

  const completedAt = now();
  const settled = await settleSendingDelivery({
    deliveryId: options.delivery.deliveryId,
    smtpCredentialId: options.delivery.smtpCredentialId,
    workerId: options.workerId,
    outcome: outcome.status,
    error: "error" in outcome ? outcome.error : undefined,
    nextAttemptAt:
      outcome.status === "pending"
        ? getRetryAt(completedAt, options.delivery.attemptCount, timingPolicy)
        : undefined,
    nextAvailableAt: getNextAvailableAt(
      completedAt,
      timingPolicy,
      options.random
    ),
    at: completedAt,
  });

  return settled.applied
    ? { status: outcome.status }
    : { status: "conflict" as const };
}
