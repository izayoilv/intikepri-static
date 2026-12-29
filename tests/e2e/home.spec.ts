import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { expect, test } from "@playwright/test";

const DATA_DIR = path.resolve(import.meta.dirname, "../../src/data");

interface GalleryItem {
  title?: string;
  image?: string;
}

interface NewsItem {
  title?: string;
  slug?: string;
  image?: string;
}

interface BusinessItem {
  name?: string;
  image?: string;
  banner?: string;
  sort_order?: number;
}

interface AgendaItem {
  slug: string;
  title: string;
  date: string;
  end_date?: string | null;
  start_time?: string;
  end_time?: string | null;
}

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

function wibMs(date: string, time?: string | null, endOfDay = false): number {
  const [y, m, d] = date.split("-").map(Number);
  if (time) {
    const [hh, mm] = time.split(":").map(Number);
    return Date.UTC(y, m - 1, d, hh || 0, mm || 0) - WIB_OFFSET_MS;
  }
  return endOfDay
    ? Date.UTC(y, m - 1, d, 23, 59, 59) - WIB_OFFSET_MS
    : Date.UTC(y, m - 1, d) - WIB_OFFSET_MS;
}

function agendaStartMs(item: AgendaItem): number {
  return wibMs(item.date, item.start_time || null);
}

function agendaEndMs(item: AgendaItem): number {
  return wibMs(item.end_date || item.date, item.end_time || null, true);
}

function isAgendaVisible(item: AgendaItem, nowMs: number): boolean {
  return nowMs <= agendaEndMs(item);
}

function sortAgenda(items: AgendaItem[]): AgendaItem[] {
  return [...items].sort((a, b) => agendaStartMs(a) - agendaStartMs(b));
}

