import { env } from "../common/env";
import type { Prisma } from "../generated/prisma/client";
import { getNextBatchAvailableAt } from "./dispatch-timing";

export async function completeBatchAndScheduleNext(
  transaction: Prisma.TransactionClient,
  batchId: string,
  at: Date,
  nextAvailableAt = getNextBatchAvailableAt(
    at,
    env.mailDispatchBatchMinDelayMs,
    env.mailDispatchBatchMaxDelayMs
  )
) {
  await transaction.$executeRaw`
    WITH completed_batch AS (
      UPDATE mail_batches
      SET
        status = 'completed',
        completed_at = ${at},
        updated_at = ${at}
      WHERE id = ${batchId}::uuid
        AND status IN ('available', 'processing')
        AND pending_count = 0
        AND processing_count = 0
        AND sending_count = 0
      RETURNING mail_group_id, sequence
    )
    UPDATE mail_batches AS next_batch
    SET
      status = 'available',
      available_at = ${nextAvailableAt},
      updated_at = ${at}
    FROM completed_batch
    WHERE next_batch.mail_group_id = completed_batch.mail_group_id
      AND next_batch.sequence = completed_batch.sequence + 1
      AND next_batch.status = 'pending'
  `;
}
