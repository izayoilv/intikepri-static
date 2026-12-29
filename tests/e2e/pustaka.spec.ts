import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { expect, type Page, test } from "@playwright/test";

const DATA_DIR = path.resolve(import.meta.dirname, "../../src/data");
const DOC_PAGE_SIZE = 8;
const SITE_URL = "https://intikepri.com";
const DESCRIPTION =
  "Rekaman kegiatan dan dokumen resmi Perhimpunan Indonesia Tionghoa (INTI) Provinsi Kepulauan Riau: makalah, laporan, dan publikasi.";
const VISIBLE_DESCRIPTION =
  "Rekaman kegiatan dan dokumen resmi INTI Kepulauan Riau: makalah, laporan, dan publikasi yang bisa diakses publik.";
const MONTHS_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

interface RawVideo {
  title?: unknown;
  youtube_id?: unknown;
  description?: unknown;
  date?: unknown;
}

interface RawDocument {
  title?: unknown;
  description?: unknown;
  author?: unknown;
  date?: unknown;
  file_url?: unknown;
  file_bytes?: unknown;
  cover_url?: unknown;
  pages?: unknown;
}

interface VideoItem {
  title: string;
  youtube_id: string;
  description?: string;
  date: string;
}

interface DocumentItem {
  title: string;
  description?: string;
  author?: string;
  date: string;
  file_url: string;
  file_bytes?: number;
  cover_url?: string;
  pages?: number;
}

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);

function readJsonArray(name: string): unknown[] {
  const file = path.join(DATA_DIR, name);
  if (!existsSync(file)) return [];
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function isSafeYoutubeId(value: unknown): value is string {
  return typeof value === "string" && /^[\w-]{6,20}$/.test(value);
}

function safeDocumentUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/[\u0000-\u001F\u007F]/.test(trimmed) || trimmed.includes("\\")) {
    return null;
  }
  if (trimmed.startsWith("/")) {
    return trimmed.startsWith("//") ? null : trimmed;
  }
  try {
    const url = new URL(trimmed);
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

function normalizeVideos(raw: unknown[]): VideoItem[] {
  const videos: VideoItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const record = entry as RawVideo;
    const title = typeof record.title === "string" ? record.title : "";
    if (!title || !isSafeYoutubeId(record.youtube_id)) continue;
    const video: VideoItem = {
      title,
      youtube_id: record.youtube_id,
      date: typeof record.date === "string" ? record.date : "",
    };
    if (typeof record.description === "string") {
      video.description = record.description;
    }
    videos.push(video);
  }
  return videos;
}

function normalizeDocuments(raw: unknown[]): DocumentItem[] {
  const documents: DocumentItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const record = entry as RawDocument;
    const title = typeof record.title === "string" ? record.title : "";
    const fileUrl = safeDocumentUrl(record.file_url);
    if (!title || !fileUrl) continue;
    const document: DocumentItem = {
      title,
      date: typeof record.date === "string" ? record.date : "",
      file_url: fileUrl,
    };
    if (typeof record.description === "string") {
      document.description = record.description;
    }
    if (typeof record.author === "string") document.author = record.author;
    if (typeof record.file_bytes === "number") {
      document.file_bytes = record.file_bytes;
    }
    const coverUrl = safeDocumentUrl(record.cover_url);
    if (coverUrl) document.cover_url = coverUrl;
    if (typeof record.pages === "number") document.pages = record.pages;
    documents.push(document);
  }
  return documents;
}

const rawVideos = readJsonArray("video.json");
const rawDocuments = readJsonArray("document.json");
const videos = normalizeVideos(rawVideos);
const documents = normalizeDocuments(rawDocuments);
const totalDocPages = Math.max(1, Math.ceil(documents.length / DOC_PAGE_SIZE));
const firstDocPageCount = Math.min(DOC_PAGE_SIZE, documents.length);

function ytThumb(id: string, quality: "maxres" | "hq"): string {
  return `https://img.youtube.com/vi/${id}/${quality === "maxres" ? "maxresdefault" : "hqdefault"}.jpg`;
}

function formatDateID(raw: string): string {
  const [y, m, d] = (raw || "").slice(0, 10).split("-").map(Number);
  if (!y || !m || !d || !MONTHS_ID[m - 1]) return raw;
  return `${d} ${MONTHS_ID[m - 1]} ${y}`;
}

