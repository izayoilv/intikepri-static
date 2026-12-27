import { describe, expect, it } from "bun:test";

import {
  newsArticleLd,
  newsDescription,
  toISODate,
} from "../../src/lib/news-detail";
import {
  ALL_FILTER,
  computeNewsList,
  createNewsSearch,
  pageHref,
} from "../../src/lib/news-list";
import { wrapArticleImages } from "../../src/lib/news-render";
import {
  isNewsPageNoindex,
  newsDetailPaths,
  newsPaginationPages,
  newsTotalPages,
} from "../../src/lib/news-routes";
import type { NewsSummary } from "../../src/types";

const TITLES = [
  "Bakti Sosial Batam",
  "Pelantikan Pengurus Baru",
  "Lomba Budaya Tionghoa",
  "Donor Darah Bersama",
  "Perayaan Imlek 2027",
  "Seminar Pendidikan",
  "Kunjungan Panti Asuhan",
  "Penghargaan Relawan",
];

function summary(
  index: number,
  overrides: Partial<NewsSummary> = {},
): NewsSummary {
  return {
    title: TITLES[(index - 1) % TITLES.length] ?? `Berita Kegiatan ${index}`,
    slug: `berita-${index}`,
    image: `https://s3.intikepri.com/assets/news/${index}.jpg`,
    location: index % 2 === 0 ? "Batam" : "Kepri",
    organization: index % 3 === 0 ? "PINTI" : "INTI",
    author: "Redaksi INTI Kepri",
    date: `2026-12-${String(index).padStart(2, "0")}`,
    excerpt: `Ringkasan berita ${index}`,
    ...overrides,
  };
}

describe("news list state", () => {
  const items = Array.from({ length: 8 }, (_, index) => summary(index + 1));

  it("paginates front page into lead, secondary, and rest", () => {
    const state = computeNewsList(items, {
      search: "",
      location: ALL_FILTER,
      organization: ALL_FILTER,
      page: 1,
    });

    expect(state.filtered).toHaveLength(8);
    expect(state.totalPages).toBe(2);
    expect(state.currentPage).toBe(1);
    expect(state.isFrontPage).toBe(true);
    expect(state.items.map((item) => item.slug)).toEqual([
      "berita-1",
      "berita-2",
      "berita-3",
      "berita-4",
      "berita-5",
      "berita-6",
    ]);
    expect(state.lead?.slug).toBe("berita-1");
    expect(state.secondary.map((item) => item.slug)).toEqual([
      "berita-2",
      "berita-3",
      "berita-4",
    ]);
    expect(state.rest.map((item) => item.slug)).toEqual([
      "berita-5",
      "berita-6",
    ]);
  });

  it("renders later pages as a flat list and clamps out-of-range pages", () => {
    const pageTwo = computeNewsList(items, {
      search: "",
      location: ALL_FILTER,
      organization: ALL_FILTER,
      page: 2,
    });
    expect(pageTwo.currentPage).toBe(2);
    expect(pageTwo.isFrontPage).toBe(false);
    expect(pageTwo.lead).toBeNull();
    expect(pageTwo.secondary).toEqual([]);
    expect(pageTwo.rest.map((item) => item.slug)).toEqual([
      "berita-7",
      "berita-8",
    ]);

    const clamped = computeNewsList(items, {
      search: "",
      location: ALL_FILTER,
      organization: ALL_FILTER,
      page: 99,
    });
    expect(clamped.currentPage).toBe(2);
    expect(clamped.rest).toHaveLength(2);
  });

  it("searches titles with Fuse and applies location and organization filters", () => {
    const fuse = createNewsSearch(items);
    const searched = computeNewsList(
      items,
      {
        search: "Donor Darah Bersama",
        location: ALL_FILTER,
        organization: ALL_FILTER,
        page: 1,
      },
      fuse,
    );
    expect(searched.filtered.map((item) => item.slug)).toEqual(["berita-4"]);
    expect(searched.lead).toBeNull();
    expect(searched.isFrontPage).toBe(false);
    expect(searched.secondary).toEqual([]);
    expect(searched.rest.map((item) => item.slug)).toEqual(["berita-4"]);

    const filtered = computeNewsList(items, {
      search: "",
      location: "Batam",
      organization: "PINTI",
      page: 1,
    });
    expect(filtered.filtered.map((item) => item.slug)).toEqual(["berita-6"]);
    expect(filtered.filtersActive).toBe(true);
    expect(filtered.lead).toBeNull();
    expect(filtered.rest.map((item) => item.slug)).toEqual(["berita-6"]);
  });

  it("handles empty results as an empty page", () => {
    const state = computeNewsList([], {
      search: "",
      location: ALL_FILTER,
      organization: ALL_FILTER,
      page: 1,
    });
    expect(state.filtered).toEqual([]);
    expect(state.items).toEqual([]);
    expect(state.totalPages).toBe(1);
    expect(state.currentPage).toBe(1);
    expect(state.lead).toBeNull();
    expect(state.rest).toEqual([]);
    expect(state.isFrontPage).toBe(true);
  });

  it("builds trailing-slash pagination hrefs", () => {
    expect(pageHref(1)).toBe("/berita/");
    expect(pageHref(0)).toBe("/berita/");
    expect(pageHref(2)).toBe("/berita/halaman/2/");
    expect(pageHref(12)).toBe("/berita/halaman/12/");
  });
});

