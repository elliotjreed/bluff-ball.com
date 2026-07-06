import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchArticleBody } from "../src/articleBody";
import fixtureHtml from "./fixtures/bbc-article.html?raw";

describe("fetchArticleBody", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("joins paragraphs from every rich-text block, in document order", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(fixtureHtml, { status: 200 })));

    const body = await fetchArticleBody("https://www.bbc.co.uk/sport/football/articles/example");

    expect(body).toContain(
      "Jarell Quansah is set to start at right-back for England against Mexico",
    );
    expect(body).toContain("Wingers Bukayo Saka and Anthony Gordon");
    expect(body).toContain("Quansah usually plays at centre-back for Bundesliga side");
    expect(body.indexOf("Jarell Quansah is set to start")).toBeLessThan(
      body.indexOf("Quansah usually plays at centre-back"),
    );
  });

  it("does not include text from non-rich-text blocks like subheadings", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(fixtureHtml, { status: 200 })));

    const body = await fetchArticleBody("https://www.bbc.co.uk/sport/football/articles/example");

    expect(body).not.toContain("Who is Quansah?");
    expect(body).not.toContain("Emlyn Begley");
    expect(body).not.toContain("Football");
  });

  it("returns an empty string when the page has no rich-text divs", async () => {
    const pageWithoutRichText = "<!doctype html><html><body><p>Just a paragraph.</p></body></html>";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(pageWithoutRichText, { status: 200 })),
    );

    const body = await fetchArticleBody("https://www.bbc.co.uk/sport/football/articles/example");

    expect(body).toBe("");
  });

  it("throws when the article page responds with a non-2xx status", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 404 })));

    await expect(
      fetchArticleBody("https://www.bbc.co.uk/sport/football/articles/example"),
    ).rejects.toThrow(/404/);
  });
});
