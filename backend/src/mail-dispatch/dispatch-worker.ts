import type { PreparedDelivery } from "./delivery-execution.service";
import { claimNextDelivery } from "./delivery-claim.service";
import { prepareDeliveryForSend } from "./delivery-execution.service";
import { executePreparedDelivery } from "./delivery-sender.service";
import { recoverNextExpiredLease } from "./dispatch-recovery.service";
import { cleanupTerminalMailGroupStorage } from "../mail-groups/mail-group.cleanup";

export type DispatchCycleDependencies = {
  recover(): Promise<{ status: string; mailGroupId?: string }>;
  claim(workerId: string): Promise<
    | {
        status: "claimed";
        delivery: {
          id: string;
          smtpCredentialId: string;
          mailGroupId: string;
        };
      }
    | { status: string }
  >;
  prepare(options: {
    deliveryId: string;
    smtpCredentialId: string;
    workerId: string;
  }): Promise<
    | { status: "ready"; delivery: PreparedDelivery }
    | { status: string }
  >;
  execute(options: {
    delivery: PreparedDelivery;
    workerId: string;
  }): Promise<unknown>;
  cleanup(groupIds: string[]): Promise<void>;
};

const defaultDependencies: DispatchCycleDependencies = {
  recover: () => recoverNextExpiredLease(),
  claim: (workerId) => claimNextDelivery({ workerId }),
  prepare: (options) => prepareDeliveryForSend(options),
  execute: (options) => executePreparedDelivery(options),
  cleanup: (groupIds) => cleanupTerminalMailGroupStorage(groupIds),
};

export async function runDispatchCycle(
  workerId: string,
  dependencies: DispatchCycleDependencies = defaultDependencies
) {
  const recovery = await dependencies.recover();
  if (recovery.status !== "idle") {
    if (recovery.mailGroupId) {
      await dependencies.cleanup([recovery.mailGroupId]);
    }
    return "busy" as const;
  }

  const claim = await dependencies.claim(workerId);
  if (claim.status !== "claimed" || !("delivery" in claim)) {
    return claim.status === "idle" ? ("idle" as const) : ("busy" as const);
  }

  const prepared = await dependencies.prepare({
    deliveryId: claim.delivery.id,
    smtpCredentialId: claim.delivery.smtpCredentialId,
    workerId,
  });
  if (prepared.status === "ready" && "delivery" in prepared) {
    await dependencies.execute({ delivery: prepared.delivery, workerId });
  }
  await dependencies.cleanup([claim.delivery.mailGroupId]);
  return "busy" as const;
}
