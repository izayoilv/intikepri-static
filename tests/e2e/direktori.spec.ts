import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { expect, type Page, test } from "@playwright/test";

const DATA_DIR = path.resolve(import.meta.dirname, "../../src/data");
const DIST_DIR = path.resolve(import.meta.dirname, "../../dist");
const PAGE_SIZE = 6;
const SITE_URL = "https://intikepri.com";
const DESCRIPTION =
  "Direktori bisnis anggota dan komunitas INTI Kepulauan Riau: kuliner, jasa, retail, dan UMKM di Batam, Tanjungpinang, Karimun, dan seluruh Kepri.";
const VISIBLE_DESCRIPTION =
  "Usaha dan UMKM dari anggota serta komunitas INTI Kepulauan Riau. Dukung bisnis sesama anggota komunitas.";

interface RawBusiness {
  name: string;
  category: string;
  description: string;
  products_services?: string;
  internal_contact?: string;
  owner?: string;
  location: string;
  address?: string;
  contacts?: Record<string, string | string[] | undefined>;
  image?: string;
  banner?: string;
  photos?: string[];
  is_featured?: boolean;
  sort_order?: number;
  since?: string;
}

type RawContacts = NonNullable<RawBusiness["contacts"]>;

function contactValues(
  contacts: RawContacts | undefined,
  key: string,
): string[] {
  const value = contacts?.[key];
  if (typeof value === "string") return value.length > 0 ? [value] : [];
  if (!Array.isArray(value)) return [];
  return value.filter(
    (entry): entry is string => typeof entry === "string" && entry.length > 0,
  );
}

function firstContactValue(
  contacts: RawContacts | undefined,
  key: string,
): string | undefined {
  return contactValues(contacts, key)[0];
}

function readRawBusinesses(): RawBusiness[] {
  const file = path.join(DATA_DIR, "business.json");
  if (!existsSync(file)) return [];
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
    return Array.isArray(parsed) ? (parsed as RawBusiness[]) : [];
  } catch {
    return [];
  }
}

const rawBusinesses = readRawBusinesses();
const sortedBusinesses = [...rawBusinesses].sort(
  (a, b) => (a.sort_order ?? 999) - (b.sort_order ?? 999),
);
const categories = Array.from(
  new Set(rawBusinesses.map((item) => (item.category || "").trim())),
).sort((a, b) => a.localeCompare(b));
const locations = Array.from(
  new Set(
    rawBusinesses.map((item) => (item.location || "").trim()).filter(Boolean),
  ),
).sort((a, b) => a.localeCompare(b));
const totalPages = Math.max(1, Math.ceil(rawBusinesses.length / PAGE_SIZE));
const firstPageCount = Math.min(PAGE_SIZE, rawBusinesses.length);

function expectedItemListLd() {
  if (rawBusinesses.length === 0) return null;
  const safeHttp = (value: string | undefined): string | null => {
    if (!value) return null;
    try {
      const url = new URL(value.trim());
      return url.protocol === "http:" || url.protocol === "https:"
        ? url.toString()
        : null;
    } catch {
      return null;
    }
  };
  const absolute = (value: string) =>
    /^https?:\/\//i.test(value) ? value : `${SITE_URL}${value}`;
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Direktori Bisnis INTI Kepri",
    url: `${SITE_URL}/direktori/`,
    itemListElement: rawBusinesses.map((b, index) => {
      const image = b.banner || b.image;
      const website = safeHttp(firstContactValue(b.contacts, "website"));
      const phone = firstContactValue(b.contacts, "phone");
      return {
        "@type": "ListItem",
        position: index + 1,
        item: {
          "@type": "LocalBusiness",
          name: b.name,
          ...(b.description ? { description: b.description } : {}),
          ...(image ? { image: absolute(image) } : {}),
          ...(phone ? { telephone: phone } : {}),
          ...(website ? { url: website } : {}),
          address: {
            "@type": "PostalAddress",
            ...(b.address ? { streetAddress: b.address } : {}),
            addressLocality: b.location,
            addressRegion: "Kepulauan Riau",
            addressCountry: "ID",
          },
        },
      };
    }),
  };
}

function collectPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

function decodeMailto(href: string): URL {
  return new URL(href);
}

function textFilesUnder(dir: string): string[] {
  const files: string[] = [];
  if (!existsSync(dir)) return files;
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const stats = statSync(full);
    if (stats.isDirectory()) {
      files.push(...textFilesUnder(full));
    } else if (/\.(?:html|json|js|mjs|css|txt|xml|svg)$/i.test(entry)) {
      files.push(full);
    }
  }
  return files;
}

