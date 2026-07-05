export interface FeedArticle {
  guid: string;
  title: string;
  link: string;
  pubDate: string;
}

export interface BluffTopic {
  id: string;
  headline: string;
  link: string;
  pubDate: string;
  generatedAt: string;
  phrases: string[];
}
