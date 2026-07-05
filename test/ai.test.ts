import { afterEach, describe, expect, it, vi } from "vitest";
import { buildUserPrompt, generateTopics } from "../src/ai";
import type { FeedArticle } from "../src/types";

function makeArticle(overrides: Partial<FeedArticle> = {}): FeedArticle {
  return {
    guid: "https://www.bbc.co.uk/sport/football/12345678",
    title: "Arsenal beat Chelsea in dramatic derby finish",
    link: "https://www.bbc.co.uk/sport/football/12345678",
    pubDate: "Wed, 01 Jul 2026 11:30:00 GMT",
    ...overrides,
  };
}

describe("buildUserPrompt", () => {
  it("includes each article's id and headline", () => {
    const prompt = buildUserPrompt([
      makeArticle({ guid: "guid-1", title: "Headline one" }),
      makeArticle({ guid: "guid-2", title: "Headline two" }),
    ]);

    expect(prompt).toContain("guid-1");
    expect(prompt).toContain("Headline one");
    expect(prompt).toContain("guid-2");
    expect(prompt).toContain("Headline two");
  });
});

describe("generateTopics", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns an empty map without calling the API when there are no articles", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const result = await generateTopics([], { apiKey: "test-key", model: "claude-haiku-4-5" });

    expect(result.size).toBe(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("maps each article id to its list of generated phrases", async () => {
    const anthropicResponse = {
      id: "msg_01ABC",
      type: "message",
      role: "assistant",
      model: "claude-haiku-4-5",
      content: [
        {
          type: "text",
          text: JSON.stringify({
            topics: [
              {
                id: "guid-1",
                phrases: [
                  "Did you see that ludicrous display last night?",
                  "You've got to defend from the front these days.",
                ],
              },
              { id: "guid-2", phrases: ["They always try and walk it in."] },
            ],
          }),
        },
      ],
      stop_reason: "end_turn",
      usage: { input_tokens: 10, output_tokens: 20 },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify(anthropicResponse), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      ),
    );

    const result = await generateTopics(
      [makeArticle({ guid: "guid-1" }), makeArticle({ guid: "guid-2" })],
      { apiKey: "test-key", model: "claude-haiku-4-5" },
    );

    expect(result.get("guid-1")).toEqual([
      "Did you see that ludicrous display last night?",
      "You've got to defend from the front these days.",
    ]);
    expect(result.get("guid-2")).toEqual(["They always try and walk it in."]);
  });

  it("sends the configured model to the Anthropic API", async () => {
    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: "msg_01ABC",
          type: "message",
          role: "assistant",
          model: "claude-haiku-4-5",
          content: [{ type: "text", text: JSON.stringify({ topics: [] }) }],
          stop_reason: "end_turn",
          usage: { input_tokens: 1, output_tokens: 1 },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchSpy);

    await generateTopics([makeArticle()], { apiKey: "test-key", model: "claude-haiku-4-5" });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [, requestInit] = fetchSpy.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(requestInit.body as string);

    expect(body.model).toBe("claude-haiku-4-5");
  });
});
