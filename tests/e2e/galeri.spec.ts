import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { expect, type Page, test } from "@playwright/test";

const DATA_DIR = path.resolve(import.meta.dirname, "../../src/data");
const PAGE_SIZE = 12;
const SITE_URL = "https://intikepri.com";
const DESCRIPTION =
  "Dokumentasi kegiatan INTI Kepulauan Riau dalam foto: bakti sosial, pertemuan, perayaan budaya, dan program kemasyarakatan.";
const VISIBLE_DESCRIPTION =
  "Dokumentasi kegiatan INTI Kepulauan Riau: bakti sosial, pertemuan, perayaan budaya, dan momen kebersamaan komunitas.";

interface GalleryItem {
  title: string;
  image: string;
}

function readGallery(): GalleryItem[] {
  const file = path.join(DATA_DIR, "gallery.json");
  if (!existsSync(file)) return [];
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
    return Array.isArray(parsed) ? (parsed as GalleryItem[]) : [];
  } catch {
    return [];
  }
}

const galleryData = readGallery();
const totalPages = Math.max(1, Math.ceil(galleryData.length / PAGE_SIZE));
const firstPageCount = Math.min(PAGE_SIZE, galleryData.length);

function collectPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

const collectionPageLd = {
  "@context": "https://schema.org",
  "@type": "CollectionPage",
  name: "Galeri & Dokumentasi INTI Kepri",
  url: `${SITE_URL}/galeri/`,
  description: DESCRIPTION,
  isPartOf: { "@type": "WebSite", url: `${SITE_URL}/` },
};

async function expectR2SrcSet(image: ReturnType<Page["locator"]>) {
  await expect(image).toHaveAttribute(
    "srcset",
    /cdn-cgi\/image\/width=320,quality=80,format=auto,fit=scale-down/,
  );
  const srcset = (await image.getAttribute("srcset")) ?? "";
  for (const width of [320, 640, 960, 1280, 1920]) {
    expect(srcset).toContain(
      `width=${width},quality=80,format=auto,fit=scale-down`,
    );
  }
  await expect(image).toHaveAttribute(
    "sizes",
    "(max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw",
  );
}

