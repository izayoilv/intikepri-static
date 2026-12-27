import Fuse from "fuse.js";

import { SITE_URL } from "@/lib/site";
import { safeHttpUrl } from "@/lib/url";
import type { DocumentItem, VideoItem } from "@/types";

export const DOC_PAGE_SIZE = 8;

const YOUTUBE_ID_PATTERN = /^[\w-]{6,20}$/;

export function isSafeYoutubeId(value: unknown): value is string {
  return typeof value === "string" && YOUTUBE_ID_PATTERN.test(value);
}

export function youtubeThumbUrl(
  youtubeId: string,
  quality: "maxres" | "hq",
): string | null {
  if (!isSafeYoutubeId(youtubeId)) return null;
  const file = quality === "maxres" ? "maxresdefault" : "hqdefault";
  return `https://img.youtube.com/vi/${youtubeId}/${file}.jpg`;
}

export function fallbackYoutubeThumbnail(
  currentUrl: string,
  youtubeId: string,
): string | null {
  const maxres = youtubeThumbUrl(youtubeId, "maxres");
  const hq = youtubeThumbUrl(youtubeId, "hq");
  if (!maxres || !hq) return null;
  return currentUrl === maxres ? hq : null;
}

export function youtubeEmbedUrl(youtubeId: string): string | null {
  if (!isSafeYoutubeId(youtubeId)) return null;
  return `https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&rel=0`;
}

export function formatBytes(bytes?: number): string | null {
  if (!bytes || bytes <= 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function safeDocumentUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/[\u0000-\u001F\u007F]/.test(trimmed) || trimmed.includes("\\")) {
    return null;
  }
  if (trimmed.startsWith("/")) {
    return trimmed.startsWith("//") ? null : trimmed;
  }
  return safeHttpUrl(trimmed);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function optionalNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

export function parsePustakaVideos(value: unknown): VideoItem[] | null {
  if (!Array.isArray(value)) return null;
  const videos: VideoItem[] = [];
  for (const raw of value) {
    const record = asRecord(raw);
    if (!record) continue;
    const title = stringValue(record.title);
    if (!title || !isSafeYoutubeId(record.youtube_id)) continue;
    const video: VideoItem = {
      title,
      youtube_id: record.youtube_id,
      date: stringValue(record.date),
    };
    const description = optionalString(record.description);
    if (description !== undefined) video.description = description;
    videos.push(video);
  }
  return videos;
}

export function parsePustakaDocuments(value: unknown): DocumentItem[] | null {
  if (!Array.isArray(value)) return null;
  const documents: DocumentItem[] = [];
  for (const raw of value) {
    const record = asRecord(raw);
    if (!record) continue;
    const title = stringValue(record.title);
    const fileUrl = safeDocumentUrl(record.file_url);
    if (!title || !fileUrl) continue;
    const document: DocumentItem = {
      title,
      date: stringValue(record.date),
      file_url: fileUrl,
    };
    const description = optionalString(record.description);
    if (description !== undefined) document.description = description;
    const author = optionalString(record.author);
    if (author !== undefined) document.author = author;
    const fileBytes = optionalNumber(record.file_bytes);
    if (fileBytes !== undefined) document.file_bytes = fileBytes;
    const coverUrl = safeDocumentUrl(record.cover_url);
    if (coverUrl) document.cover_url = coverUrl;
    const pages = optionalNumber(record.pages);
    if (pages !== undefined) document.pages = pages;
    documents.push(document);
  }
  return documents;
}

export function createPustakaVideoSearch(videos: VideoItem[]): Fuse<VideoItem> {
  return new Fuse(videos, {
    keys: ["title", "description"],
    threshold: 0.4,
    ignoreLocation: true,
  });
}

export function createPustakaDocumentSearch(
  documents: DocumentItem[],
): Fuse<DocumentItem> {
  return new Fuse(documents, {
    keys: ["title", "description", "author"],
    threshold: 0.4,
    ignoreLocation: true,
  });
}

export function filterPustakaSearch<T>(
  items: readonly T[],
  fuse: Fuse<T>,
  search: string,
): T[] {
  return search.trim()
    ? fuse.search(search).map((result) => result.item)
    : [...items];
}

export function documentTotalPages(totalItems: number): number {
  return Math.max(1, Math.ceil(Math.max(0, totalItems) / DOC_PAGE_SIZE));
}

export function clampDocumentPage(page: number, totalItems: number): number {
  const normalized = Number.isFinite(page) ? Math.trunc(page) : 1;
  return Math.min(Math.max(1, normalized), documentTotalPages(totalItems));
}

export function documentPageItems<T>(items: readonly T[], page: number): T[] {
  const currentPage = clampDocumentPage(page, items.length);
  const start = (currentPage - 1) * DOC_PAGE_SIZE;
  return items.slice(start, start + DOC_PAGE_SIZE);
}

export function pustakaCollectionLd() {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Pustaka & Media INTI Kepri",
    url: `${SITE_URL}/pustaka/`,
    isPartOf: { "@type": "WebSite", url: `${SITE_URL}/` },
  };
}

export function pustakaVideoListLd(videos: readonly VideoItem[]) {
  if (videos.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: videos.map((video, index) => ({
      "@type": "ListItem",
      position: index + 1,
      item: {
        "@type": "VideoObject",
        name: video.title,
        description: video.description || video.title,
        thumbnailUrl: `https://img.youtube.com/vi/${video.youtube_id}/hqdefault.jpg`,
        uploadDate: video.date,
        embedUrl: `https://www.youtube.com/embed/${video.youtube_id}`,
      },
    })),
  };
}
