import { describe, expect, it } from "bun:test";

import {
  buildSitemapEntries,
  buildSitemapXml,
  toSitemapDate,
} from "../../src/lib/sitemap";

const SITE = "https://intikepri.com";

const NEWS = [
  { slug: "berita-1", date: "2026-12-21" },
  { slug: "berita-2", date: "bukan-tanggal" },
  { slug: "berita-3", date: "" },
  { slug: "berita-4", date: "2026-11-05T10:30:00Z" },
  { slug: "berita-5", date: "2026-10-01" },
  { slug: "berita-6", date: "2026-09-01" },
  { slug: "berita-7", date: "2026-08-01" },
  { slug: "berita-8", date: "2026-07-01" },
];

const AGENDA = [
  { slug: "agenda-1", date: "2026-12-31" },
  { slug: "agenda-2", date: "nope" },
];

function locs(xml: string): string[] {
  return Array.from(xml.matchAll(/<loc>([^<]*)<\/loc>/g), (match) => match[1]);
}

describe("sitemap helpers", () => {
  it("matches the legacy sitemap header, order, and entry structure", () => {
    const xml = buildSitemapXml(NEWS, AGENDA);

    expect(
      xml.startsWith(
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n',
      ),
    ).toBe(true);
    expect(xml.endsWith("</urlset>\n")).toBe(true);
    expect(xml).not.toContain("\n  <url>");
    expect(locs(xml)).toEqual([
      `${SITE}/`,
      `${SITE}/tentang-kami/`,
      `${SITE}/berita/`,
      `${SITE}/berita/halaman/2/`,
      `${SITE}/agenda/`,
      `${SITE}/galeri/`,
      `${SITE}/direktori/`,
      `${SITE}/pustaka/`,
      `${SITE}/bergabung/`,
      ...NEWS.map((item) => `${SITE}/berita/${item.slug}/`),
      ...AGENDA.map((item) => `${SITE}/agenda/${item.slug}/`),
    ]);
    expect(xml).toContain(
      `<url>\n<loc>${SITE}/</loc>\n<changefreq>weekly</changefreq>\n<priority>1</priority>\n</url>`,
    );
    expect(xml).toContain(
      `<url>\n<loc>${SITE}/berita/halaman/2/</loc>\n<changefreq>weekly</changefreq>\n<priority>0.5</priority>\n</url>`,
    );
    expect(xml).toContain(
      `<url>\n<loc>${SITE}/berita/berita-1/</loc>\n<lastmod>2026-12-21T00:00:00.000Z</lastmod>\n<changefreq>yearly</changefreq>\n<priority>0.6</priority>\n</url>`,
    );
    expect(xml).toContain(
      `<url>\n<loc>${SITE}/berita/berita-2/</loc>\n<changefreq>yearly</changefreq>\n<priority>0.6</priority>\n</url>`,
    );
    expect(xml).toContain(
      `<url>\n<loc>${SITE}/berita/berita-4/</loc>\n<lastmod>2026-11-05T10:30:00.000Z</lastmod>\n<changefreq>yearly</changefreq>\n<priority>0.6</priority>\n</url>`,
    );
    expect(xml).toContain(
      `<url>\n<loc>${SITE}/agenda/agenda-1/</loc>\n<lastmod>2026-12-31T00:00:00.000Z</lastmod>\n<changefreq>monthly</changefreq>\n<priority>0.6</priority>\n</url>`,
    );
    expect(xml).toContain(
      `<url>\n<loc>${SITE}/agenda/agenda-2/</loc>\n<changefreq>monthly</changefreq>\n<priority>0.6</priority>\n</url>`,
    );
    expect((xml.match(/<url>/g) ?? []).length).toBe(
      9 + NEWS.length + AGENDA.length,
    );
    expect(xml).not.toContain("/berita/halaman/3/");
    expect(xml).not.toContain("belum-ada-berita");
    expect(xml).not.toContain("belum-ada-agenda");
  });

  it("omits pagination and content entries when data is empty", () => {
    const xml = buildSitemapXml([], []);

    expect(locs(xml)).toEqual([
      `${SITE}/`,
      `${SITE}/tentang-kami/`,
      `${SITE}/berita/`,
      `${SITE}/agenda/`,
      `${SITE}/galeri/`,
      `${SITE}/direktori/`,
      `${SITE}/pustaka/`,
      `${SITE}/bergabung/`,
    ]);
    expect(xml).not.toContain("<lastmod>");
    expect(xml).not.toContain("/berita/halaman/");
    expect(buildSitemapEntries([], []).length).toBe(8);
  });

  it("adds one pagination entry per extra news page", () => {
    const twelve = Array.from({ length: 12 }, (_, i) => ({
      slug: `n-${i + 1}`,
      date: "2026-01-01",
    }));
    const thirteen = [...twelve, { slug: "n-13", date: "2026-01-01" }];

    expect(buildSitemapEntries(twelve, []).map((entry) => entry.url)).toContain(
      `${SITE}/berita/halaman/2/`,
    );
    expect(
      buildSitemapEntries(twelve, []).map((entry) => entry.url),
    ).not.toContain(`${SITE}/berita/halaman/3/`);
    const pages = buildSitemapEntries(thirteen, [])
      .map((entry) => entry.url)
      .filter((url) => url.includes("/berita/halaman/"));
    expect(pages).toEqual([
      `${SITE}/berita/halaman/2/`,
      `${SITE}/berita/halaman/3/`,
    ]);
  });

  it("keeps lastModified ISO dates only for valid dates", () => {
    expect(toSitemapDate("2026-12-21")).toBe("2026-12-21T00:00:00.000Z");
    expect(toSitemapDate("2026-12-21T07:00:00+07:00")).toBe(
      "2026-12-21T00:00:00.000Z",
    );
    expect(toSitemapDate("bukan-tanggal")).toBeUndefined();
    expect(toSitemapDate("")).toBeUndefined();
    expect(toSitemapDate(undefined)).toBeUndefined();

    const entries = buildSitemapEntries(NEWS, AGENDA);
    expect(entries[9]).toEqual({
      url: `${SITE}/berita/berita-1/`,
      lastModified: "2026-12-21T00:00:00.000Z",
      changeFrequency: "yearly",
      priority: 0.6,
    });
    expect(entries[10]).toEqual({
      url: `${SITE}/berita/berita-2/`,
      changeFrequency: "yearly",
      priority: 0.6,
    });
  });

  it("escapes XML-sensitive characters in URLs", () => {
    const xml = buildSitemapXml([{ slug: "a&b<c>", date: "" }], []);

    expect(xml).toContain(`<loc>${SITE}/berita/a&amp;b&lt;c&gt;/</loc>`);
    expect(xml).not.toContain("a&b<c>");
  });
});