const collectionPageLd = {
  "@context": "https://schema.org",
  "@type": "CollectionPage",
  name: "Pustaka & Media INTI Kepri",
  url: `${SITE_URL}/pustaka/`,
  isPartOf: { "@type": "WebSite", url: `${SITE_URL}/` },
};

function expectedVideoListLd() {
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
        thumbnailUrl: ytThumb(video.youtube_id, "hq"),
        uploadDate: video.date,
        embedUrl: `https://www.youtube.com/embed/${video.youtube_id}`,
      },
    })),
  };
}

function collectPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

async function stubExternalMedia(page: Page) {
  await page.route("https://img.youtube.com/**", (route) =>
    route.fulfill({ status: 200, contentType: "image/png", body: TINY_PNG }),
  );
  await page.route("https://www.youtube-nocookie.com/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      body: "<!doctype html><html><body>stub</body></html>",
    }),
  );
}

test.describe("pustaka page", () => {
  test("renders metadata, heading, tabs, JSON-LD, and default video tab", async ({
    page,
  }) => {
    await stubExternalMedia(page);
    const errors = collectPageErrors(page);
    const response = await page.goto("/pustaka/");

    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle("Pustaka & Media | INTI Kepri");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      DESCRIPTION,
    );
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      "index, follow",
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      `${SITE_URL}/pustaka/`,
    );
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      "content",
      "Pustaka & Media",
    );
    await expect(
      page.locator('meta[property="og:description"]'),
    ).toHaveAttribute("content", DESCRIPTION);
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute(
      "content",
      "website",
    );
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
      "content",
      `${SITE_URL}/pustaka/`,
    );
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      `${SITE_URL}/images/og-image.jpg`,
    );
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
      "content",
      "summary_large_image",
    );
    await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute(
      "content",
      "Pustaka & Media",
    );
    await expect(
      page.locator('meta[name="twitter:description"]'),
    ).toHaveAttribute("content", DESCRIPTION);
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute(
      "content",
      `${SITE_URL}/images/og-image.jpg`,
    );

    const mainNav = page.getByRole("navigation", { name: "Navigasi utama" });
    await expect(mainNav).toBeVisible();
    await expect(
      mainNav.getByRole("link", { name: "Pustaka" }),
    ).toHaveAttribute("aria-current", "page");
    const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(breadcrumb).toBeVisible();
    await expect(breadcrumb).toContainText("Pustaka");

    await expect(
      page.getByRole("heading", { level: 1, name: "Pustaka & Media" }),
    ).toBeVisible();
    await expect(page.getByText(VISIBLE_DESCRIPTION)).toBeVisible();
    await expect(
      page.getByText("Pustaka", { exact: true }).first(),
    ).toBeVisible();

    const videoTab = page.locator('[data-pustaka-tab="video"]');
    const documentTab = page.locator('[data-pustaka-tab="dokumen"]');
    await expect(videoTab).toHaveAttribute("aria-pressed", "true");
    await expect(documentTab).toHaveAttribute("aria-pressed", "false");
    await expect(videoTab).toContainText("Video");
    await expect(documentTab).toContainText("Dokumen");
    await expect(videoTab.locator("[data-pustaka-count]")).toHaveText(
      `(${videos.length})`,
    );
    await expect(documentTab.locator("[data-pustaka-count]")).toHaveText(
      `(${documents.length})`,
    );
    await expect(page.locator("[data-pustaka-search]")).toHaveAttribute(
      "placeholder",
      "Cari video...",
    );

    const blocks = await page
      .locator('script[type="application/ld+json"]')
      .allTextContents();
    const parsed = blocks.map((block) => JSON.parse(block) as unknown);
    const collectionPage = parsed.find(
      (entry) =>
        Boolean(entry) &&
        typeof entry === "object" &&
        (entry as Record<string, unknown>)["@type"] === "CollectionPage",
    );
    expect(collectionPage).toEqual(collectionPageLd);
    const itemList = parsed.find(
      (entry) =>
        Boolean(entry) &&
        typeof entry === "object" &&
        (entry as Record<string, unknown>)["@type"] === "ItemList",
    );
    const expectedLd = expectedVideoListLd();
    if (expectedLd) expect(itemList).toEqual(expectedLd);
    else expect(itemList).toBeUndefined();
    const breadcrumbLd = parsed.find(
      (entry) =>
        Boolean(entry) &&
        typeof entry === "object" &&
        (entry as Record<string, unknown>)["@type"] === "BreadcrumbList",
    );
    expect(breadcrumbLd).toBeDefined();

    if (videos.length === 0) {
      await expect(
        page.getByText("Belum ada video yang dipublikasikan."),
      ).toBeVisible();
      await expect(page.locator("[data-pustaka-video-index]")).toHaveCount(0);
      await expect(page.locator("[data-pustaka-modal]")).toHaveCount(0);
    } else {
      const first = videos[0]!;
      const featured = page.locator('[data-pustaka-video-index="0"]');
      await expect(featured).toBeVisible();
      await expect(featured).toHaveAttribute(
        "aria-label",
        `Putar video: ${first.title}`,
      );
      await expect(featured).toContainText(first.title);
      const image = featured.locator("img");
      await expect(image).toHaveAttribute(
        "src",
        ytThumb(first.youtube_id, "maxres"),
      );
      await expect(image).toHaveAttribute("alt", first.title);
      await expect(image).toHaveAttribute("loading", "lazy");
      await expect(image).toHaveAttribute("decoding", "async");
      expect(await image.getAttribute("srcset")).toBeNull();
      await expect(featured.locator("time").first()).toHaveAttribute(
        "datetime",
        first.date,
      );
      await expect(featured.locator("time").first()).toHaveText(
        formatDateID(first.date),
      );
      await expect(page.locator("[data-pustaka-video-index]")).toHaveCount(
        videos.length,
      );
      await expect(page.locator("[data-pustaka-modal]")).toBeHidden();
    }

    expect(errors).toEqual([]);
  });

  test("server-renders the default video tab without JavaScript", async ({
    browser,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    const response = await page.goto("/pustaka/");

    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { level: 1, name: "Pustaka & Media" }),
    ).toBeVisible();
    await expect(page.locator('[data-pustaka-tab="video"]')).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.locator('[data-pustaka-tab="dokumen"]')).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    await expect(page.locator("[data-pustaka-search]")).toHaveAttribute(
      "placeholder",
      "Cari video...",
    );
    await expect(
      page.locator('[data-pustaka-tab="video"] [data-pustaka-count]'),
    ).toHaveText(`(${videos.length})`);
    await expect(
      page.locator('[data-pustaka-tab="dokumen"] [data-pustaka-count]'),
    ).toHaveText(`(${documents.length})`);

    if (videos.length === 0) {
      await expect(
        page.getByText("Belum ada video yang dipublikasikan."),
      ).toBeVisible();
      await expect(page.locator("[data-pustaka-video-index]")).toHaveCount(0);
    } else {
      const first = videos[0]!;
      const featured = page.locator('[data-pustaka-video-index="0"]');
      await expect(featured).toHaveAttribute(
        "aria-label",
        `Putar video: ${first.title}`,
      );
      await expect(featured.locator("img")).toHaveAttribute(
        "src",
        ytThumb(first.youtube_id, "maxres"),
      );
      if (videos.length > 1) {
        const second = videos[1]!;
        await expect(
          page.locator('[data-pustaka-video-index="1"] img'),
        ).toHaveAttribute("src", ytThumb(second.youtube_id, "hq"));
      }
      await expect(page.locator("[data-pustaka-video-index]")).toHaveCount(
        videos.length,
      );
      await expect(page.locator("[data-pustaka-modal]")).toBeHidden();
    }

    await context.close();
  });

  test("switches tabs to render safe document cards and pagination", async ({
    page,
  }) => {
    await stubExternalMedia(page);
    const errors = collectPageErrors(page);
    await page.goto("/pustaka/");

    const videoTab = page.locator('[data-pustaka-tab="video"]');
    const documentTab = page.locator('[data-pustaka-tab="dokumen"]');
    await documentTab.click();
    await expect(documentTab).toHaveAttribute("aria-pressed", "true");
    await expect(videoTab).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("[data-pustaka-search]")).toHaveAttribute(
      "placeholder",
      "Cari dokumen, penulis...",
    );

    const links = page.locator(
      "[data-pustaka-results] a[data-pustaka-document]",
    );
    if (documents.length === 0) {
      await expect(
        page.getByText("Belum ada dokumen yang dipublikasikan."),
      ).toBeVisible();
      await expect(links).toHaveCount(0);
      await expect(page.locator("[data-pustaka-pagination]")).toHaveCount(0);
    } else {
      await expect(links).toHaveCount(firstDocPageCount);
      const first = documents[0]!;
      const firstLink = links.first();
      await expect(firstLink).toHaveAttribute("href", first.file_url);
      await expect(firstLink).toHaveAttribute("target", "_blank");
      await expect(firstLink).toHaveAttribute("rel", "noopener noreferrer");
      await expect(firstLink).toContainText(first.title);
      if (first.author) await expect(firstLink).toContainText(first.author);
      if (first.description) {
        await expect(firstLink).toContainText(first.description);
      }
      await expect(firstLink).toContainText("Baca PDF");
      const time = firstLink.locator("time");
      await expect(time).toHaveAttribute("datetime", first.date);
      await expect(time).toHaveText(formatDateID(first.date));

      if (first.cover_url) {
        const cover = firstLink.locator("img");
        await expect(cover).toHaveAttribute("src", first.cover_url);
        await expect(cover).toHaveAttribute("alt", `Sampul ${first.title}`);
        await expect(cover).toHaveAttribute("width", "112");
        await expect(cover).toHaveAttribute("height", "149");
        if (first.cover_url.startsWith("https://s3.intikepri.com/assets/")) {
          const srcset = (await cover.getAttribute("srcset")) ?? "";
          for (const width of [320, 640, 960, 1280, 1920]) {
            expect(srcset).toContain(
              `width=${width},quality=80,format=auto,fit=scale-down`,
            );
          }
          await expect(cover).toHaveAttribute(
            "sizes",
            "(max-width: 640px) 96px, 112px",
          );
        } else {
          expect(await cover.getAttribute("srcset")).toBeNull();
        }
      } else {
        await expect(firstLink.locator("img")).toHaveCount(0);
        await expect(firstLink).toContainText("PDF");
      }

      const hrefs = await links.evaluateAll((anchors) =>
        anchors.map((anchor) => anchor.getAttribute("href") ?? ""),
      );
      for (const href of hrefs) {
        const siteRelative = href.startsWith("/") && !href.startsWith("//");
        expect(siteRelative || /^https?:\/\//i.test(href)).toBe(true);
        expect(href).not.toContain("\\");
      }

      const prev = page.getByRole("button", { name: "Halaman sebelumnya" });
      const next = page.getByRole("button", { name: "Halaman berikutnya" });
      const pageLabel = page.locator("[data-pustaka-page]");
      if (totalDocPages > 1) {
        await expect(pageLabel).toHaveText(`1 / ${totalDocPages}`);
        await expect(prev).toBeDisabled();
        await expect(next).toBeEnabled();
        await expect(links).toHaveCount(DOC_PAGE_SIZE);

        await next.click();
        await expect(pageLabel).toHaveText(`2 / ${totalDocPages}`);
        await expect(prev).toBeEnabled();
        const secondPageCount = Math.min(
          DOC_PAGE_SIZE,
          documents.length - DOC_PAGE_SIZE,
        );
        await expect(links).toHaveCount(secondPageCount);
        if (totalDocPages === 2) await expect(next).toBeDisabled();
        const firstOnSecond = documents[DOC_PAGE_SIZE]!;
        await expect(links.first()).toHaveAttribute(
          "href",
          firstOnSecond.file_url,
        );
        await expect(links.first()).toContainText(firstOnSecond.title);

        await prev.click();
        await expect(pageLabel).toHaveText(`1 / ${totalDocPages}`);
        await expect(prev).toBeDisabled();
        await expect(links.first()).toHaveAttribute("href", first.file_url);
      } else {
        await expect(prev).toHaveCount(0);
        await expect(next).toHaveCount(0);
        await expect(pageLabel).toHaveCount(0);
        await expect(page.locator("[data-pustaka-pagination]")).toHaveCount(0);
      }
    }

    await videoTab.click();
    await expect(videoTab).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("[data-pustaka-search]")).toHaveAttribute(
      "placeholder",
      "Cari video...",
    );
    if (videos.length > 0) {
      await expect(
        page.locator('[data-pustaka-video-index="0"]'),
      ).toBeVisible();
    } else {
      await expect(
        page.getByText("Belum ada video yang dipublikasikan."),
      ).toBeVisible();
    }

    expect(errors).toEqual([]);
  });

  test("unsafe document URLs and covers are filtered or dropped", async ({
    page,
  }) => {
    const unsafeDocuments = rawDocuments.filter(
      (entry): entry is RawDocument & { title: string } => {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
          return false;
        }
        const record = entry as RawDocument;
        return (
          typeof record.title === "string" &&
          record.title.length > 0 &&
          safeDocumentUrl(record.file_url) === null
        );
      },
    );
    const unsafeCoverDocuments = rawDocuments.filter(
      (entry): entry is RawDocument & { title: string } => {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
          return false;
        }
        const record = entry as RawDocument;
        return (
          typeof record.title === "string" &&
          record.title.length > 0 &&
          safeDocumentUrl(record.file_url) !== null &&
          safeDocumentUrl(record.cover_url) === null
        );
      },
    );
    test.skip(
      unsafeDocuments.length === 0 && unsafeCoverDocuments.length === 0,
      "No unsafe document fixture data",
    );
    await stubExternalMedia(page);
    await page.goto("/pustaka/");
    await page.locator('[data-pustaka-tab="dokumen"]').click();
    const results = page.locator("[data-pustaka-results]");
    const content = await results.innerText();
    for (const document of unsafeDocuments) {
      expect(content).not.toContain(String(document.title));
    }
    const html = await results.innerHTML();
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("data:text/html");
    expect(html).not.toContain("//evil.example");
    const hrefs = await results
      .locator("a[data-pustaka-document]")
      .evaluateAll((anchors) =>
        anchors.map((anchor) => anchor.getAttribute("href") ?? ""),
      );
    for (const href of hrefs) {
      const siteRelative = href.startsWith("/") && !href.startsWith("//");
      expect(siteRelative || /^https?:\/\//i.test(href)).toBe(true);
      expect(href).not.toContain("\\");
    }
    for (const document of unsafeCoverDocuments) {
      const index = documents.findIndex((d) => d.title === document.title);
      if (index < 0 || index >= firstDocPageCount) continue;
      const card = results
        .locator("a[data-pustaka-document]")
        .filter({ hasText: document.title })
        .first();
      await expect(card.locator("img")).toHaveCount(0);
      await expect(card).toContainText("PDF");
    }
  });

  test("search filters videos and documents", async ({ page }) => {
    await stubExternalMedia(page);
    const errors = collectPageErrors(page);
    await page.goto("/pustaka/");
    const search = page.locator("[data-pustaka-search]");

    if (videos.length > 0) {
      const target = videos[0]!;
      await search.fill(target.title);
      await expect(
        page.locator('[data-pustaka-video-index="0"]'),
      ).toHaveAttribute("aria-label", `Putar video: ${target.title}`);
      await search.fill("zzzz-tidak-ada-video");
      await expect(page.getByText("Tidak ada video yang cocok.")).toBeVisible();
      await expect(page.locator("[data-pustaka-video-index]")).toHaveCount(0);
      await search.fill("");
      await expect(page.locator("[data-pustaka-video-index]")).toHaveCount(
        videos.length,
      );
    }

    await page.locator('[data-pustaka-tab="dokumen"]').click();
    if (documents.length > 0) {
      const document = documents[0]!;
      const links = page.locator(
        "[data-pustaka-results] a[data-pustaka-document]",
      );
      await search.fill(document.title);
      await expect(
        links.filter({ hasText: document.title }).first(),
      ).toBeVisible();
      await search.fill("zzzz-tidak-ada-dokumen");
      await expect(
        page.getByText("Tidak ada dokumen yang cocok."),
      ).toBeVisible();
      await expect(links).toHaveCount(0);
      await expect(page.locator("[data-pustaka-pagination]")).toHaveCount(0);
      await search.fill("");
      await expect(links).toHaveCount(firstDocPageCount);
    }

    expect(errors).toEqual([]);
  });

  test("document pagination resets on tab switch and search", async ({
    page,
  }) => {
    await stubExternalMedia(page);
    await page.goto("/pustaka/");
    const videoTab = page.locator('[data-pustaka-tab="video"]');
    const documentTab = page.locator('[data-pustaka-tab="dokumen"]');
    const search = page.locator("[data-pustaka-search]");
    await documentTab.click();

    if (documents.length <= DOC_PAGE_SIZE) {
      await expect(page.locator("[data-pustaka-pagination]")).toHaveCount(0);
      return;
    }

    const next = page.getByRole("button", { name: "Halaman berikutnya" });
    const pageLabel = page.locator("[data-pustaka-page]");
    await next.click();
    await expect(pageLabel).toHaveText(`2 / ${totalDocPages}`);

    await videoTab.click();
    await documentTab.click();
    await expect(pageLabel).toHaveText(`1 / ${totalDocPages}`);
    await expect(
      page.locator("[data-pustaka-results] a[data-pustaka-document]").first(),
    ).toContainText(documents[0]!.title);

    await next.click();
    await expect(pageLabel).toHaveText(`2 / ${totalDocPages}`);
    await search.fill("zzzz-tidak-ada-dokumen");
    await expect(pageLabel).toHaveCount(0);
    await search.fill("");
    await expect(pageLabel).toHaveText(`1 / ${totalDocPages}`);
  });

  test("video modal embeds privacy host, traps focus, and restores focus", async ({
    page,
  }) => {
    test.skip(videos.length === 0, "No video data available");
    await stubExternalMedia(page);
    const errors = collectPageErrors(page);
    await page.goto("/pustaka/");

    const target = videos[0]!;
    const trigger = page.locator('[data-pustaka-video-index="0"]');
    await trigger.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute("aria-modal", "true");
    await expect(dialog).toHaveAttribute(
      "aria-label",
      `Putar video: ${target.title}`,
    );
    await expect(dialog.locator("[data-pustaka-modal-title]")).toHaveText(
      target.title,
    );

    const iframe = dialog.locator("iframe");
    const expectedEmbed = `https://www.youtube-nocookie.com/embed/${target.youtube_id}?autoplay=1&rel=0`;
    await expect(iframe).toHaveAttribute("src", expectedEmbed);
    await expect(iframe).toHaveAttribute("title", target.title);
    await expect(iframe).toHaveAttribute(
      "allow",
      "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture",
    );
    await expect(iframe).toHaveAttribute("allowfullscreen", "");
    const parsedSrc = new URL((await iframe.getAttribute("src")) ?? "");
    expect(parsedSrc.hostname).toBe("www.youtube-nocookie.com");
    expect(parsedSrc.pathname).toBe(`/embed/${target.youtube_id}`);
    expect(parsedSrc.searchParams.get("autoplay")).toBe("1");
    expect(parsedSrc.searchParams.get("rel")).toBe("0");

    expect(await iframe.getAttribute("tabindex")).toBeNull();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe(
      "hidden",
    );
    const close = dialog.getByRole("button", { name: "Tutup pemutar" });
    expect(
      await dialog.evaluate((node) => node.contains(document.activeElement)),
    ).toBe(true);
    await expect(close).toBeFocused();

    await page.keyboard.press("Tab");
    await expect(iframe).toBeFocused();
    await page.keyboard.press("Tab");
    expect(
      await dialog.evaluate((node) => node.contains(document.activeElement)),
    ).toBe(true);
    await expect(close).toBeFocused();

    await page.keyboard.press("Shift+Tab");
    await expect(iframe).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    expect(
      await dialog.evaluate((node) => node.contains(document.activeElement)),
    ).toBe(true);
    await expect(close).toBeFocused();

    for (let index = 0; index < 5; index += 1) {
      await page.keyboard.press("Tab");
      expect(
        await dialog.evaluate((node) => node.contains(document.activeElement)),
      ).toBe(true);
    }

    await page.evaluate(() => {
      const outside = document.querySelector<HTMLElement>(
        '[data-pustaka-tab="video"]',
      );
      outside?.focus();
    });
    await expect(close).toBeFocused();
    expect(
      await dialog.evaluate((node) => node.contains(document.activeElement)),
    ).toBe(true);

    await close.click();
    await expect(dialog).toBeHidden();
    await expect(page.locator("[data-pustaka-modal] iframe")).toHaveCount(0);
    await expect(trigger).toBeFocused();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe("");

    await trigger.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page.locator("[data-pustaka-modal] iframe")).toHaveCount(0);
    await expect(trigger).toBeFocused();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe("");

    await trigger.click();
    await expect(dialog).toBeVisible();
    await dialog.click({ position: { x: 8, y: 8 } });
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe("");

    await trigger.click();
    await expect(dialog).toBeVisible();
    await dialog
      .locator("[data-pustaka-modal-panel]")
      .click({ position: { x: 20, y: 20 } });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    if (videos.length > 1) {
      const second = videos[1]!;
      const secondTrigger = page.locator('[data-pustaka-video-index="1"]');
      await secondTrigger.click();
      await expect(dialog).toHaveAttribute(
        "aria-label",
        `Putar video: ${second.title}`,
      );
      await expect(dialog.locator("iframe")).toHaveAttribute(
        "src",
        `https://www.youtube-nocookie.com/embed/${second.youtube_id}?autoplay=1&rel=0`,
      );
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(secondTrigger).toBeFocused();
    }

    expect(errors).toEqual([]);
  });

  test("featured video thumbnail falls back from maxres to hq without looping", async ({
    page,
  }) => {
    test.skip(videos.length === 0, "No video data available");
    await stubExternalMedia(page);
    const errors = collectPageErrors(page);
    await page.goto("/pustaka/");

    const featuredThumb = page.locator('[data-pustaka-video-index="0"] img');
    await expect(featuredThumb).toHaveAttribute(
      "src",
      ytThumb(videos[0]!.youtube_id, "maxres"),
    );
    await featuredThumb.dispatchEvent("error");
    await expect(featuredThumb).toHaveAttribute(
      "src",
      ytThumb(videos[0]!.youtube_id, "hq"),
    );
    await featuredThumb.dispatchEvent("error");
    await expect(featuredThumb).toHaveAttribute(
      "src",
      ytThumb(videos[0]!.youtube_id, "hq"),
    );

    const gridThumbs = page.locator(
      '[data-pustaka-video-index]:not([data-pustaka-video-index="0"]) img',
    );
    await expect(gridThumbs).toHaveCount(Math.max(0, videos.length - 1));
    for (let index = 1; index < videos.length; index += 1) {
      const video = videos[index]!;
      const gridThumb = page.locator(
        `[data-pustaka-video-index="${index}"] img`,
      );
      await expect(gridThumb).toHaveAttribute(
        "src",
        ytThumb(video.youtube_id, "hq"),
      );
      await gridThumb.dispatchEvent("error");
      await expect(gridThumb).toHaveAttribute(
        "src",
        ytThumb(video.youtube_id, "hq"),
      );
    }
    expect(errors).toEqual([]);
  });

  test("empty states render when data is empty", async ({ page }) => {
    test.skip(
      videos.length > 0 && documents.length > 0,
      "Data present; empty states use temporary fixture verification",
    );
    await stubExternalMedia(page);
    await page.goto("/pustaka/");

    if (videos.length === 0) {
      await expect(
        page.getByText("Belum ada video yang dipublikasikan."),
      ).toBeVisible();
      await expect(page.locator("[data-pustaka-video-index]")).toHaveCount(0);
      await expect(page.locator("[data-pustaka-modal]")).toHaveCount(0);
    } else {
      await expect(
        page.locator('[data-pustaka-video-index="0"]'),
      ).toBeVisible();
    }

    await page.locator('[data-pustaka-tab="dokumen"]').click();
    if (documents.length === 0) {
      await expect(
        page.getByText("Belum ada dokumen yang dipublikasikan."),
      ).toBeVisible();
      await expect(
        page.locator("[data-pustaka-results] a[data-pustaka-document]"),
      ).toHaveCount(0);
      await expect(page.locator("[data-pustaka-pagination]")).toHaveCount(0);
    }
  });
});
