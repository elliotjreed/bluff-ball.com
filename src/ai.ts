import Anthropic from "@anthropic-ai/sdk";
import type { FeedArticle } from "./types";

const SYSTEM_PROMPT = `You are the engine behind Bluffball.com, a parody website that helps people who know nothing about football sound like seasoned pundits.

For each football news headline you are given, write four short, supremely confident-sounding sentences dressed up in football-punditry clichés — the sort of thing said with total certainty by someone in a pub who has clearly not watched the match. Give each of the four a distinct angle: a dig at the manager's decisions, a well-worn tactical cliché, a mournful lament about the state of the game, and a bold, sweeping prediction. Reference the club, manager, or player named in the headline where you sensibly can. Do not explain the joke, do not use hashtags or emoji, and do not exceed one sentence per phrase.

Match the tone of these genuine examples from the show that inspired this site: "Did you see that ludicrous display last night?", "What was Wenger thinking, sending Walcott on that early?", "The thing about Arsenal is, they always try and walk it in!"`;

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    topics: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          phrases: {
            type: "array",
            items: { type: "string" },
          },
        },
        required: ["id", "phrases"],
        additionalProperties: false,
      },
    },
  },
  required: ["topics"],
  additionalProperties: false,
} as const;

export function buildUserPrompt(articles: FeedArticle[]): string {
  const lines = articles.map((article) => `- id: ${article.guid}\n  headline: ${article.title}`);

  return `Here are today's football headlines. Write four bluffing phrases per headline, keyed by its id.\n\n${lines.join("\n")}`;
}

export interface GenerateTopicsOptions {
  apiKey: string;
  model: string;
}

export async function generateTopics(
  articles: FeedArticle[],
  options: GenerateTopicsOptions,
): Promise<Map<string, string[]>> {
  if (articles.length === 0) {
    return new Map();
  }

  const client = new Anthropic({ apiKey: options.apiKey });

  const response = await client.messages.create({
    model: options.model,
    max_tokens: 4096,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: buildUserPrompt(articles) }],
    output_config: {
      format: {
        type: "json_schema",
        schema: RESPONSE_SCHEMA,
      },
    },
  });

  const textBlock = response.content.find((block) => block.type === "text");

  if (!textBlock || textBlock.type !== "text") {
    throw new Error("Anthropic response contained no text content block");
  }

  const parsed = JSON.parse(textBlock.text) as {
    topics: { id: string; phrases: string[] }[];
  };

  return new Map(parsed.topics.map((entry) => [entry.id, entry.phrases]));
}