describe("news routes", () => {
  it("computes total pages and generated archive pages", () => {
    expect(newsTotalPages(0)).toBe(1);
    expect(newsTotalPages(1)).toBe(1);
    expect(newsTotalPages(6)).toBe(1);
    expect(newsTotalPages(7)).toBe(2);
    expect(newsTotalPages(13)).toBe(3);
    expect(newsTotalPages(19)).toBe(4);

    expect(newsPaginationPages(0)).toEqual([2]);
    expect(newsPaginationPages(1)).toEqual([2]);
    expect(newsPaginationPages(6)).toEqual([2]);
    expect(newsPaginationPages(7)).toEqual([2]);
    expect(newsPaginationPages(13)).toEqual([2, 3]);
    expect(newsPaginationPages(19)).toEqual([2, 3, 4]);
  });

  it("marks archive pages beyond the data as noindex", () => {
    expect(isNewsPageNoindex(2, 1)).toBe(true);
    expect(isNewsPageNoindex(2, 2)).toBe(false);
    expect(isNewsPageNoindex(3, 2)).toBe(true);
  });

  it("uses a sentinel detail path when news is empty", () => {
    expect(newsDetailPaths([])).toEqual([{ slug: "belum-ada-berita" }]);
    expect(newsDetailPaths(["a", "b"])).toEqual([{ slug: "a" }, { slug: "b" }]);
  });
});

describe("news detail helpers", () => {
  it("formats ISO dates and ignores invalid dates", () => {
    expect(toISODate("2026-12-21")).toBe("2026-12-21T00:00:00.000Z");
    expect(toISODate("not-a-date")).toBeUndefined();
  });

  it("truncates metadata descriptions to 160 characters with an ellipsis", () => {
    const short = "Berita singkat";
    expect(
      newsDescription(
        JSON.stringify({
          type: "doc",
          content: [
            { type: "paragraph", content: [{ type: "text", text: short }] },
          ],
        }),
      ),
    ).toBe(short);

    const longText = "Kata ".repeat(60).trim();
    const raw = JSON.stringify({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: longText }] },
      ],
    });
    const description = newsDescription(raw);
    expect(description.length).toBeLessThanOrEqual(160);
    expect(description.endsWith("…")).toBe(true);
    expect(description).toBe(`${longText.slice(0, 157).trimEnd()}…`);
  });

  it("builds NewsArticle JSON-LD with the original image and publisher", () => {
    const news = {
      title: "Judul Berita",
      content: "[]",
      image: "https://s3.intikepri.com/assets/news/a.jpg",
      slug: "judul-berita",
      location: "Batam",
      organization: "INTI",
      author: "Redaksi INTI Kepri",
      date: "2026-12-21",
    };
    expect(newsArticleLd(news)).toEqual({
      "@context": "https://schema.org",
      "@type": "NewsArticle",
      headline: "Judul Berita",
      datePublished: "2026-12-21T00:00:00.000Z",
      dateModified: "2026-12-21T00:00:00.000Z",
      author: { "@type": "Person", name: "Redaksi INTI Kepri" },
      image: "https://s3.intikepri.com/assets/news/a.jpg",
      publisher: {
        "@type": "Organization",
        name: "INTI Kepri",
        logo: {
          "@type": "ImageObject",
          url: "https://intikepri.com/images/Logo-INTI-512.png",
        },
      },
      mainEntityOfPage: "https://intikepri.com/berita/judul-berita/",
    });

    const noImage = newsArticleLd({ ...news, image: "", date: "invalid" });
    expect(noImage).not.toHaveProperty("image");
    expect(noImage).not.toHaveProperty("datePublished");
    expect(noImage).not.toHaveProperty("dateModified");
  });
});

describe("article image wrapping", () => {
  it("wraps sanitized images with size classes and responsive srcset", () => {
    const html =
      '<p>Halo</p><img src="https://s3.intikepri.com/assets/news/a.jpg" alt="Foto &gt; dua" class="img-s" loading="lazy">';
    const output = wrapArticleImages(html);
    expect(output).toContain('<div class="article-img-wrap img-s">');
    expect(output).not.toContain("<p>Halo</p>\n");
    expect(output).toContain("Halo");
    expect(output).toContain(
      'src="https://s3.intikepri.com/assets/news/a.jpg"',
    );
    expect(output).toContain('alt="Foto &gt; dua"');
    expect(output).toContain('width="1280"');
    expect(output).toContain('height="720"');
    expect(output).toContain(
      "https://s3.intikepri.com/cdn-cgi/image/width=320,quality=80,format=auto,fit=scale-down/assets/news/a.jpg 320w",
    );
    expect(output).toContain("1920w");
    expect(output).toContain('sizes="(max-width: 896px) 100vw, 672px"');

    const medium = wrapArticleImages(
      '<img src="/images/local.jpg" alt="Lokal" class="img-m">',
    );
    expect(medium).toContain('<div class="article-img-wrap img-m">');
    expect(medium).toContain('src="/images/local.jpg"');
    expect(medium).not.toContain("cdn-cgi/image");
    expect(medium).not.toContain("srcset");
  });
});
