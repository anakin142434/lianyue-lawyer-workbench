import type { DailyCaseLogBatch } from '@litigation/shared';

export function removePendingDailyCaseLogItem(
  batches: DailyCaseLogBatch[],
  batchId: string,
  itemId: string
): DailyCaseLogBatch[] {
  return batches
    .map((batch) => batch.id === batchId
      ? { ...batch, items: batch.items.filter((item) => item.id !== itemId) }
      : batch)
    .filter((batch) => batch.items.some((item) => item.status === 'pending'));
}
