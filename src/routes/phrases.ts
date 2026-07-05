import { Hono } from "hono";
import { SEED_TOPICS } from "../seedPhrases";
import { getTopics, incrementHitCounter } from "../storage";

export const phrasesRouter = new Hono<{ Bindings: Env }>();

phrasesRouter.get("/topics", async (c) => {
  const stored = await getTopics(c.env.BLUFFBALL_KV);
  const topics = stored.length > 0 ? stored : SEED_TOPICS;

  return c.json({ topics });
});

phrasesRouter.get("/hits", async (c) => {
  const count = await incrementHitCounter(c.env.BLUFFBALL_KV);

  return c.json({ count });
});
