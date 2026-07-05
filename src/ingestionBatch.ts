// Keeps each Anthropic call's expected output (4 phrases/headline) comfortably
// within max_tokens, however many articles are "new" at once — notably on the
// very first cron run, when the entire feed counts as new.
export const INGESTION_BATCH_SIZE = 8;

export function chunk<T>(items: T[], size: number): T[][] {
  const batches: T[][] = [];

  for (let i = 0; i < items.length; i += size) {
    batches.push(items.slice(i, i + size));
  }

  return batches;
}
