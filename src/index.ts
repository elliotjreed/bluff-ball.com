import { Hono } from "hono";
import { generateTopics } from "./ai";
import { chunk, INGESTION_BATCH_SIZE } from "./ingestionBatch";
import { phrasesRouter } from "./routes/phrases";
import { fetchFeed, parseFeed } from "./rss";
import { addTopics, getProcessedGuids, markProcessed } from "./storage";
import type { BluffTopic } from "./types";

export const app = new Hono<{ Bindings: Env }>();

app.route("/api", phrasesRouter);

export async function runIngestion(env: Env): Promise<void> {
  const xml = await fetchFeed(env.BBC_FOOTBALL_RSS_URL);
  const articles = parseFeed(xml);

  const processedGuids = await getProcessedGuids(env.BLUFFBALL_KV);
  const newArticles = articles.filter((article) => !processedGuids.has(article.guid));

  if (newArticles.length === 0) {
    return;
  }

  const generated = new Map<string, string[]>();

  for (const batch of chunk(newArticles, INGESTION_BATCH_SIZE)) {
    const batchResults = await generateTopics(batch, {
      apiKey: env.ANTHROPIC_API_KEY,
      model: env.ANTHROPIC_MODEL,
    });

    for (const [guid, phrases] of batchResults) {
      generated.set(guid, phrases);
    }
  }

  const generatedAt = new Date().toISOString();
  const newTopics: BluffTopic[] = newArticles
    .filter((article) => generated.has(article.guid))
    .map((article) => ({
      id: article.guid,
      headline: article.title,
      link: article.link,
      pubDate: article.pubDate,
      generatedAt,
      phrases: generated.get(article.guid) as string[],
    }));

  await addTopics(env.BLUFFBALL_KV, newTopics);
  await markProcessed(
    env.BLUFFBALL_KV,
    newArticles.map((article) => article.guid),
  );
}

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(
      runIngestion(env).catch((error: unknown) => {
        console.error("Bluffball ingestion failed:", error);
      }),
    );
  },
};
