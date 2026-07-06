const MAX_BODY_LENGTH = 1500;

export async function fetchArticleBody(url: string): Promise<string> {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Failed to fetch article (${response.status} ${response.statusText})`);
  }

  const paragraphs: string[] = [];
  let currentParagraph = "";

  const rewritten = new HTMLRewriter().on('div[data-testid="rich-text"] p', {
    text(text) {
      currentParagraph += text.text;

      if (text.lastInTextNode) {
        const trimmed = currentParagraph.trim();

        if (trimmed.length > 0) {
          paragraphs.push(trimmed);
        }

        currentParagraph = "";
      }
    },
  });

  await rewritten.transform(response).text();

  return paragraphs.join("\n\n").slice(0, MAX_BODY_LENGTH);
}