function readData<T>(name: string): T[] {
  const file = path.join(DATA_DIR, `${name}.json`);
  if (!existsSync(file)) return [];
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

const isR2 = (url: string | undefined): boolean =>
  Boolean(url?.startsWith("https://s3.intikepri.com/assets/"));

const galleryData = readData<GalleryItem>("gallery");
const newsData = readData<NewsItem>("news");
const businessData = readData<BusinessItem>("business");
const agendaData = readData<AgendaItem>("agenda");
const hasR2Images =
  galleryData.some((item) => isR2(item.image)) ||
  newsData.some((item) => isR2(item.image)) ||
  businessData.some((item) => isR2(item.banner || item.image));

test.describe("home page", () => {
  test("renders title, hero, navbar, and footer CTA", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const response = await page.goto("/");

    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(
      "INTI Kepri | Perhimpunan Indonesia Tionghoa Provinsi Kepulauan Riau",
    );
    const h1 = page.getByRole("heading", { level: 1 });
    await expect(h1).toBeVisible();
    await expect(h1).toContainText("Perhimpunan Indonesia Tionghoa");
    await expect(h1).toContainText("Tulus memberi");
    await expect(h1).toContainText("ikhlas mengabdi");

    const hero = page.locator("[data-hero]");
    await expect(hero).toBeVisible();
    await expect(hero.locator(".mosaic")).toHaveCount(1);
    await expect(
      hero.getByRole("link", { name: "Kenali INTI Kepri" }),
    ).toHaveAttribute("href", "/tentang-kami/");
    await expect(
      hero.getByRole("link", { name: "Cara Bergabung" }),
    ).toHaveAttribute("href", "/bergabung/");

    const mainNav = page.getByRole("navigation", { name: "Navigasi utama" });
    await expect(mainNav).toBeVisible();
    await expect(
      mainNav.getByRole("link", { name: "Beranda" }),
    ).toHaveAttribute("aria-current", "page");
    expect(await mainNav.getByRole("link").count()).toBeGreaterThanOrEqual(7);

    const cta = page.locator("#bergabung");
    await expect(cta).toBeVisible();
    await expect(
      cta.getByRole("heading", { name: /Bergabung bersama INTI Kepri/ }),
    ).toBeVisible();
    await expect(
      cta.getByRole("link", { name: "Cara Bergabung" }),
    ).toHaveAttribute("href", "/bergabung/");

    const footer = page.getByRole("contentinfo");
    await expect(footer).toBeVisible();
    await expect(
      footer.getByRole("link", { name: "Tentang Kami" }),
    ).toHaveAttribute("href", "/tentang-kami/");
    await expect(
      footer.getByRole("link", { name: "Cara Bergabung" }),
    ).toHaveAttribute("href", "/bergabung/");
    await expect(footer).toContainText(
      "Perhimpunan Indonesia Tionghoa Provinsi Kepulauan Riau",
    );
    expect(errors).toEqual([]);
  });

  test("organization JSON-LD parses with expected fields", async ({ page }) => {
    await page.goto("/");
    const blocks = await page
      .locator('script[type="application/ld+json"]')
      .allTextContents();
    expect(blocks.length).toBeGreaterThan(0);

    const parsed = blocks.map((block) => {
      expect(() => JSON.parse(block)).not.toThrow();
      return JSON.parse(block) as Record<string, unknown>;
    });
    const organization = parsed.find(
      (item) => item["@type"] === "Organization",
    );
    expect(organization).toBeTruthy();
    expect(organization?.["@context"]).toBe("https://schema.org");
    expect(organization?.name).toBe(
      "Perhimpunan Indonesia Tionghoa Provinsi Kepulauan Riau",
    );
    expect(organization?.alternateName).toBe("INTI Kepri");
    expect(organization?.url).toBe("https://intikepri.com/");
    expect(organization?.logo).toBe(
      "https://intikepri.com/images/Logo-INTI-512.png",
    );
    expect(organization?.email).toBe("perhimpunanintikepri@gmail.com");
    expect(organization?.areaServed).toBe("Kepulauan Riau");
    expect(organization?.sameAs).toEqual([
      "https://www.facebook.com/groups/perhimpunanintikepri/",
      "https://www.instagram.com/inti.kepri/",
    ]);
    const address = organization?.address as Record<string, unknown>;
    expect(address?.["@type"]).toBe("PostalAddress");
    expect(address?.addressLocality).toBe("Kota Batam");
    expect(address?.postalCode).toBe("29432");
    expect(address?.addressCountry).toBe("ID");
  });

  test("sections render news, agenda, bidang, and directory data", async ({
    page,
  }) => {
    await page.goto("/");

    await expect(page.locator("#tentang")).toBeVisible();
    await expect(page.locator("#bidang")).toBeVisible();
    await expect(page.locator("#jaringan")).toBeVisible();
    await expect(
      page.getByText("Tulus memberi, ikhlas mengabdi", { exact: true }).first(),
    ).toBeVisible();

    if (newsData.length > 0) {
      const featured = newsData[0];
      const newsSection = page.locator(".news-reveal").first();
      await expect(newsSection).toBeVisible();
      if (featured?.title) {
        await expect(page.getByText(featured.title).first()).toBeVisible();
      }
      if (featured?.slug) {
        await expect(
          page.locator(`main a[href="/berita/${featured.slug}/"]`).first(),
        ).toBeVisible();
      }
    }

    if (businessData.length > 0) {
      const directoryItems = [...businessData]
        .sort((a, b) => (a.sort_order ?? 999) - (b.sort_order ?? 999))
        .slice(0, 3);
      const directory = page.locator(".direktori-reveal").first();
      await expect(directory).toBeVisible();
      for (const business of directoryItems) {
        if (business.name) {
          await expect(page.getByText(business.name).first()).toBeVisible();
        }
      }
    }

    if (galleryData.length > 0) {
      await expect(page.locator("#galeri")).toBeVisible();
    }
  });

  test("bidang tabs update panel and support keyboard navigation", async ({
    page,
  }) => {
    await page.goto("/");
    const section = page.locator("#bidang");
    const tabs = section.getByRole("tab");
    expect(await tabs.count()).toBe(8);
    await expect(tabs.nth(0)).toHaveAttribute("aria-selected", "true");
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "false");

    await tabs.nth(1).click();
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
    await expect(tabs.nth(0)).toHaveAttribute("aria-selected", "false");
    await expect(tabs.nth(1)).toHaveAttribute("tabindex", "0");
    await expect(section.getByRole("tabpanel")).toContainText(
      "Bidang Humas & HLP",
    );
    await expect(section.getByRole("tabpanel")).toContainText("02");

    await page.mouse.move(0, 0);
    await tabs.nth(1).focus();
    await page.keyboard.press("ArrowDown");
    await expect(tabs.nth(2)).toBeFocused();
    await expect(tabs.nth(2)).toHaveAttribute("aria-selected", "true");
    await expect(section.getByRole("tabpanel")).toContainText(
      "Bidang Ekonomi & HLN",
    );

    await page.keyboard.press("End");
    await expect(tabs.nth(7)).toBeFocused();
    await expect(section.getByRole("tabpanel")).toContainText("Lain-Lain");

    await page.keyboard.press("Home");
    await expect(tabs.nth(0)).toBeFocused();
    await expect(section.getByRole("tabpanel")).toContainText("Bidang Sosial");
  });

  test("branch map selection updates panel, aria-pressed, and map zoom", async ({
    page,
  }) => {
    await page.goto("/");
    const section = page.locator("#jaringan");
    await expect(section).toBeVisible();

    const firstBranch = section.locator("ul button").first();
    await expect(firstBranch).toHaveAttribute("aria-pressed", "true");

    const batamButton = section
      .locator("ul button")
      .filter({ hasText: "INTI Kota Batam" });
    await batamButton.click();

    await expect(batamButton).toHaveAttribute("aria-pressed", "true");
    await expect(firstBranch).toHaveAttribute("aria-pressed", "false");
    await expect(section.locator("[data-jaringan-selected-name]")).toHaveText(
      "INTI Kota Batam",
    );
    await expect(section.locator('p[aria-live="polite"]')).toContainText(
      "Cabang terpilih: INTI Kota Batam",
    );
    await expect(section.locator('svg[role="img"]')).toHaveAttribute(
      "aria-label",
      /INTI Kota Batam/,
    );
    await expect(section.locator('path[data-region-id="batam"]')).toHaveClass(
      /fill-\[#C4282A\]/,
    );

    const zoom = section.locator("[data-jaringan-zoom]");
    await expect(zoom).not.toHaveAttribute("style", /scale\(1\)/);

    const reset = section.locator("[data-jaringan-reset]");
    await expect(reset).toBeVisible();
    await reset.click();
    await expect(firstBranch).toHaveAttribute("aria-pressed", "true");
    await expect(section.locator("[data-jaringan-selected-name]")).toHaveText(
      "INTI Provinsi Kepri",
    );
    await expect(reset).toBeHidden();
    await expect(zoom).toHaveAttribute("style", /scale\(1\)/);

    await section
      .locator('path[data-region-id="karimun"]')
      .dispatchEvent("click");
    await expect(section.locator("[data-jaringan-selected-name]")).toHaveText(
      "INTI Kab. Karimun",
    );
    await expect(
      section.locator("ul button").filter({ hasText: "INTI Kab. Karimun" }),
    ).toHaveAttribute("aria-pressed", "true");

    await page.setViewportSize({ width: 390, height: 844 });
    const mobileChip = section
      .locator("div.lg\\:hidden button")
      .filter({ hasText: "Kab. Natuna" });
    await mobileChip.click();
    await expect(mobileChip).toHaveAttribute("aria-pressed", "true");
    await expect(section.locator("[data-jaringan-selected-name]")).toHaveText(
      "INTI Kab. Natuna",
    );
  });

  test("gallery carousel arrows, dots, and swipe update the active slide", async ({
    page,
  }) => {
    test.skip(galleryData.length === 0, "No gallery data available");
    await page.goto("/");

    const carousel = page.locator('[aria-roledescription="carousel"]');
    await expect(carousel).toBeVisible();
    const slides = carousel.locator("[data-carousel-slide]");
    const slideCount = await slides.count();
    expect(slideCount).toBeGreaterThanOrEqual(1);

    const next = page.getByRole("button", { name: "Foto berikutnya" });
    const prev = page.getByRole("button", { name: "Foto sebelumnya" });
    const caption = page.locator("[data-carousel-caption]");
    const counter = page.locator("[data-carousel-counter]");
    const dots = page.locator("[data-carousel-dot]");
    await expect(dots).toHaveCount(slideCount);

    const activeSlide = () =>
      carousel.locator('[data-carousel-slide][aria-label^="Foto aktif:"]');
    const initialLabel = await activeSlide().getAttribute("aria-label");
    const initialCaption = await caption.innerText();
    await expect(counter).toContainText(
      `/ ${String(slideCount).padStart(2, "0")}`,
    );

    if (slideCount >= 2) {
      await next.click();
      await expect(activeSlide()).not.toHaveAttribute(
        "aria-label",
        initialLabel ?? "",
      );
      await expect(caption).not.toHaveText(initialCaption);

      await prev.click();
      await expect(activeSlide()).toHaveAttribute(
        "aria-label",
        initialLabel ?? "",
      );
      await expect(caption).toHaveText(initialCaption);

      const initialCurrent = Math.min(2, Math.max(slideCount - 1, 0));
      const targetIndex = (initialCurrent + 1) % slideCount;
      const targetTitle = galleryData[targetIndex]?.title ?? "";
      await dots.nth(targetIndex).click();
      await expect(activeSlide()).toHaveAttribute(
        "aria-label",
        `Foto aktif: ${targetTitle}`,
      );
      await expect(caption).toHaveText(targetTitle);
      await expect(counter).toContainText(
        `${String(targetIndex + 1).padStart(2, "0")} / ${String(slideCount).padStart(2, "0")}`,
      );

      if (slideCount >= 6) {
        const hiddenBefore = await carousel
          .locator('[data-carousel-slide][aria-hidden="true"]')
          .count();
        expect(hiddenBefore).toBeGreaterThan(0);
        await next.click();
        const hiddenAfter = await carousel
          .locator('[data-carousel-slide][aria-hidden="true"]')
          .count();
        expect(hiddenAfter).toBeGreaterThan(0);
      }
    } else {
      await next.click();
      await expect(activeSlide()).toHaveAttribute(
        "aria-label",
        initialLabel ?? "",
      );
      await expect(caption).toHaveText(initialCaption);
      await prev.click();
      await expect(activeSlide()).toHaveAttribute(
        "aria-label",
        initialLabel ?? "",
      );
    }

    const track = carousel;
    const box = await track.boundingBox();
    expect(box).toBeTruthy();
    if (box && slideCount >= 2) {
      const beforeSwipe = await activeSlide().getAttribute("aria-label");
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(
        box.x + box.width / 2 - 80,
        box.y + box.height / 2,
        {
          steps: 4,
        },
      );
      await page.mouse.up();
      await expect(activeSlide()).not.toHaveAttribute(
        "aria-label",
        beforeSwipe ?? "",
      );
    }
  });

  test("reveal content is visible without JavaScript and reveals on scroll", async ({
    browser,
    page,
  }) => {
    const noJsContext = await browser.newContext({ javaScriptEnabled: false });
    const noJsPage = await noJsContext.newPage();
    await noJsPage.goto("/");
    const mainText = await noJsPage.locator("main").innerText();
    expect(mainText.length).toBeGreaterThan(200);
    await expect(noJsPage.locator(".reveal-pending")).toHaveCount(0);
    for (const selector of [
      ".intro-reveal",
      ".news-reveal",
      ".direktori-reveal",
    ]) {
      const locator = noJsPage.locator(selector).first();
      if ((await locator.count()) === 0) continue;
      await expect(locator).toBeVisible();
      const opacity = await locator.evaluate(
        (element) => getComputedStyle(element).opacity,
      );
      expect(opacity).toBe("1");
    }
    await noJsContext.close();

    await page.goto("/");
    const target = page
      .locator(".direktori-reveal, .news-reveal, .agenda-reveal")
      .first();
    if ((await target.count()) === 0) return;
    await target.scrollIntoViewIfNeeded();
    await expect(target).toHaveClass(/is-revealed/, { timeout: 10_000 });
    await expect
      .poll(
        () => target.evaluate((element) => getComputedStyle(element).opacity),
        { timeout: 10_000 },
      )
      .toBe("1");
  });

  test("agenda section renders upcoming events or hides when empty", async ({
    page,
    browser,
  }) => {
    await page.goto("/");
    const visible = sortAgenda(
      agendaData.filter((item) => isAgendaVisible(item, Date.now())),
    ).slice(0, 3);
    const section = page.locator("[data-agenda-home]");

    if (visible.length === 0) {
      await expect(section).toHaveCount(0);
      await expect(
        page.getByRole("heading", { name: "Kegiatan Terdekat" }),
      ).toHaveCount(0);
    } else {
      await expect(section).toBeVisible();
      await expect(
        section.getByRole("heading", { name: "Kegiatan Terdekat" }),
      ).toBeVisible();
      const links = section.locator("[data-agenda-home-list] a");
      await expect(links).toHaveCount(visible.length);
      const hrefs = await links.evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute("href") ?? ""),
      );
      expect(hrefs).toEqual(visible.map((item) => `/agenda/${item.slug}/`));
      const payload = await section
        .locator("[data-agenda-home-data]")
        .textContent();
      const payloadItems = (
        JSON.parse(payload ?? "{}") as { items?: AgendaItem[] }
      ).items;
      expect(Array.isArray(payloadItems)).toBe(true);
      expect(payloadItems?.length ?? 0).toBeGreaterThanOrEqual(visible.length);
      for (const item of visible) {
        expect(payloadItems?.some((entry) => entry.slug === item.slug)).toBe(
          true,
        );
      }

      const noJsContext = await browser.newContext({
        javaScriptEnabled: false,
      });
      const noJsPage = await noJsContext.newPage();
      await noJsPage.goto("/");
      await expect(noJsPage.locator("[data-agenda-home]")).toBeVisible();
      await noJsContext.close();
    }
  });

  test("home agenda section is removed when all events have passed", async ({
    page,
  }) => {
    test.skip(agendaData.length === 0, "No agenda data available");
    const afterAll = Math.max(...agendaData.map(agendaEndMs)) + 60_000;
    await page.clock.install({ time: new Date(afterAll) });
    await page.goto("/");
    await expect(page.locator("[data-agenda-home]")).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "Kegiatan Terdekat" }),
    ).toHaveCount(0);
  });

  test("R2 images use responsive srcset and local images keep dimensions", async ({
    page,
  }) => {
    test.skip(!hasR2Images, "No R2 images in home data");
    await page.goto("/");

    const r2Images = page.locator(
      'main img[src^="https://s3.intikepri.com/assets/"]',
    );
    expect(await r2Images.count()).toBeGreaterThan(0);
    const r2Count = Math.min(await r2Images.count(), 5);
    for (let index = 0; index < r2Count; index += 1) {
      const image = r2Images.nth(index);
      const src = await image.getAttribute("src");
      expect(src).toMatch(/^https:\/\/s3\.intikepri\.com\/assets\//);
      const srcset = await image.getAttribute("srcset");
      expect(srcset).toContain(
        "https://s3.intikepri.com/cdn-cgi/image/width=320,quality=80,format=auto,fit=scale-down/assets/",
      );
      expect(srcset).toContain("1920w");
      const sizes = await image.getAttribute("sizes");
      expect(sizes).toBeTruthy();
    }

    const localImages = page.locator('main img[src^="/images/"]');
    expect(await localImages.count()).toBeGreaterThan(0);
    const localCount = Math.min(await localImages.count(), 4);
    for (let index = 0; index < localCount; index += 1) {
      const image = localImages.nth(index);
      await expect(image).not.toHaveAttribute("srcset", /.+/);
      expect(await image.getAttribute("width")).toMatch(/^\d+$/);
      expect(await image.getAttribute("height")).toMatch(/^\d+$/);
    }
  });
});
