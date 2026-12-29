import { describe, expect, it } from "bun:test";

import {
  clampGaleriPage,
  GALERI_PAGE_SIZE,
  galeriPageItems,
  galeriTotalPages,
  parseGalleryPhotos,
  stepGaleriLightbox,
} from "../../src/lib/galeri";

function photos(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    title: `Foto ${index + 1}`,
    image: `https://s3.intikepri.com/assets/gallery/${index + 1}.jpg`,
  }));
}

describe("gallery pagination state", () => {
  it("uses a page size of 12 and computes the number of pages", () => {
    expect(GALERI_PAGE_SIZE).toBe(12);
    expect(galeriTotalPages(0)).toBe(1);
    expect(galeriTotalPages(1)).toBe(1);
    expect(galeriTotalPages(12)).toBe(1);
    expect(galeriTotalPages(13)).toBe(2);
    expect(galeriTotalPages(24)).toBe(2);
    expect(galeriTotalPages(25)).toBe(3);
  });

  it("slices items by page and clamps invalid or out-of-range pages", () => {
    const items = photos(13);
    expect(galeriPageItems(items, 1).map((photo) => photo.title)).toEqual(
      Array.from({ length: 12 }, (_, index) => `Foto ${index + 1}`),
    );
    expect(galeriPageItems(items, 2).map((photo) => photo.title)).toEqual([
      "Foto 13",
    ]);
    expect(galeriPageItems(items, 0).map((photo) => photo.title)).toEqual(
      galeriPageItems(items, 1).map((photo) => photo.title),
    );
    expect(galeriPageItems(items, 99).map((photo) => photo.title)).toEqual([
      "Foto 13",
    ]);
    expect(galeriPageItems(items, Number.NaN)).toHaveLength(12);

    expect(clampGaleriPage(-5, 13)).toBe(1);
    expect(clampGaleriPage(2, 13)).toBe(2);
    expect(clampGaleriPage(99, 13)).toBe(2);
    expect(clampGaleriPage(Number.NaN, 13)).toBe(1);
    expect(galeriPageItems([], 1)).toEqual([]);
  });
});

describe("gallery lightbox state", () => {
  it("steps forward and backward with wrap-around", () => {
    expect(stepGaleriLightbox(0, 1, 3)).toBe(1);
    expect(stepGaleriLightbox(2, 1, 3)).toBe(0);
    expect(stepGaleriLightbox(0, -1, 3)).toBe(2);
    expect(stepGaleriLightbox(1, -1, 3)).toBe(0);
    expect(stepGaleriLightbox(0, 1, 1)).toBe(0);
    expect(stepGaleriLightbox(0, -1, 1)).toBe(0);
    expect(stepGaleriLightbox(0, 1, 0)).toBe(0);
  });
});

describe("parseGalleryPhotos", () => {
  it("keeps valid photo records and drops malformed entries", () => {
    expect(
      parseGalleryPhotos([
        { title: "Satu", image: "https://s3.intikepri.com/assets/1.jpg" },
        { title: 42, image: "/images/bad.jpg" },
        { title: "Tanpa gambar" },
        { image: "/images/tanpa-judul.jpg" },
        null,
        "invalid",
        { title: "Dua", image: "/images/2.jpg", extra: "ignored" },
      ]),
    ).toEqual([
      { title: "Satu", image: "https://s3.intikepri.com/assets/1.jpg" },
      { title: "Dua", image: "/images/2.jpg" },
    ]);
  });

  it("returns null for non-array payloads", () => {
    expect(parseGalleryPhotos(null)).toBeNull();
    expect(parseGalleryPhotos({ items: [] })).toBeNull();
    expect(parseGalleryPhotos("[]")).toBeNull();
    expect(parseGalleryPhotos([])).toEqual([]);
  });
});
