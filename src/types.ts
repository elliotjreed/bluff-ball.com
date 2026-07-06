export interface FeedArticle {
  guid: string;
  title: string;
  link: string;
  pubDate: string;
  description: string;
}

export interface ArticleWithBody extends FeedArticle {
  body: string;
}

export interface BluffTopic {
  id: string;
  headline: string;
  summary: string;
  link: string;
  pubDate: string;
  generatedAt: string;
  phrases: string[];
}
