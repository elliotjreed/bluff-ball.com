import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { app, runIngestion } from "../src/index";
import { INGESTION_BATCH_SIZE } from "../src/ingestionBatch";
import { getProcessedGuids, getTopics, markProcessed } from "../src/storage";
import fixtureXml from "./fixtures/bbc-football-rss.xml?raw";
import largeFixtureXml from "./fixtures/bbc-football-rss-large.xml?raw";

function anthropicResponse(topics: { id: string; phrases: string[] }[]) {
  return new Response(
    JSON.stringify({
      id: "msg_01ABC",
      type: "message",
      role: "assistant",
      model: "claude-haiku-4-5",
      content: [{ type: "text", text: JSON.stringify({ topics }) }],
      stop_reason: "end_turn",
      usage: { input_tokens: 1, output_tokens: 1 },
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

function stubFetchFor(anthropicTopics: { id: string; phrases: string[] }[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();

      if (url.includes("feeds.bbci.co.uk")) {
        return new Response(fixtureXml, { status: 200 });
      }

      if (url.includes("api.anthropic.com")) {
        return anthropicResponse(anthropicTopics);
      }

      throw new Error(`Unexpected fetch to ${url}`);
    }),
  );
}

describe("GET /api/topics", () => {
  beforeEach(async () => {
    await env.BLUFFBALL_KV.delete("bluffball:phrases");
  });

  it("falls back to the seed topics when nothing has been generated yet", async () => {
    const response = await app.request("/api/topics", {}, env);
    const body = await response.json<{ topics: { phrases: string[] }[] }>();

    expect(response.status).toBe(200);
    expect(
      body.topics.some((t) => t.phrases.includes("Did you see that ludicrous display last night?")),
    ).toBe(true);
  });

  it("returns stored topics once some have been generated", async () => {
    await env.BLUFFBALL_KV.put(
      "bluffball:phrases",
      JSON.stringify([
        {
          id: "guid-1",
          headline: "Some headline",
          link: "https://example.com",
          pubDate: "",
          generatedAt: "",
          phrases: ["Custom stored phrase one", "Custom stored phrase two"],
        },
      ]),
    );

    const response = await app.request("/api/topics", {}, env);
    const body = await response.json<{ topics: { phrases: string[] }[] }>();

    expect(body.topics).toHaveLength(1);
    expect(body.topics[0]?.phrases).toEqual([
      "Custom stored phrase one",
      "Custom stored phrase two",
    ]);
  });
});

describe("GET /api/hits", () => {
  beforeEach(async () => {
    await env.BLUFFBALL_KV.delete("bluffball:hits");
  });

  it("increments and returns the hit count", async () => {
    const first = await (await app.request("/api/hits", {}, env)).json<{ count: number }>();
    const second = await (await app.request("/api/hits", {}, env)).json<{ count: number }>();

    expect(first.count).toBe(1);
    expect(second.count).toBe(2);
  });
});

describe("runIngestion", () => {
  beforeEach(async () => {
    await env.BLUFFBALL_KV.delete("bluffball:phrases");
    await env.BLUFFBALL_KV.delete("bluffball:processed");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("turns new headlines into stored topics and marks them processed", async () => {
    stubFetchFor([
      {
        id: "https://www.bbc.co.uk/sport/football/12345678",
        phrases: ["Ludicrous, that.", "Never in a million years."],
      },
      {
        id: "https://www.bbc.co.uk/sport/football/23456789",
        phrases: ["They always walk it in."],
      },
      {
        id: "https://www.bbc.co.uk/sport/football/34567890",
        phrases: ["Never a sacking, that."],
      },
    ]);

    await runIngestion(env);

    const stored = await getTopics(env.BLUFFBALL_KV);
    expect(stored).toHaveLength(3);
    expect(stored.flatMap((t) => t.phrases)).toContain("Ludicrous, that.");

    const processed = await getProcessedGuids(env.BLUFFBALL_KV);
    expect(processed.has("https://www.bbc.co.uk/sport/football/12345678")).toBe(true);
  });

  it("splits a large backlog of new articles into batched AI calls", async () => {
    let anthropicCallCount = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input.toString();

        if (url.includes("feeds.bbci.co.uk")) {
          return new Response(largeFixtureXml, { status: 200 });
        }

        if (url.includes("api.anthropic.com")) {
          anthropicCallCount += 1;
          const body = JSON.parse(String(init?.body)) as { messages: [{ content: string }] };
          const requestedIds = [...body.messages[0].content.matchAll(/id: (\S+)/g)].map(
            (match) => match[1] as string,
          );

          expect(requestedIds.length).toBeLessThanOrEqual(INGESTION_BATCH_SIZE);

          return anthropicResponse(
            requestedIds.map((id) => ({ id, phrases: [`Bluff for ${id}`] })),
          );
        }

        throw new Error(`Unexpected fetch to ${url}`);
      }),
    );

    await runIngestion(env);

    expect(anthropicCallCount).toBe(2);

    const stored = await getTopics(env.BLUFFBALL_KV);
    expect(stored).toHaveLength(10);

    const processed = await getProcessedGuids(env.BLUFFBALL_KV);
    expect(processed.has("https://www.bbc.co.uk/sport/football/100001")).toBe(true);
    expect(processed.has("https://www.bbc.co.uk/sport/football/100010")).toBe(true);
  });

  it("does not regenerate topics for already-processed articles", async () => {
    await markProcessed(env.BLUFFBALL_KV, [
      "https://www.bbc.co.uk/sport/football/12345678",
      "https://www.bbc.co.uk/sport/football/23456789",
      "https://www.bbc.co.uk/sport/football/34567890",
    ]);
    const fetchSpy = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("feeds.bbci.co.uk")) {
        return new Response(fixtureXml, { status: 200 });
      }
      throw new Error(`Unexpected fetch to ${url}: no new articles should require an AI call`);
    });
    vi.stubGlobal("fetch", fetchSpy);

    await runIngestion(env);

    const stored = await getTopics(env.BLUFFBALL_KV);
    expect(stored).toHaveLength(0);
  });

  it("leaves existing stored topics untouched when the feed fetch fails", async () => {
    await env.BLUFFBALL_KV.put(
      "bluffball:phrases",
      JSON.stringify([
        {
          id: "existing",
          headline: "Existing headline",
          link: "",
          pubDate: "",
          generatedAt: "",
          phrases: ["Existing phrase"],
        },
      ]),
    );
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 503 })));

    await expect(runIngestion(env)).rejects.toThrow(/503/);

    const stored = await getTopics(env.BLUFFBALL_KV);
    expect(stored).toEqual([
      {
        id: "existing",
        headline: "Existing headline",
        link: "",
        pubDate: "",
        generatedAt: "",
        phrases: ["Existing phrase"],
      },
    ]);
  });
});
