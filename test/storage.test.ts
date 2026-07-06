import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import {
  addTopics,
  getProcessedGuids,
  getTopics,
  incrementHitCounter,
  markProcessed,
} from "../src/storage";
import type { BluffTopic } from "../src/types";

function makeTopic(id: string): BluffTopic {
  return {
    id,
    headline: `Headline for ${id}`,
    summary: `Summary for ${id}`,
    link: `https://example.com/${id}`,
    pubDate: "Wed, 01 Jul 2026 11:30:00 GMT",
    generatedAt: "2026-07-01T12:00:00.000Z",
    phrases: [`Phrase one for ${id}`, `Phrase two for ${id}`],
  };
}

describe("topic storage", () => {
  beforeEach(async () => {
    await env.BLUFFBALL_KV.delete("bluffball:phrases");
    await env.BLUFFBALL_KV.delete("bluffball:processed");
    await env.BLUFFBALL_KV.delete("bluffball:hits");
  });

  it("returns an empty array when nothing has been stored yet", async () => {
    expect(await getTopics(env.BLUFFBALL_KV)).toEqual([]);
  });

  it("adds new topics to the front of the list, newest first", async () => {
    await addTopics(env.BLUFFBALL_KV, [makeTopic("a")]);
    const result = await addTopics(env.BLUFFBALL_KV, [makeTopic("b")]);

    expect(result.map((t) => t.id)).toEqual(["b", "a"]);
  });

  it("caps the stored topic list at 20 entries, dropping the oldest", async () => {
    for (let i = 0; i < 22; i++) {
      await addTopics(env.BLUFFBALL_KV, [makeTopic(`t${i}`)]);
    }

    const result = await getTopics(env.BLUFFBALL_KV);

    expect(result).toHaveLength(20);
    expect(result[0]?.id).toBe("t21");
    expect(result.map((t) => t.id)).not.toContain("t0");
    expect(result.map((t) => t.id)).not.toContain("t1");
  });

  it("leaves the stored topics untouched when adding an empty batch", async () => {
    await addTopics(env.BLUFFBALL_KV, [makeTopic("a")]);
    const result = await addTopics(env.BLUFFBALL_KV, []);

    expect(result.map((t) => t.id)).toEqual(["a"]);
  });
});

describe("processed guid tracking", () => {
  beforeEach(async () => {
    await env.BLUFFBALL_KV.delete("bluffball:processed");
  });

  it("returns an empty set when nothing has been processed yet", async () => {
    expect(await getProcessedGuids(env.BLUFFBALL_KV)).toEqual(new Set());
  });

  it("records guids as processed", async () => {
    await markProcessed(env.BLUFFBALL_KV, ["guid-1", "guid-2"]);

    const processed = await getProcessedGuids(env.BLUFFBALL_KV);

    expect(processed.has("guid-1")).toBe(true);
    expect(processed.has("guid-2")).toBe(true);
    expect(processed.has("guid-3")).toBe(false);
  });

  it("caps the processed guid list at 200, dropping the oldest first", async () => {
    for (let i = 0; i < 210; i++) {
      await markProcessed(env.BLUFFBALL_KV, [`guid-${i}`]);
    }

    const processed = await getProcessedGuids(env.BLUFFBALL_KV);

    expect(processed.size).toBe(200);
    expect(processed.has("guid-0")).toBe(false);
    expect(processed.has("guid-209")).toBe(true);
  });

  it("is a no-op when marking an empty batch as processed", async () => {
    await markProcessed(env.BLUFFBALL_KV, ["guid-1"]);
    await markProcessed(env.BLUFFBALL_KV, []);

    const processed = await getProcessedGuids(env.BLUFFBALL_KV);

    expect(processed).toEqual(new Set(["guid-1"]));
  });
});

describe("hit counter", () => {
  beforeEach(async () => {
    await env.BLUFFBALL_KV.delete("bluffball:hits");
  });

  it("starts at 1 on the first visit", async () => {
    expect(await incrementHitCounter(env.BLUFFBALL_KV)).toBe(1);
  });

  it("increments on each call", async () => {
    await incrementHitCounter(env.BLUFFBALL_KV);
    await incrementHitCounter(env.BLUFFBALL_KV);
    const third = await incrementHitCounter(env.BLUFFBALL_KV);

    expect(third).toBe(3);
  });
});
