import { XMLParser } from "fast-xml-parser";
import type { FeedArticle } from "./types";

const parser = new XMLParser({
  ignoreAttributes: false,
  trimValues: true,
});

export async function fetchFeed(url: string): Promise<string> {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Failed to fetch RSS feed (${response.status} ${response.statusText})`);
  }

  return response.text();
}

export function parseFeed(xml: string): FeedArticle[] {
  const parsed = parser.parse(xml);
  const rawItems = parsed?.rss?.channel?.item;

  if (!rawItems) {
    return [];
  }

  const items = Array.isArray(rawItems) ? rawItems : [rawItems];

  return items
    .map((item): FeedArticle | undefined => {
      const title = typeof item.title === "string" ? item.title : undefined;
      const link = typeof item.link === "string" ? item.link : undefined;
      const pubDate = typeof item.pubDate === "string" ? item.pubDate : "";
      const description = typeof item.description === "string" ? item.description : "";
      const guid = typeof item.guid === "string" ? item.guid : (item.guid?.["#text"] ?? link);

      if (!title || !link || !guid) {
        return undefined;
      }

      return { guid, title, link, pubDate, description };
    })
    .filter((article): article is FeedArticle => article !== undefined);
}
