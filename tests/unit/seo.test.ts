import { describe, expect, it } from "bun:test";

import {
  buildPageMeta,
  DEFAULT_OG_IMAGE,
  SITE_NAME,
  SITE_URL,
} from "../../src/lib/seo";

describe("buildPageMeta", () => {
  it("appends the site suffix to standard page titles", () => {
    const meta = buildPageMeta({
      title: "Berita & Kegiatan",
      description: "Berita terbaru seputar kegiatan INTI Kepulauan Riau.",
      path: "/berita/",
    });

    expect(meta).toEqual({
      title: "Berita & Kegiatan",
      fullTitle: "Berita & Kegiatan | INTI Kepri",
      description: "Berita terbaru seputar kegiatan INTI Kepulauan Riau.",
      canonicalPath: "/berita/",
      image: "https://intikepri.com/images/og-image.jpg",
      imageAlt: DEFAULT_OG_IMAGE.alt,
      type: "website",
      noindex: false,
      robots: "index, follow",
    });
  });

  it("keeps the home absolute title without adding a second suffix", () => {
    const title =
      "INTI Kepri | Perhimpunan Indonesia Tionghoa Provinsi Kepulauan Riau";
    const meta = buildPageMeta({
      title,
      description: "Deskripsi",
      absoluteTitle: true,
      path: "/",
    });

    expect(meta.title).toBe(title);
    expect(meta.fullTitle).toBe(title);
    expect(meta.canonicalPath).toBe("/");
  });

  it("suffixes article titles that start with the site prefix", () => {
    const title = "INTI Kepri | Perkuat Informasi Digital";
    const meta = buildPageMeta({
      title,
      description: "Deskripsi",
      path: "/berita/perkuat-informasi-digital/",
      type: "article",
    });

    expect(meta.title).toBe(title);
    expect(meta.fullTitle).toBe(`${title} | INTI Kepri`);
  });

  it("does not treat article titles containing INTI Kepri as absolute", () => {
    const meta = buildPageMeta({
      title: "Perkuat Informasi Digital, INTI Kepri Resmi Luncurkan Situs Web",
      description: "Deskripsi",
      path: "/berita/perkuat/",
    });

    expect(meta.title).toBe(
      "Perkuat Informasi Digital, INTI Kepri Resmi Luncurkan Situs Web",
    );
    expect(meta.fullTitle).toBe(
      "Perkuat Informasi Digital, INTI Kepri Resmi Luncurkan Situs Web | INTI Kepri",
    );
  });

  it("normalizes canonical paths to exactly one trailing slash", () => {
    const base = { title: "Tentang Kami", description: "Deskripsi" };

    expect(
      buildPageMeta({ ...base, path: "/tentang-kami" }).canonicalPath,
    ).toBe("/tentang-kami/");
    expect(buildPageMeta({ ...base, path: "berita//" }).canonicalPath).toBe(
      "/berita/",
    );
    expect(
      buildPageMeta({ ...base, path: "/berita/?utm=1#bagian" }).canonicalPath,
    ).toBe("/berita/");
    expect(buildPageMeta({ ...base, path: "/" }).canonicalPath).toBe("/");
    expect(buildPageMeta({ ...base, path: "" }).canonicalPath).toBe("/");
  });

  it("uses a custom image with the page title as alt for articles", () => {
    const meta = buildPageMeta({
      title: "Artikel INTI Kepri",
      description: "Deskripsi",
      path: "/berita/artikel/",
      image: "https://s3.intikepri.com/assets/news/a.jpg",
      type: "article",
      publishedTime: "2026-12-21T00:00:00.000Z",
    });

    expect(meta.title).toBe("Artikel INTI Kepri");
    expect(meta.fullTitle).toBe("Artikel INTI Kepri | INTI Kepri");
    expect(meta.image).toBe("https://s3.intikepri.com/assets/news/a.jpg");
    expect(meta.imageAlt).toBe("Artikel INTI Kepri");
    expect(meta.type).toBe("article");
    expect(meta.publishedTime).toBe("2026-12-21T00:00:00.000Z");
  });

  it("resolves site-relative custom images against SITE_URL", () => {
    const meta = buildPageMeta({
      title: "Galeri",
      description: "Deskripsi",
      path: "/galeri/",
      image: "/images/custom.jpg",
    });

    expect(meta.image).toBe("https://intikepri.com/images/custom.jpg");
    expect(meta.imageAlt).toBe("Galeri");
  });

  it("falls back to the default OG image for null or empty images", () => {
    const base = {
      title: "Agenda",
      description: "Deskripsi",
      path: "/agenda/",
    };

    expect(buildPageMeta({ ...base, image: null }).image).toBe(
      `${SITE_URL}${DEFAULT_OG_IMAGE.url}`,
    );
    expect(buildPageMeta({ ...base, image: "" }).imageAlt).toBe(
      DEFAULT_OG_IMAGE.alt,
    );
  });

  it("marks noindex pages", () => {
    const meta = buildPageMeta({
      title: "Halaman tidak ditemukan",
      description: "Deskripsi",
      path: "/404/",
      noindex: true,
    });

    expect(meta.noindex).toBe(true);
    expect(meta.robots).toBe("noindex, follow");
    expect(meta.fullTitle).toBe("Halaman tidak ditemukan | INTI Kepri");
  });

  it("emits the index directive for indexable pages", () => {
    const meta = buildPageMeta({
      title: "Berita & Kegiatan",
      description: "Deskripsi",
      path: "/berita/",
      noindex: false,
    });

    expect(meta.robots).toBe("index, follow");
  });

  it("exports the site constants and default OG image", () => {
    expect(SITE_URL).toBe("https://intikepri.com");
    expect(SITE_NAME).toBe("INTI Kepri");
    expect(DEFAULT_OG_IMAGE).toEqual({
      url: "/images/og-image.jpg",
      width: 1200,
      height: 630,
      alt: "INTI Kepri — Perhimpunan Indonesia Tionghoa Provinsi Kepulauan Riau",
    });
  });
});
