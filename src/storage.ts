import type { BluffTopic } from "./types";

const PHRASES_KEY = "bluffball:phrases";
const PROCESSED_KEY = "bluffball:processed";
const HITS_KEY = "bluffball:hits";

const MAX_TOPICS = 20;
const MAX_PROCESSED_GUIDS = 200;

export async function getTopics(kv: KVNamespace): Promise<BluffTopic[]> {
  const stored = await kv.get<BluffTopic[]>(PHRASES_KEY, "json");
  return stored ?? [];
}

export async function addTopics(
  kv: KVNamespace,
  newTopics: BluffTopic[],
): Promise<BluffTopic[]> {
  if (newTopics.length === 0) {
    return getTopics(kv);
  }

  const existing = await getTopics(kv);
  const merged = [...newTopics, ...existing].slice(0, MAX_TOPICS);
  await kv.put(PHRASES_KEY, JSON.stringify(merged));

  return merged;
}

export async function getProcessedGuids(kv: KVNamespace): Promise<Set<string>> {
  const stored = await kv.get<string[]>(PROCESSED_KEY, "json");
  return new Set(stored ?? []);
}

export async function markProcessed(kv: KVNamespace, guids: string[]): Promise<void> {
  if (guids.length === 0) {
    return;
  }

  const existing = (await kv.get<string[]>(PROCESSED_KEY, "json")) ?? [];
  const merged = [...existing, ...guids].slice(-MAX_PROCESSED_GUIDS);
  await kv.put(PROCESSED_KEY, JSON.stringify(merged));
}

export async function incrementHitCounter(kv: KVNamespace): Promise<number> {
  const current = Number((await kv.get(HITS_KEY)) ?? "0");
  const next = current + 1;
  await kv.put(HITS_KEY, String(next));

  return next;
}
