import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { expect, type Page, test } from "@playwright/test";

const DATA_DIR = path.resolve(import.meta.dirname, "../../src/data");
const PAGE_SIZE = 6;
const SITE_URL = "https://intikepri.com";
const DEFAULT_DESCRIPTION =
  "Perhimpunan Indonesia Tionghoa (INTI) Provinsi Kepulauan Riau - Tulus memberi, ikhlas mengabdi.";

interface NewsItem {
  title?: string;
  content?: string;
  image?: string;
  slug?: string;
  location?: string;
  organization?: string;
  author?: string;
  date?: string;
}

function readNews(): NewsItem[] {
  const file = path.join(DATA_DIR, "news.json");
  if (!existsSync(file)) return [];
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
    return Array.isArray(parsed) ? (parsed as NewsItem[]) : [];
  } catch {
    return [];
  }
}

const newsData = readNews();
const totalPages = Math.max(1, Math.ceil(newsData.length / PAGE_SIZE));

function newsText(raw: string | undefined): string {
  const content = raw ?? "";
  try {
    const parsed = JSON.parse(content) as {
      content?: Array<Record<string, unknown>>;
    };
    if (parsed && Array.isArray(parsed.content)) {
      const out: string[] = [];
      const walk = (node: Record<string, unknown>) => {
        if (node.type === "text" && typeof node.text === "string") {
          out.push(node.text);
          return;
        }
        const children = node.content;
        if (Array.isArray(children)) {
          for (const child of children) {
            if (child && typeof child === "object") {
              walk(child as Record<string, unknown>);
            }
          }
        }
        if (
          node.type === "paragraph" ||
          node.type === "heading" ||
          node.type === "codeBlock"
        ) {
          out.push("\n");
        }
      };
      for (const node of parsed.content) {
        if (node && typeof node === "object") walk(node);
      }
      return out.join("").replace(/\s+/g, " ").trim();
    }
  } catch {
    // Fall back to stripping HTML below.
  }
  return content
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function descriptionFor(item: NewsItem): string {
  const text = newsText(item.content);
  return text.length > 160 ? `${text.slice(0, 157).trimEnd()}…` : text;
}

function isoDate(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function absoluteImage(raw: string | undefined): string {
  if (!raw) return `${SITE_URL}/images/og-image.jpg`;
  if (/^https?:\/\//i.test(raw)) return raw;
  return new URL(raw, `${SITE_URL}/`).toString();
}

function collectPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

test.describe("news pages", () => {
  test("list renders metadata, heading, filters, and server-rendered results", async ({
    page,
  }) => {
    const errors = collectPageErrors(page);
    const response = await page.goto("/berita/");

    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle("Berita & Kegiatan | INTI Kepri");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      "Berita terbaru seputar kegiatan INTI Kepulauan Riau: bakti sosial, pertemuan, dan program kemasyarakatan.",
    );
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      "index, follow",
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      `${SITE_URL}/berita/`,
    );
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      "content",
      "Berita & Kegiatan",
    );
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute(
      "content",
      "website",
    );
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
      "content",
      `${SITE_URL}/berita/`,
    );
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      `${SITE_URL}/images/og-image.jpg`,
    );
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
      "content",
      "summary_large_image",
    );

    await expect(
      page.getByRole("heading", { level: 1, name: "Berita & Kegiatan" }),
    ).toBeVisible();

    const search = page.getByRole("textbox", { name: "Cari berita" });
    await expect(search).toBeVisible();
    await expect(search).toHaveAttribute("placeholder", "Cari berita...");
    await expect(search).toHaveValue("");

    const location = page.getByRole("combobox", { name: "Filter lokasi" });
    const organization = page.getByRole("combobox", {
      name: "Filter organisasi",
    });
    await expect(location).toBeVisible();
    await expect(organization).toBeVisible();
    await expect(location.locator("option").first()).toHaveText("Semua Lokasi");
    await expect(organization.locator("option").first()).toHaveText(
      "Semua Organisasi",
    );
    await expect(location).toHaveValue("Semua");
    await expect(organization).toHaveValue("Semua");

    const count = page.locator('main p[aria-live="polite"]');
    await expect(count).toHaveText(`${newsData.length} berita ditemukan`);

    if (newsData.length > 0) {
      const first = newsData[0];
      await expect(
        page.locator(`main a[href="/berita/${first.slug}/"]`).first(),
      ).toBeVisible();
      if (first.title) {
        await expect(page.getByText(first.title).first()).toBeVisible();
      }
    } else {
      await expect(
        page.getByText("Tidak ada berita yang cocok."),
      ).toBeVisible();
    }

    if (totalPages <= 1) {
      await expect(
        page.getByRole("navigation", { name: "Navigasi halaman berita" }),
      ).toHaveCount(0);
    }

    expect(errors).toEqual([]);
  });

  test("list renders its initial page without JavaScript", async ({
    browser,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    const response = await page.goto("/berita/");

    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { level: 1, name: "Berita & Kegiatan" }),
    ).toBeVisible();
    await expect(
      page.getByRole("textbox", { name: "Cari berita" }),
    ).toBeVisible();
    await expect(page.locator('main p[aria-live="polite"]')).toHaveText(
      `${newsData.length} berita ditemukan`,
    );
    if (newsData.length > 0) {
      const first = newsData[0];
      await expect(
        page.locator(`main a[href="/berita/${first.slug}/"]`).first(),
      ).toBeVisible();
    } else {
      await expect(
        page.getByText("Tidak ada berita yang cocok."),
      ).toBeVisible();
    }
    await context.close();
  });

  test("pagination route 2 exists with expected metadata and canonical", async ({
    page,
  }) => {
    const response = await page.goto("/berita/halaman/2/");
    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(
      "Berita & Kegiatan — Halaman 2 | INTI Kepri",
    );
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      "Arsip berita kegiatan INTI Kepulauan Riau, halaman 2.",
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      `${SITE_URL}/berita/halaman/2/`,
    );
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      totalPages < 2 ? "noindex, follow" : "index, follow",
    );
    await expect(
      page.getByRole("heading", { level: 1, name: "Berita & Kegiatan" }),
    ).toBeVisible();
    await expect(
      page.getByRole("navigation", { name: "Breadcrumb" }),
    ).toContainText("Halaman 2");
    await expect(page.locator('main p[aria-live="polite"]')).toHaveText(
      `${newsData.length} berita ditemukan`,
    );

    if (newsData.length > PAGE_SIZE) {
      const pageTwo = newsData[PAGE_SIZE];
      await expect(
        page.locator(`main a[href="/berita/${pageTwo.slug}/"]`).first(),
      ).toBeVisible();
      const nav = page.getByRole("navigation", {
        name: "Navigasi halaman berita",
      });
      await expect(nav).toBeVisible();
      await expect(
        nav.getByRole("link", { name: "Halaman sebelumnya" }),
      ).toHaveAttribute("href", "/berita/");
      await expect(nav).toContainText(`Halaman 2 dari ${totalPages}`);
      if (totalPages > 2) {
        await expect(
          nav.getByRole("link", { name: "Halaman berikutnya" }),
        ).toHaveAttribute("href", "/berita/halaman/3/");
      }
    } else if (newsData.length > 0) {
      const first = newsData[0];
      await expect(
        page.locator(`main a[href="/berita/${first.slug}/"]`).first(),
      ).toBeVisible();
    } else {
      await expect(
        page.getByText("Tidak ada berita yang cocok."),
      ).toBeVisible();
    }
  });

  test("search and filters update results without navigating", async ({
    page,
  }) => {
    await page.goto("/berita/");
    await page.evaluate(() => {
      (window as unknown as { __newsMarker?: string }).__newsMarker = "kept";
    });

    const search = page.getByRole("textbox", { name: "Cari berita" });
    const location = page.getByRole("combobox", { name: "Filter lokasi" });
    const organization = page.getByRole("combobox", {
      name: "Filter organisasi",
    });
    const count = page.locator('main p[aria-live="polite"]');

    if (newsData.length > 0) {
      const first = newsData[0];
      const title = first.title ?? "";
      await search.fill(title);
      await expect(search).toHaveValue(title);
      const searchedCount = Number(
        ((await count.textContent()) ?? "").split(" ")[0],
      );
      expect(searchedCount).toBeGreaterThanOrEqual(1);
      if (newsData.length > 1) {
        expect(searchedCount).toBeLessThan(newsData.length);
      }
      await expect(
        page.locator(`main a[href="/berita/${first.slug}/"]`).first(),
      ).toBeVisible();

      await search.fill("");
      await expect(count).toHaveText(`${newsData.length} berita ditemukan`);

      const loc = first.location ?? "Semua";
      if (loc !== "Semua") {
        await location.selectOption(loc);
        const filteredCount = Number(
          ((await count.textContent()) ?? "").split(" ")[0],
        );
        expect(filteredCount).toBeGreaterThanOrEqual(1);
        expect(filteredCount).toBeLessThanOrEqual(newsData.length);
        await expect(
          page.locator(`main a[href="/berita/${first.slug}/"]`).first(),
        ).toBeVisible();
        await location.selectOption("Semua");
        await expect(count).toHaveText(`${newsData.length} berita ditemukan`);
      }

      const org = first.organization ?? "Semua";
      if (org !== "Semua") {
        await organization.selectOption(org);
        const filteredCount = Number(
          ((await count.textContent()) ?? "").split(" ")[0],
        );
        expect(filteredCount).toBeGreaterThanOrEqual(1);
        expect(filteredCount).toBeLessThanOrEqual(newsData.length);
        await expect(
          page.locator(`main a[href="/berita/${first.slug}/"]`).first(),
        ).toBeVisible();
        await organization.selectOption("Semua");
        await expect(count).toHaveText(`${newsData.length} berita ditemukan`);
      }
    }

    const noMatch = "zzzz-tidak-ada-berita-xyz";
    await search.fill(noMatch);
    await expect(search).toHaveValue(noMatch);
    await expect(count).toHaveText("0 berita ditemukan");
    await expect(page.getByText("Tidak ada berita yang cocok.")).toBeVisible();
    await expect(
      page.locator('main a[href^="/berita/"]:not([href="/berita/"])'),
    ).toHaveCount(0);

    await search.fill("");
    await expect(count).toHaveText(`${newsData.length} berita ditemukan`);

    expect(
      await page.evaluate(
        () =>
          (window as unknown as { __newsMarker?: string }).__newsMarker ?? null,
      ),
    ).toBe("kept");
  });

  test("pagination links work and filtered pagination uses accessible buttons", async ({
    page,
  }) => {
    await page.goto("/berita/");

    if (newsData.length > PAGE_SIZE) {
      const nav = page.getByRole("navigation", {
        name: "Navigasi halaman berita",
      });
      await expect(nav).toBeVisible();
      await expect(nav).toContainText(`Halaman 1 dari ${totalPages}`);
      const next = nav.getByRole("link", { name: "Halaman berikutnya" });
      await expect(next).toHaveAttribute("href", "/berita/halaman/2/");
      await next.click();
      await expect(page).toHaveURL(/\/berita\/halaman\/2\/$/);
    } else if (newsData.length === 0) {
      await expect(
        page.getByText("Tidak ada berita yang cocok."),
      ).toBeVisible();
    }

    await page.goto("/berita/");
    await page.evaluate(() => {
      (window as unknown as { __newsMarker?: string }).__newsMarker = "kept";
    });
    const search = page.getByRole("textbox", { name: "Cari berita" });
    await search.fill("a");
    const count = page.locator('main p[aria-live="polite"]');
    const filteredCount = Number(
      ((await count.textContent()) ?? "").split(" ")[0],
    );

    if (filteredCount > PAGE_SIZE) {
      const nav = page.getByRole("navigation", {
        name: "Navigasi halaman berita",
      });
      const prev = nav.getByRole("button", { name: "Halaman sebelumnya" });
      const next = nav.getByRole("button", { name: "Halaman berikutnya" });
      await expect(prev).toBeDisabled();
      await expect(next).toBeEnabled();
      await next.click();
      await expect(nav).toContainText("Halaman 2 dari");
      await expect(prev).toBeEnabled();
      expect(
        await page.evaluate(
          () =>
            (window as unknown as { __newsMarker?: string }).__newsMarker ??
            null,
        ),
      ).toBe("kept");
      expect(new URL(page.url()).pathname).toBe("/berita/");
    }
  });

  test("article detail renders metadata, NewsArticle JSON-LD, sanitized body, share and related links", async ({
    page,
  }) => {
    test.skip(newsData.length === 0, "No news data available");
    const first = newsData[0];
    const errors = collectPageErrors(page);
    const response = await page.goto(`/berita/${first.slug}/`);

    expect(response?.status()).toBe(200);
    const expectedTitle = `${first.title} | INTI Kepri`;
    await expect(page).toHaveTitle(expectedTitle);
    const title = await page.title();
    expect(title.split("| INTI Kepri")).toHaveLength(2);

    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      `${SITE_URL}/berita/${first.slug}/`,
    );
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      descriptionFor(first),
    );
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      "index, follow",
    );
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      "content",
      first.title ?? "",
    );
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute(
      "content",
      "article",
    );
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
      "content",
      `${SITE_URL}/berita/${first.slug}/`,
    );
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      absoluteImage(first.image),
    );
    const published = isoDate(first.date);
    if (published) {
      await expect(
        page.locator('meta[property="article:published_time"]'),
      ).toHaveAttribute("content", published);
    }

    const blocks = await page
      .locator('script[type="application/ld+json"]')
      .allTextContents();
    const parsed = blocks.map((block) => JSON.parse(block) as unknown);
    const articleLd = parsed.find(
      (item) =>
        Boolean(item) &&
        typeof item === "object" &&
        (item as Record<string, unknown>)["@type"] === "NewsArticle",
    ) as Record<string, unknown> | undefined;
    expect(articleLd).toBeTruthy();
    expect(articleLd?.["@context"]).toBe("https://schema.org");
    expect(articleLd?.headline).toBe(first.title);
    if (published) {
      expect(articleLd?.datePublished).toBe(published);
      expect(articleLd?.dateModified).toBe(published);
    }
    expect(articleLd?.author).toEqual({
      "@type": "Person",
      name: first.author,
    });
    if (first.image) {
      expect(articleLd?.image).toBe(absoluteImage(first.image));
    } else {
      expect(articleLd?.image).toBeUndefined();
    }
    expect(articleLd?.publisher).toEqual({
      "@type": "Organization",
      name: "INTI Kepri",
      logo: {
        "@type": "ImageObject",
        url: `${SITE_URL}/images/Logo-INTI-512.png`,
      },
    });
    expect(articleLd?.mainEntityOfPage).toBe(
      `${SITE_URL}/berita/${first.slug}/`,
    );

    const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(breadcrumb).toBeVisible();
    await expect(
      breadcrumb.getByRole("link", { name: "Berita" }),
    ).toHaveAttribute("href", "/berita/");
    await expect(breadcrumb.locator('[aria-current="page"]')).toHaveText(
      first.title ?? "",
    );

    const article = page.locator("article");
    await expect(article).toBeVisible();
    expect((await article.innerText()).trim().length).toBeGreaterThan(0);
    await expect(article.locator("script")).toHaveCount(0);
    await expect(article.locator('a[href^="javascript:"]')).toHaveCount(0);
    await expect(article.locator("[onerror], [onclick]")).toHaveCount(0);
    if ((first.content ?? "").includes('"type":"image"')) {
      await expect(
        article.locator(".article-img-wrap img").first(),
      ).toBeVisible();
    }

    const articleUrl = `${SITE_URL}/berita/${first.slug}/`;
    const encodedUrl = encodeURIComponent(articleUrl);
    const encodedTitle = encodeURIComponent(first.title ?? "");
    const baseShare = page.locator("main").first();
    await expect(
      baseShare.getByRole("link", { name: "Bagikan ke WhatsApp" }).first(),
    ).toHaveAttribute(
      "href",
      `https://wa.me/?text=${encodedTitle}%20${encodedUrl}`,
    );
    await expect(
      baseShare.getByRole("link", { name: "Bagikan ke Facebook" }).first(),
    ).toHaveAttribute(
      "href",
      `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
    );
    await expect(
      baseShare.getByRole("link", { name: "Bagikan ke X" }).first(),
    ).toHaveAttribute(
      "href",
      `https://twitter.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}`,
    );
    await expect(
      baseShare.getByRole("link", { name: "Bagikan via Email" }).first(),
    ).toHaveAttribute(
      "href",
      `mailto:?subject=${encodedTitle}&body=${encodedUrl}`,
    );

    const related = newsData
      .filter((item) => item.slug !== first.slug)
      .slice(0, 3);
    if (related.length > 0) {
      await expect(
        page.getByRole("heading", { name: "Berita Lainnya" }),
      ).toBeVisible();
      for (const rel of related) {
        await expect(
          page.locator(`main a[href="/berita/${rel.slug}/"]`).first(),
        ).toBeVisible();
      }
      await expect(
        page.getByRole("link", { name: /Lihat Semua/ }),
      ).toHaveAttribute("href", "/berita/");
    } else {
      await expect(
        page.getByRole("heading", { name: "Berita Lainnya" }),
      ).toHaveCount(0);
    }

    expect(errors).toEqual([]);
  });

  test("empty-data sentinel detail fallback renders noindex not-found state", async ({
    page,
  }) => {
    test.skip(
      newsData.length > 0,
      "Uses production data; sentinel covered by unit tests",
    );
    const response = await page.goto("/berita/belum-ada-berita/");

    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle("Berita tidak ditemukan | INTI Kepri");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      DEFAULT_DESCRIPTION,
    );
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      "noindex",
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
    await expect(
      page.getByRole("heading", { level: 1, name: "Berita tidak ditemukan" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Kembali ke daftar berita" }),
    ).toHaveAttribute("href", "/berita/");
    await expect(
      page.getByRole("navigation", { name: "Breadcrumb" }),
    ).toContainText("Tidak ditemukan");
  });
});
