import { newsToText } from "@/lib/news-text";
import { SITE_URL } from "@/lib/site";
import { absoluteUrl } from "@/lib/url";
import type { News } from "@/types";

export function toISODate(date: string): string | undefined {
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

export function newsDescription(rawContent: string): string {
  const text = newsToText(rawContent);
  return text.length > 160 ? `${text.slice(0, 157).trimEnd()}…` : text;
}

export function newsArticleLd(news: News): Record<string, unknown> {
  const isoDate = toISODate(news.date);
  return {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: news.title,
    ...(isoDate ? { datePublished: isoDate, dateModified: isoDate } : {}),
    author: { "@type": "Person", name: news.author },
    ...(news.image ? { image: absoluteUrl(SITE_URL, news.image) } : {}),
    publisher: {
      "@type": "Organization",
      name: "INTI Kepri",
      logo: {
        "@type": "ImageObject",
        url: `${SITE_URL}/images/Logo-INTI-512.png`,
      },
    },
    mainEntityOfPage: `${SITE_URL}/berita/${news.slug}/`,
  };
}
