import { NEWS_PAGE_SIZE } from "@/lib/site";

export const NEWS_SENTINEL_SLUG = "belum-ada-berita";

export function newsTotalPages(
  newsCount: number,
  pageSize = NEWS_PAGE_SIZE,
): number {
  return Math.max(1, Math.ceil(Math.max(0, newsCount) / pageSize));
}

export function newsPaginationPages(
  newsCount: number,
  pageSize = NEWS_PAGE_SIZE,
): number[] {
  const totalPages = newsTotalPages(newsCount, pageSize);
  return Array.from({ length: Math.max(1, totalPages - 1) }, (_, i) => i + 2);
}

export function isNewsPageNoindex(page: number, totalPages: number): boolean {
  return page > totalPages;
}

export function newsDetailPaths(slugs: readonly string[]): { slug: string }[] {
  if (slugs.length === 0) return [{ slug: NEWS_SENTINEL_SLUG }];
  return slugs.map((slug) => ({ slug }));
}
