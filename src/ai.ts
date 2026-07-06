import Anthropic from "@anthropic-ai/sdk";
import type { ArticleWithBody } from "./types";

const SYSTEM_PROMPT = `You are the engine behind Bluffball.com, a parody website that helps people who know nothing about football sound like seasoned pundits.

For each football news article you are given, produce two things, keyed by its id:

1. A "summary": one concise, plain-English, factual sentence describing what the article is actually about — grounded in its description (fall back to the headline if the description is thin or missing). No more than 60 characters — short enough to read at a glance on a phone screen. This must be genuinely informative and understandable at a glance, not a joke.
2. Four "phrases": short, supremely confident-sounding sentences dressed up in football-punditry clichés — the sort of thing said with total certainty by someone in a pub who has clearly not watched the match. Give each of the four a distinct angle: a dig at the manager's decisions, a well-worn tactical cliché, a mournful lament about the state of the game, and a bold, sweeping prediction. Where the article text gives you a specific name, quote, or number, weave it in — that is what sells the bluff. Fall back to the headline alone only when no article text is given. Do not explain the joke, do not use hashtags or emoji, and do not exceed one sentence per phrase.

Match the tone of these genuine examples of phrases from the show that inspired this site: "Did you see that ludicrous display last night?", "What was Wenger thinking, sending Walcott on that early?", "The thing about Arsenal is, they always try and walk it in!"`;

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    topics: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          summary: { type: "string" },
          phrases: {
            type: "array",
            items: { type: "string" },
          },
        },
        required: ["id", "summary", "phrases"],
        additionalProperties: false,
      },
    },
  },
  required: ["topics"],
  additionalProperties: false,
} as const;

// Claude's structured-output JSON schema doesn't support maxLength (silently
// ignored, not enforced) — the prompt's length target is only a soft hint, so
// this is the actual guarantee that dropdown labels fit on a phone screen.
const MAX_SUMMARY_LENGTH = 70;

function truncateSummary(summary: string): string {
  if (summary.length <= MAX_SUMMARY_LENGTH) {
    return summary;
  }

  const truncated = summary.slice(0, MAX_SUMMARY_LENGTH - 1);
  const lastSpace = truncated.lastIndexOf(" ");
  const safeCut = lastSpace > 0 ? truncated.slice(0, lastSpace) : truncated;

  return `${safeCut}…`;
}

export function buildUserPrompt(articles: ArticleWithBody[]): string {
  const lines = articles.map((article) => {
    const body = article.body.trim().length > 0 ? article.body : "(no article text available)";

    return `- id: ${article.guid}\n  headline: ${article.title}\n  description: ${article.description}\n  body: ${body}`;
  });

  return `Here are today's football articles. Write one summary and four bluffing phrases per article, keyed by its id.\n\n${lines.join("\n")}`;
}

export interface GenerateTopicsOptions {
  apiKey: string;
  model: string;
}

export interface GeneratedTopic {
  summary: string;
  phrases: string[];
}

export async function generateTopics(
  articles: ArticleWithBody[],
  options: GenerateTopicsOptions,
): Promise<Map<string, GeneratedTopic>> {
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
    topics: { id: string; summary: string; phrases: string[] }[];
  };

  return new Map(
    parsed.topics.map((entry) => [
      entry.id,
      { summary: truncateSummary(entry.summary), phrases: entry.phrases },
    ]),
  );
}
