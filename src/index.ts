import { Hono } from "hono";
import { generateTopics, type GeneratedTopic } from "./ai";
import { fetchArticleBody } from "./articleBody";
import { chunk, INGESTION_BATCH_SIZE } from "./ingestionBatch";
import { phrasesRouter } from "./routes/phrases";
import { fetchFeed, parseFeed } from "./rss";
import { addTopics, getProcessedGuids, markProcessed } from "./storage";
import type { ArticleWithBody, BluffTopic } from "./types";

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

  const articlesWithBody: ArticleWithBody[] = [];

  for (const article of newArticles) {
    let body = "";

    try {
      body = await fetchArticleBody(article.link);
    } catch (error) {
      console.warn(
        `Bluffball: could not fetch article body for ${article.link}, falling back to headline only:`,
        error,
      );
    }

    articlesWithBody.push({ ...article, body });
  }

  const generated = new Map<string, GeneratedTopic>();

  for (const batch of chunk(articlesWithBody, INGESTION_BATCH_SIZE)) {
    try {
      const batchResults = await generateTopics(batch, {
        apiKey: env.ANTHROPIC_API_KEY,
        model: env.ANTHROPIC_MODEL,
      });

      for (const [guid, generatedTopic] of batchResults) {
        generated.set(guid, generatedTopic);
      }
    } catch (error) {
      console.warn(
        `Bluffball: a batch of ${batch.length} article(s) failed to generate, they will be retried next run:`,
        error,
      );
    }
  }

  const generatedAt = new Date().toISOString();
  const newTopics: BluffTopic[] = newArticles
    .filter((article) => generated.has(article.guid))
    .map((article) => {
      const generatedTopic = generated.get(article.guid) as GeneratedTopic;

      return {
        id: article.guid,
        headline: article.title,
        summary: generatedTopic.summary,
        link: article.link,
        pubDate: article.pubDate,
        generatedAt,
        phrases: generatedTopic.phrases,
      };
    });

  await addTopics(env.BLUFFBALL_KV, newTopics);
  await markProcessed(
    env.BLUFFBALL_KV,
    newArticles.filter((article) => generated.has(article.guid)).map((article) => article.guid),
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
