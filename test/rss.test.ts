import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchFeed, parseFeed } from "../src/rss";
import fixtureXml from "./fixtures/bbc-football-rss.xml?raw";

describe("parseFeed", () => {
  it("parses each item into a typed article", () => {
    const articles = parseFeed(fixtureXml);

    expect(articles).toHaveLength(3);
    expect(articles[0]).toEqual({
      guid: "https://www.bbc.co.uk/sport/football/12345678",
      title: "Arsenal beat Chelsea in dramatic derby finish",
      link: "https://www.bbc.co.uk/sport/football/12345678",
      pubDate: "Wed, 01 Jul 2026 11:30:00 GMT",
      description: "Arsenal secured a last-gasp victory over Chelsea thanks to a stoppage-time winner.",
    });
  });

  it("defaults the description to an empty string when absent", () => {
    const feedWithoutDescription = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0"><channel>
        <item>
          <title>Headline with no description</title>
          <link>https://www.bbc.co.uk/sport/football/99999999</link>
          <pubDate>Wed, 01 Jul 2026 09:00:00 GMT</pubDate>
        </item>
      </channel></rss>`;

    const articles = parseFeed(feedWithoutDescription);

    expect(articles[0]?.description).toBe("");
  });

  it("unescapes HTML entities in the title", () => {
    const articles = parseFeed(fixtureXml);

    expect(articles[1]?.title).toBe("Wenger & Walcott: What might have been");
  });

  it("falls back to the link as the guid when no guid element is present", () => {
    const articles = parseFeed(fixtureXml);

    expect(articles[2]?.guid).toBe("https://www.bbc.co.uk/sport/football/34567890");
  });

  it("returns an empty array for a feed with no items", () => {
    const emptyFeed = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Empty</title></channel></rss>`;

    expect(parseFeed(emptyFeed)).toEqual([]);
  });

  it("skips items missing both a title and a link", () => {
    const malformedFeed = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0"><channel>
        <item><pubDate>Wed, 01 Jul 2026 09:00:00 GMT</pubDate></item>
      </channel></rss>`;

    expect(parseFeed(malformedFeed)).toEqual([]);
  });
});

describe("fetchFeed", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns the response body text on a successful fetch", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(fixtureXml, { status: 200 })),
    );

    const xml = await fetchFeed("https://feeds.bbci.co.uk/sport/football/rss.xml");

    expect(xml).toBe(fixtureXml);
  });

  it("throws when the feed responds with a non-2xx status", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 503 })));

    await expect(fetchFeed("https://feeds.bbci.co.uk/sport/football/rss.xml")).rejects.toThrow(
      /503/,
    );
  });
});
