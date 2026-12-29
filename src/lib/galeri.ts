import type { GalleryPhoto } from "@/types";

export const GALERI_PAGE_SIZE = 12;

export function galeriTotalPages(totalItems: number): number {
  return Math.max(1, Math.ceil(Math.max(0, totalItems) / GALERI_PAGE_SIZE));
}

export function clampGaleriPage(page: number, totalItems: number): number {
  const normalized = Number.isFinite(page) ? Math.trunc(page) : 1;
  return Math.min(Math.max(1, normalized), galeriTotalPages(totalItems));
}

export function galeriPageItems<T>(items: readonly T[], page: number): T[] {
  const currentPage = clampGaleriPage(page, items.length);
  const start = (currentPage - 1) * GALERI_PAGE_SIZE;
  return items.slice(start, start + GALERI_PAGE_SIZE);
}

export function stepGaleriLightbox(
  index: number,
  direction: 1 | -1,
  length: number,
): number {
  if (length <= 0) return 0;
  return (index + direction + length) % length;
}

function stringValue(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

export function parseGalleryPhotos(value: unknown): GalleryPhoto[] | null {
  if (!Array.isArray(value)) return null;
  const photos: GalleryPhoto[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const record = raw as Record<string, unknown>;
    const title = stringValue(record.title);
    const image = stringValue(record.image);
    if (!title || !image) continue;
    photos.push({ title, image });
  }
  return photos;
}
