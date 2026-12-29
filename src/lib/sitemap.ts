import { NEWS_PAGE_SIZE, SITE_URL } from "@/lib/site";

export interface SitemapSourceItem {
  slug: string;
  date?: string | null;
}

export type SitemapChangeFrequency = "weekly" | "monthly" | "yearly";

export interface SitemapEntry {
  url: string;
  lastModified?: string;
  changeFrequency: SitemapChangeFrequency;
  priority: number;
}

export function toSitemapDate(date?: string | null): string | undefined {
  if (!date) return undefined;
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

export function escapeXmlText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function buildSitemapEntries(
  news: readonly SitemapSourceItem[] = [],
  agenda: readonly SitemapSourceItem[] = [],
  siteUrl: string = SITE_URL,
  newsPageSize: number = NEWS_PAGE_SIZE,
): SitemapEntry[] {
  const newsPages = Math.ceil(news.length / newsPageSize);

  const entries: SitemapEntry[] = [
    { url: `${siteUrl}/`, changeFrequency: "weekly", priority: 1 },
    {
      url: `${siteUrl}/tentang-kami/`,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    { url: `${siteUrl}/berita/`, changeFrequency: "weekly", priority: 0.9 },
    ...Array.from(
      { length: Math.max(0, newsPages - 1) },
      (_, index): SitemapEntry => ({
        url: `${siteUrl}/berita/halaman/${index + 2}/`,
        changeFrequency: "weekly",
        priority: 0.5,
      }),
    ),
    { url: `${siteUrl}/agenda/`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${siteUrl}/galeri/`, changeFrequency: "weekly", priority: 0.8 },
    {
      url: `${siteUrl}/direktori/`,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    { url: `${siteUrl}/pustaka/`, changeFrequency: "weekly", priority: 0.7 },
    {
      url: `${siteUrl}/bergabung/`,
      changeFrequency: "monthly",
      priority: 0.8,
    },
  ];

  for (const item of news) {
    const lastModified = toSitemapDate(item.date);
    entries.push({
      url: `${siteUrl}/berita/${item.slug}/`,
      ...(lastModified ? { lastModified } : {}),
      changeFrequency: "yearly",
      priority: 0.6,
    });
  }

  for (const item of agenda) {
    const lastModified = toSitemapDate(item.date);
    entries.push({
      url: `${siteUrl}/agenda/${item.slug}/`,
      ...(lastModified ? { lastModified } : {}),
      changeFrequency: "monthly",
      priority: 0.6,
    });
  }

  return entries;
}

export function buildSitemapXml(
  news: readonly SitemapSourceItem[] = [],
  agenda: readonly SitemapSourceItem[] = [],
  siteUrl: string = SITE_URL,
  newsPageSize: number = NEWS_PAGE_SIZE,
): string {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ];

  for (const entry of buildSitemapEntries(
    news,
    agenda,
    siteUrl,
    newsPageSize,
  )) {
    lines.push("<url>");
    lines.push(`<loc>${escapeXmlText(entry.url)}</loc>`);
    if (entry.lastModified) {
      lines.push(`<lastmod>${escapeXmlText(entry.lastModified)}</lastmod>`);
    }
    lines.push(`<changefreq>${entry.changeFrequency}</changefreq>`);
    lines.push(`<priority>${entry.priority}</priority>`);
    lines.push("</url>");
  }

  lines.push("</urlset>");
  return `${lines.join("\n")}\n`;
}