test.describe("gallery page", () => {
  test("renders metadata, heading, CollectionPage JSON-LD, and grid", async ({
    page,
  }) => {
    const errors = collectPageErrors(page);
    const response = await page.goto("/galeri/");

    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle("Galeri & Dokumentasi | INTI Kepri");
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
      `${SITE_URL}/galeri/`,
    );
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      "content",
      "Galeri & Dokumentasi",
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
      `${SITE_URL}/galeri/`,
    );
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      `${SITE_URL}/images/og-image.jpg`,
    );
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
      "content",
      "summary_large_image",
    );

    const mainNav = page.getByRole("navigation", { name: "Navigasi utama" });
    await expect(mainNav).toBeVisible();
    await expect(mainNav.getByRole("link", { name: "Galeri" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(breadcrumb).toBeVisible();
    await expect(breadcrumb).toContainText("Galeri");

    await expect(
      page.getByRole("heading", { level: 1, name: "Galeri & Dokumentasi" }),
    ).toBeVisible();
    await expect(
      page.getByText("Galeri", { exact: true }).first(),
    ).toBeVisible();
    await expect(page.getByText(VISIBLE_DESCRIPTION)).toBeVisible();
    expect((await page.locator("main").innerText()).length).toBeGreaterThan(
      100,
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

    const triggers = page.locator("[data-galeri-trigger]");
    if (galleryData.length === 0) {
      await expect(
        page.getByText("Belum ada dokumentasi yang dipublikasikan."),
      ).toBeVisible();
      await expect(triggers).toHaveCount(0);
    } else {
      await expect(triggers).toHaveCount(firstPageCount);
      const first = galleryData[0]!;
      const firstTrigger = triggers.first();
      await expect(firstTrigger).toHaveAttribute(
        "aria-label",
        `Perbesar foto: ${first.title}`,
      );
      const image = firstTrigger.locator("img");
      await expect(image).toHaveAttribute("src", first.image);
      await expect(image).toHaveAttribute("alt", first.title);
      await expect(image).toHaveAttribute("loading", "lazy");
      await expect(image).toHaveAttribute("decoding", "async");
      if (first.image.startsWith("https://s3.intikepri.com/assets/")) {
        await expectR2SrcSet(image);
      } else {
        expect(await image.getAttribute("srcset")).toBeNull();
        expect(await image.getAttribute("sizes")).toBeNull();
      }
    }

    const prev = page.getByRole("button", { name: "Halaman sebelumnya" });
    const next = page.getByRole("button", { name: "Halaman berikutnya" });
    const pageCounter = page.locator("[data-galeri-page]");
    if (totalPages > 1) {
      await expect(prev).toBeVisible();
      await expect(next).toBeVisible();
      await expect(prev).toBeDisabled();
      await expect(next).toBeEnabled();
      await expect(pageCounter).toHaveText(`1 / ${totalPages}`);
    } else {
      await expect(prev).toHaveCount(0);
      await expect(next).toHaveCount(0);
      await expect(pageCounter).toHaveCount(0);
    }

    expect(errors).toEqual([]);
  });

  test("server-renders the initial page without JavaScript", async ({
    browser,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    const response = await page.goto("/galeri/");

    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { level: 1, name: "Galeri & Dokumentasi" }),
    ).toBeVisible();
    if (galleryData.length === 0) {
      await expect(
        page.getByText("Belum ada dokumentasi yang dipublikasikan."),
      ).toBeVisible();
      await expect(page.locator("[data-galeri-trigger]")).toHaveCount(0);
    } else {
      await expect(page.locator("[data-galeri-trigger]")).toHaveCount(
        firstPageCount,
      );
      await expect(
        page.locator("[data-galeri-trigger] img").first(),
      ).toHaveAttribute("src", galleryData[0]!.image);
    }
    if (totalPages > 1) {
      await expect(page.locator("[data-galeri-page]")).toHaveText(
        `1 / ${totalPages}`,
      );
    } else {
      await expect(page.locator("[data-galeri-page]")).toHaveCount(0);
    }
    await expect(page.locator("[data-galeri-lightbox]")).toBeHidden();

    await context.close();
  });

  test("pagination controls navigate gallery pages when needed", async ({
    page,
  }) => {
    await page.goto("/galeri/");
    const prev = page.getByRole("button", { name: "Halaman sebelumnya" });
    const next = page.getByRole("button", { name: "Halaman berikutnya" });
    const pageCounter = page.locator("[data-galeri-page]");

    if (totalPages === 1) {
      await expect(prev).toHaveCount(0);
      await expect(next).toHaveCount(0);
      await expect(pageCounter).toHaveCount(0);
      return;
    }

    await expect(pageCounter).toHaveText(`1 / ${totalPages}`);
    await expect(prev).toBeDisabled();
    await expect(next).toBeEnabled();
    await expect(page.locator("[data-galeri-trigger]")).toHaveCount(PAGE_SIZE);

    await next.click();
    await expect(pageCounter).toHaveText(`2 / ${totalPages}`);
    await expect(prev).toBeEnabled();
    if (totalPages === 2) await expect(next).toBeDisabled();
    const secondPageCount = Math.min(PAGE_SIZE, galleryData.length - PAGE_SIZE);
    const triggers = page.locator("[data-galeri-trigger]");
    await expect(triggers).toHaveCount(secondPageCount);
    const firstOnSecondPage = galleryData[PAGE_SIZE]!;
    await expect(triggers.first()).toHaveAttribute(
      "aria-label",
      `Perbesar foto: ${firstOnSecondPage.title}`,
    );
    await expect(triggers.first().locator("img")).toHaveAttribute(
      "src",
      firstOnSecondPage.image,
    );

    await prev.click();
    await expect(pageCounter).toHaveText(`1 / ${totalPages}`);
    await expect(prev).toBeDisabled();
    await expect(
      page.locator("[data-galeri-trigger]").first().locator("img"),
    ).toHaveAttribute("src", galleryData[0]!.image);
  });

  test("lightbox opens from a grid trigger, traps focus, and restores focus on close", async ({
    page,
  }) => {
    test.skip(galleryData.length === 0, "No gallery data available");
    const errors = collectPageErrors(page);
    await page.goto("/galeri/");
    const first = galleryData[0]!;
    const second = galleryData.length > 1 ? galleryData[1] : null;
    const targetIndex = second ? 1 : 0;
    const target = second ?? first;
    const trigger = page.locator("[data-galeri-trigger]").nth(targetIndex);

    await trigger.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute("aria-modal", "true");
    await expect(dialog).toHaveAttribute("aria-label", `Foto: ${target.title}`);

    const image = dialog.locator("img");
    await expect(image).toHaveAttribute("src", target.image);
    await expect(image).toHaveAttribute("alt", target.title);
    if (target.image.startsWith("https://s3.intikepri.com/assets/")) {
      await expect(image).toHaveAttribute(
        "srcset",
        /cdn-cgi\/image\/width=320,quality=80,format=auto,fit=scale-down/,
      );
      await expect(image).toHaveAttribute("sizes", /.+/);
    }
    await expect(dialog.locator("[data-galeri-lightbox-title]")).toHaveText(
      target.title,
    );
    await expect(dialog.locator("[data-galeri-lightbox-counter]")).toHaveText(
      `${targetIndex + 1} / ${firstPageCount}`,
    );
    await expect(
      dialog.getByRole("button", { name: "Tutup galeri" }),
    ).toBeVisible();

    expect(await page.evaluate(() => document.body.style.overflow)).toBe(
      "hidden",
    );

    for (let index = 0; index < 4; index += 1) {
      await page.keyboard.press("Tab");
      expect(
        await dialog.evaluate((node) => node.contains(document.activeElement)),
      ).toBe(true);
    }

    await dialog.getByRole("button", { name: "Tutup galeri" }).click();
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe("");
    expect(errors).toEqual([]);
  });

  test("lightbox navigates photos with buttons and arrow keys", async ({
    page,
  }) => {
    test.skip(firstPageCount < 2, "Need at least two photos in the first page");
    await page.goto("/galeri/");
    const first = galleryData[0]!;
    const second = galleryData[1]!;
    const lastOnPage = galleryData[firstPageCount - 1]!;
    const trigger = page.locator("[data-galeri-trigger]").first();

    await trigger.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const next = dialog.getByRole("button", { name: "Foto berikutnya" });
    const prev = dialog.getByRole("button", { name: "Foto sebelumnya" });
    await expect(next).toBeVisible();
    await expect(prev).toBeVisible();

    await next.click();
    await expect(dialog).toHaveAttribute("aria-label", `Foto: ${second.title}`);
    await expect(dialog.locator("img")).toHaveAttribute("src", second.image);
    await expect(dialog.locator("[data-galeri-lightbox-title]")).toHaveText(
      second.title,
    );
    await expect(dialog.locator("[data-galeri-lightbox-counter]")).toHaveText(
      `2 / ${firstPageCount}`,
    );

    await prev.click();
    await expect(dialog).toHaveAttribute("aria-label", `Foto: ${first.title}`);
    await expect(dialog.locator("img")).toHaveAttribute("src", first.image);
    await expect(dialog.locator("[data-galeri-lightbox-counter]")).toHaveText(
      `1 / ${firstPageCount}`,
    );

    await page.keyboard.press("ArrowRight");
    await expect(dialog).toHaveAttribute("aria-label", `Foto: ${second.title}`);
    await page.keyboard.press("ArrowLeft");
    await expect(dialog).toHaveAttribute("aria-label", `Foto: ${first.title}`);
    await page.keyboard.press("ArrowLeft");
    await expect(dialog).toHaveAttribute(
      "aria-label",
      `Foto: ${lastOnPage.title}`,
    );
    await expect(dialog.locator("img")).toHaveAttribute(
      "src",
      lastOnPage.image,
    );
    await expect(dialog.locator("[data-galeri-lightbox-counter]")).toHaveText(
      `${firstPageCount} / ${firstPageCount}`,
    );

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe("");
  });

  test("lightbox closes on backdrop click and restores body scroll", async ({
    page,
  }) => {
    test.skip(galleryData.length === 0, "No gallery data available");
    await page.goto("/galeri/");
    const trigger = page.locator("[data-galeri-trigger]").first();
    await trigger.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe(
      "hidden",
    );

    await dialog.click({ position: { x: 8, y: 8 } });
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe("");
  });

  test("empty state renders when gallery data is empty", async ({ page }) => {
    test.skip(
      galleryData.length > 0,
      "Gallery data is present; empty state uses temporary fixture verification",
    );
    await page.goto("/galeri/");
    await expect(
      page.getByText("Belum ada dokumentasi yang dipublikasikan."),
    ).toBeVisible();
    await expect(page.locator("[data-galeri-trigger]")).toHaveCount(0);
    await expect(page.locator("[data-galeri-pagination]")).toHaveCount(0);
    await expect(page.locator("[data-galeri-lightbox]")).toHaveCount(0);
  });
});
