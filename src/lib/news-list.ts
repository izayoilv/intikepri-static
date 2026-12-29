import Fuse from "fuse.js";

import { NEWS_PAGE_SIZE } from "@/lib/site";
import type { NewsSummary } from "@/types";

export const ALL_FILTER = "Semua";

export interface NewsListFilters {
  search: string;
  location: string;
  organization: string;
}

export interface NewsListOptions extends NewsListFilters {
  page: number;
  pageSize?: number;
}

export interface NewsListState<T> {
  filtered: T[];
  items: T[];
  totalPages: number;
  currentPage: number;
  filtersActive: boolean;
  isFrontPage: boolean;
  lead: T | null;
  secondary: T[];
  rest: T[];
}

export function createNewsSearch(
  items: readonly NewsSummary[],
): Fuse<NewsSummary> {
  return new Fuse([...items], {
    keys: ["title"],
    threshold: 0.4,
    ignoreLocation: true,
  });
}

export function filterNewsItems(
  items: readonly NewsSummary[],
  filters: NewsListFilters,
  fuse?: Fuse<NewsSummary>,
): NewsSummary[] {
  const query = filters.search.trim();
  const base = query
    ? (fuse ?? createNewsSearch(items))
        .search(filters.search)
        .map((r) => r.item)
    : [...items];
  return base.filter((item) => {
    const matchLocation =
      filters.location === ALL_FILTER || item.location === filters.location;
    const matchOrganization =
      filters.organization === ALL_FILTER ||
      item.organization === filters.organization;
    return matchLocation && matchOrganization;
  });
}

export function computeNewsList(
  items: readonly NewsSummary[],
  options: NewsListOptions,
  fuse?: Fuse<NewsSummary>,
): NewsListState<NewsSummary> {
  const pageSize = options.pageSize ?? NEWS_PAGE_SIZE;
  const filtered = filterNewsItems(items, options, fuse);
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(options.page, totalPages);
  const pageItems = filtered.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );
  const filtersActive =
    options.search.trim() !== "" ||
    options.location !== ALL_FILTER ||
    options.organization !== ALL_FILTER;
  const isFrontPage = currentPage === 1 && !filtersActive;

  return {
    filtered,
    items: pageItems,
    totalPages,
    currentPage,
    filtersActive,
    isFrontPage,
    lead: isFrontPage ? (pageItems[0] ?? null) : null,
    secondary: isFrontPage ? pageItems.slice(1, 4) : [],
    rest: isFrontPage ? pageItems.slice(4) : pageItems,
  };
}

export function pageHref(page: number): string {
  return page <= 1 ? "/berita/" : `/berita/halaman/${page}/`;
}