test.describe("business directory page", () => {
  test("renders metadata, heading, ItemList JSON-LD, and initial cards", async ({
    page,
  }) => {
    const errors = collectPageErrors(page);
    const response = await page.goto("/direktori/");

    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle("Direktori Bisnis | INTI Kepri");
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
      `${SITE_URL}/direktori/`,
    );
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      "content",
      "Direktori Bisnis",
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
      `${SITE_URL}/direktori/`,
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
      "Direktori Bisnis",
    );

    const mainNav = page.getByRole("navigation", { name: "Navigasi utama" });
    await expect(mainNav).toBeVisible();
    await expect(
      mainNav.getByRole("link", { name: "Direktori" }),
    ).toHaveAttribute("aria-current", "page");
    const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(breadcrumb).toBeVisible();
    await expect(breadcrumb).toContainText("Direktori Bisnis");

    await expect(
      page.getByRole("heading", { level: 1, name: "Direktori Bisnis" }),
    ).toBeVisible();
    await expect(
      page.getByText("Direktori", { exact: true }).first(),
    ).toBeVisible();
    await expect(page.getByText(VISIBLE_DESCRIPTION)).toBeVisible();

    const registerLink = page.getByRole("link", {
      name: "Daftarkan Bisnis Anda",
      exact: true,
    });
    await expect(registerLink).toBeVisible();
    const registerHref = (await registerLink.getAttribute("href")) ?? "";
    expect(registerHref.startsWith("mailto:")).toBe(true);
    expect(registerHref).toContain(
      "Produk%20%2F%20Jasa%20yang%20Ditawarkan%20*%3A",
    );
    const registerUrl = decodeMailto(registerHref);
    const registerBody = registerUrl.searchParams.get("body") ?? "";
    expect(registerBody).toContain("Produk / Jasa yang Ditawarkan *:");
    expect(registerBody).toContain("Nama Usaha *:");
    expect(registerBody).toContain(
      "Banner / foto utama (disarankan 1600×900 px, rasio 16:9",
    );
    expect(registerBody).toContain(
      "Foto Tambahan (disarankan 1200×900 px, rasio 4:3",
    );
    expect(registerBody).toContain(
      "Jaga objek utama di tengah agar tidak terpotong.",
    );
    expect(registerUrl.searchParams.get("subject")).toBe(
      "Pendaftaran Direktori Bisnis INTI Kepri",
    );

    const blocks = await page
      .locator('script[type="application/ld+json"]')
      .allTextContents();
    const parsed = blocks.map((block) => JSON.parse(block) as unknown);
    const expectedLd = expectedItemListLd();
    const itemList = parsed.find(
      (entry) =>
        Boolean(entry) &&
        typeof entry === "object" &&
        (entry as Record<string, unknown>)["@type"] === "ItemList",
    );
    if (expectedLd) expect(itemList).toEqual(expectedLd);
    else expect(itemList).toBeUndefined();
    const breadcrumbLd = parsed.find(
      (entry) =>
        Boolean(entry) &&
        typeof entry === "object" &&
        (entry as Record<string, unknown>)["@type"] === "BreadcrumbList",
    );
    expect(breadcrumbLd).toBeDefined();

    await expect(page.locator("[data-direktori-count]")).toHaveText(
      `${rawBusinesses.length} bisnis ditemukan`,
    );
    const cards = page.locator("[data-direktori-card]");
    if (rawBusinesses.length === 0) {
      await expect(
        page.getByText("Belum ada bisnis terdaftar. Jadilah yang pertama!"),
      ).toBeVisible();
      await expect(cards).toHaveCount(0);
    } else {
      await expect(cards).toHaveCount(firstPageCount);
      const first = sortedBusinesses[0]!;
      const firstCard = cards.first();
      await expect(firstCard).toHaveAttribute(
        "aria-label",
        `Lihat detail ${first.name}`,
      );
      await expect(
        firstCard.getByRole("heading", { level: 2, name: first.name }),
      ).toBeVisible();
      const photo = first.banner || first.image;
      const image = firstCard.locator("img").first();
      if (photo) {
        await expect(image).toHaveAttribute("src", photo);
        await expect(image).toHaveAttribute("alt", `Foto ${first.name}`);
        if (photo.startsWith("https://s3.intikepri.com/assets/")) {
          const srcset = (await image.getAttribute("srcset")) ?? "";
          for (const width of [320, 640, 960, 1280, 1920]) {
            expect(srcset).toContain(
              `width=${width},quality=80,format=auto,fit=scale-down`,
            );
          }
          await expect(image).toHaveAttribute(
            "sizes",
            "(max-width: 768px) 100vw, 256px",
          );
        } else {
          expect(await image.getAttribute("srcset")).toBeNull();
          expect(await image.getAttribute("sizes")).toBeNull();
        }
      } else {
        await expect(firstCard.locator("img")).toHaveCount(0);
      }
      if (first.products_services) {
        await expect(firstCard).toContainText(first.products_services);
      }
      if ((first.sort_order ?? 999) < 999) {
        await expect(firstCard).toContainText("Unggulan");
      } else {
        await expect(firstCard).not.toContainText("Unggulan");
      }
      expect(await page.content()).not.toContain("internal_contact");
    }

    expect(errors).toEqual([]);
  });

  test("server-renders the initial page without JavaScript", async ({
    browser,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    const response = await page.goto("/direktori/");

    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { level: 1, name: "Direktori Bisnis" }),
    ).toBeVisible();
    await expect(page.locator("[data-direktori-card]")).toHaveCount(
      firstPageCount,
    );
    await expect(page.locator("[data-direktori-count]")).toHaveText(
      `${rawBusinesses.length} bisnis ditemukan`,
    );
    if (totalPages > 1) {
      await expect(page.locator("[data-direktori-page]")).toHaveText(
        `1 / ${totalPages}`,
      );
    } else {
      await expect(page.locator("[data-direktori-pagination]")).toHaveCount(0);
    }
    if (rawBusinesses.length > 0) {
      await expect(page.locator("[data-direktori-modal]")).toBeHidden();
      const first = sortedBusinesses[0]!;
      if (first.products_services) {
        await expect(
          page.locator("[data-direktori-card]").first(),
        ).toContainText(first.products_services);
      }
    }

    await context.close();
  });

  test("search finds products_services and filters by category and location", async ({
    page,
  }) => {
    test.skip(rawBusinesses.length === 0, "No business data available");
    const errors = collectPageErrors(page);
    await page.goto("/direktori/");
    const search = page.getByRole("textbox", { name: "Cari bisnis" });
    const count = page.locator("[data-direktori-count]");
    const cards = page.locator("[data-direktori-card]");

    const withProducts = sortedBusinesses.find((item) =>
      Boolean(item.products_services),
    );
    if (withProducts?.products_services) {
      await search.fill(withProducts.products_services);
      await expect(
        cards.filter({ hasText: withProducts.name }).first(),
      ).toBeVisible();
      await expect(count).not.toHaveText("0 bisnis ditemukan");
      await search.fill("zzzz-tidak-ada-bisnis");
      await expect(
        page.getByText("Tidak ada bisnis yang cocok."),
      ).toBeVisible();
      await expect(count).toHaveText("0 bisnis ditemukan");
      await expect(cards).toHaveCount(0);
      await search.fill("");
      await expect(count).toHaveText(
        `${rawBusinesses.length} bisnis ditemukan`,
      );
      await expect(cards).toHaveCount(firstPageCount);
    }

    const categorySelect = page.getByRole("combobox", {
      name: "Filter kategori",
    });
    if (categories.length > 2) {
      await expect(categorySelect).toBeVisible();
      const targetCategory = categories[0]!;
      await categorySelect.selectOption(targetCategory);
      const expectedCount = rawBusinesses.filter(
        (item) => item.category.trim() === targetCategory,
      ).length;
      await expect(count).toHaveText(`${expectedCount} bisnis ditemukan`);
      await expect(cards.first()).toContainText(targetCategory);
      for (const card of await cards.all()) {
        await expect(card).toContainText(targetCategory);
      }
      await categorySelect.selectOption("Semua");
    } else {
      await expect(categorySelect).toHaveCount(0);
    }

    const locationSelect = page.getByRole("combobox", {
      name: "Filter lokasi",
    });
    if (locations.length > 2) {
      await expect(locationSelect).toBeVisible();
      const targetLocation = locations[0]!;
      await locationSelect.selectOption(targetLocation);
      const expectedCount = rawBusinesses.filter(
        (item) => item.location === targetLocation,
      ).length;
      await expect(count).toHaveText(`${expectedCount} bisnis ditemukan`);
      for (const card of await cards.all()) {
        await expect(card).toContainText(targetLocation);
      }
      await locationSelect.selectOption("Semua");
    } else {
      await expect(locationSelect).toHaveCount(0);
    }
    expect(errors).toEqual([]);
  });

  test("pagination shows six businesses per page and navigates", async ({
    page,
  }) => {
    await page.goto("/direktori/");
    const cards = page.locator("[data-direktori-card]");
    const prev = page.getByRole("button", { name: "Halaman sebelumnya" });
    const next = page.getByRole("button", { name: "Halaman berikutnya" });
    const pageLabel = page.locator("[data-direktori-page]");

    if (totalPages === 1) {
      await expect(prev).toHaveCount(0);
      await expect(next).toHaveCount(0);
      await expect(pageLabel).toHaveCount(0);
      await expect(cards).toHaveCount(firstPageCount);
      return;
    }

    await expect(pageLabel).toHaveText(`1 / ${totalPages}`);
    await expect(prev).toBeDisabled();
    await expect(next).toBeEnabled();
    await expect(cards).toHaveCount(PAGE_SIZE);

    await next.click();
    await expect(pageLabel).toHaveText(`2 / ${totalPages}`);
    await expect(prev).toBeEnabled();
    const secondPageCount = Math.min(
      PAGE_SIZE,
      rawBusinesses.length - PAGE_SIZE,
    );
    await expect(cards).toHaveCount(secondPageCount);
    if (totalPages === 2) await expect(next).toBeDisabled();
    const firstOnSecond = sortedBusinesses[PAGE_SIZE]!;
    await expect(cards.first()).toHaveAttribute(
      "aria-label",
      `Lihat detail ${firstOnSecond.name}`,
    );

    await prev.click();
    await expect(pageLabel).toHaveText(`1 / ${totalPages}`);
    await expect(prev).toBeDisabled();
    await expect(cards.first()).toHaveAttribute(
      "aria-label",
      `Lihat detail ${sortedBusinesses[0]!.name}`,
    );
  });

  test("detail modal shows products_services and handles focus, Escape, and backdrop", async ({
    page,
  }) => {
    test.skip(rawBusinesses.length === 0, "No business data available");
    const errors = collectPageErrors(page);
    await page.goto("/direktori/");
    const firstPage = sortedBusinesses.slice(0, firstPageCount);
    const target =
      firstPage.find((item) => Boolean(item.products_services)) ??
      firstPage[0]!;
    const card = page
      .locator("[data-direktori-card]")
      .filter({ hasText: target.name })
      .first();

    await card.locator("h2").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.locator("> div > div").first()).toHaveClass(
      /aspect-\[16\/9\]/,
    );
    await expect(dialog).toHaveAttribute("aria-modal", "true");
    await expect(dialog).toHaveAttribute(
      "aria-label",
      `Detail bisnis: ${target.name}`,
    );
    await expect(
      dialog.getByRole("heading", { level: 2, name: target.name }),
    ).toBeVisible();
    if (target.description) {
      await expect(dialog).toContainText(target.description);
    }
    if (target.products_services) {
      await expect(dialog).toContainText(target.products_services);
    }
    if (target.address) {
      await expect(dialog).toContainText(target.address);
    }
    if (target.owner) {
      await expect(dialog).toContainText(target.owner);
      if (target.since) {
        await expect(dialog).toContainText(`Berdiri ${target.since}`);
      }
    }

    const close = dialog.getByRole("button", { name: "Tutup detail" });
    await expect(close).toBeVisible();
    const focusInside = await dialog.evaluate((node) =>
      node.contains(document.activeElement),
    );
    expect(focusInside).toBe(true);
    for (let index = 0; index < 5; index += 1) {
      await page.keyboard.press("Tab");
      expect(
        await dialog.evaluate((node) => node.contains(document.activeElement)),
      ).toBe(true);
    }
    expect(await page.evaluate(() => document.body.style.overflow)).toBe(
      "hidden",
    );

    const hrefs = await dialog
      .locator("a")
      .evaluateAll((anchors) =>
        anchors.map((anchor) => anchor.getAttribute("href") ?? ""),
      );
    for (const href of hrefs) {
      expect(/^(?:https?:|mailto:|tel:)/.test(href)).toBe(true);
    }
    expect(hrefs.some((href) => href.startsWith("javascript:"))).toBe(false);
    const phones = contactValues(target.contacts, "phone");
    if (phones.length > 0) {
      await expect(dialog.locator('a[href^="tel:"]')).toHaveCount(
        phones.length,
      );
      const tel =
        (await dialog
          .locator('a[href^="tel:"]')
          .first()
          .getAttribute("href")) ?? "";
      expect(tel).toMatch(/^tel:\+?[0-9]+$/);
    } else {
      await expect(dialog.locator('a[href^="tel:"]')).toHaveCount(0);
    }
    const whatsapps = contactValues(target.contacts, "whatsapp");
    const expectedWhatsappLinks = whatsapps
      .map((value) => value.replace(/\D/g, "").replace(/^0/, "62"))
      .filter((digits) => digits.length > 0)
      .map((digits) => `https://wa.me/${digits}`)
      .sort();
    const actualWhatsappLinks = await dialog
      .locator('a[href^="https://wa.me/"]')
      .evaluateAll((anchors) =>
        anchors.map((anchor) => anchor.getAttribute("href") ?? "").sort(),
      );
    expect(actualWhatsappLinks).toEqual(expectedWhatsappLinks);
    const websites = contactValues(target.contacts, "website");
    const safeWebsiteCount = websites.filter((value) =>
      /^(?:https?:)\/\//i.test(value.trim()),
    ).length;
    await expect(dialog.locator('a:has-text("Kunjungi Website")')).toHaveCount(
      safeWebsiteCount,
    );
    if (
      firstContactValue(target.contacts, "shopee") === "javascript:alert(1)"
    ) {
      await expect(dialog.locator('a:has-text("Shopee")')).toHaveCount(0);
    }

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(card).toBeFocused();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe("");

    await card.click({ position: { x: 40, y: 40 } });
    await expect(dialog).toBeVisible();
    await close.click();
    await expect(dialog).toBeHidden();
    await expect(card).toBeFocused();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe("");

    await card.locator("h2").click();
    await expect(dialog).toBeVisible();
    await dialog.click({ position: { x: 8, y: 8 } });
    await expect(dialog).toBeHidden();
    await expect(card).toBeFocused();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe("");
    expect(errors).toEqual([]);
  });

  test("modal photos use original URLs with R2 srcset only", async ({
    page,
  }) => {
    test.skip(rawBusinesses.length === 0, "No business data available");
    await page.goto("/direktori/");
    const firstPage = sortedBusinesses.slice(0, firstPageCount);
    const target =
      firstPage.find(
        (item) => (item.photos?.length ?? 0) > 0 || Boolean(item.banner),
      ) ?? firstPage[0]!;
    const card = page
      .locator("[data-direktori-card]")
      .filter({ hasText: target.name })
      .first();
    await card.locator("h2").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    const photo = target.banner || target.image;
    if (!photo) return;
    const hero = dialog.locator("img").first();
    await expect(hero).toHaveAttribute("src", photo);
    await expect(hero).toHaveAttribute("alt", `Foto ${target.name}`);
    if (photo.startsWith("https://s3.intikepri.com/assets/")) {
      await expect(hero).toHaveAttribute(
        "srcset",
        /cdn-cgi\/image\/width=320,quality=80,format=auto,fit=scale-down/,
      );
    } else {
      expect(await hero.getAttribute("srcset")).toBeNull();
    }
    const firstPhoto = target.photos?.[0];
    if (firstPhoto) {
      const galleryPhoto = dialog
        .locator("[data-direktori-photos] img")
        .first();
      await expect(galleryPhoto).toHaveAttribute("src", firstPhoto);
      await expect(galleryPhoto).toHaveAttribute(
        "alt",
        `Foto ${target.name} 1`,
      );
      if (firstPhoto.startsWith("https://s3.intikepri.com/assets/")) {
        await expect(galleryPhoto).toHaveAttribute(
          "srcset",
          /cdn-cgi\/image\/width=320,quality=80,format=auto,fit=scale-down/,
        );
      }
    }
  });

  test("built output never contains internal_contact", async ({ request }) => {
    const response = await request.get("/direktori/");
    expect(response.status()).toBe(200);
    const html = await response.text();
    expect(html).not.toContain("internal_contact");

    for (const item of rawBusinesses) {
      if (typeof item.internal_contact === "string" && item.internal_contact) {
        expect(html).not.toContain(item.internal_contact);
      }
    }

    for (const file of textFilesUnder(DIST_DIR)) {
      const content = readFileSync(file, "utf8");
      expect(content, path.relative(DIST_DIR, file)).not.toContain(
        "internal_contact",
      );
    }
  });

  test("empty state renders when business data is empty", async ({ page }) => {
    test.skip(
      rawBusinesses.length > 0,
      "Business data is present; empty state uses temporary fixture verification",
    );
    await page.goto("/direktori/");
    await expect(
      page.getByText("Belum ada bisnis terdaftar. Jadilah yang pertama!"),
    ).toBeVisible();
    await expect(
      page.getByRole("link", {
        name: "Daftarkan bisnis Anda via email",
        exact: true,
      }),
    ).toBeVisible();
    await expect(page.locator("[data-direktori-card]")).toHaveCount(0);
    await expect(page.locator("[data-direktori-pagination]")).toHaveCount(0);
  });
});
