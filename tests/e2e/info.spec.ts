import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { expect, type Page, test } from "@playwright/test";

const DATA_DIR = path.resolve(import.meta.dirname, "../../src/data");
const NEWS_PAGE_SIZE = 6;
const SITE_URL = "https://intikepri.com";
const OG_IMAGE_ALT =
  "INTI Kepri — Perhimpunan Indonesia Tionghoa Provinsi Kepulauan Riau";

const ABOUT_DESCRIPTION =
  "Profil, sejarah, visi misi, kepengurusan, dan jaringan Perhimpunan INTI Provinsi Kepulauan Riau.";
const JOIN_DESCRIPTION =
  "Cara bergabung dan menghubungi Perhimpunan Indonesia Tionghoa (INTI) Provinsi Kepulauan Riau: kontak sekretariat, alamat kantor, dan jaringan cabang se-Kepri.";
const CONTACT_EMAIL = "perhimpunanintikepri@gmail.com";
const CONTACT_ADDRESS =
  "Ruko The Capitol Blok B No. 42, Superblok Imperium, Jl. Jend. Sudirman, Kel. Taman Baloi, Kec. Batam Kota, Kota Batam, Kepulauan Riau, Indonesia";
const JOIN_MESSAGE =
  "Halo INTI Kepri, saya ingin mengetahui cara bergabung.\n\nNama:\nDomisili (kota/kabupaten):\nNomor telepon:";

interface RawNews {
  slug?: unknown;
  date?: unknown;
}

interface RawAgenda {
  slug?: unknown;
  date?: unknown;
}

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

function readWhatsappNumber(): string {
  const source = readFileSync(
    path.resolve(import.meta.dirname, "../../src/lib/site.ts"),
    "utf8",
  );
  return /whatsapp:\s*"([^"]*)"/.exec(source)?.[1] ?? "";
}

async function expectBreadcrumbJsonLd(page: Page, label: string) {
  const blocks = await page
    .locator('script[type="application/ld+json"]')
    .allTextContents();
  expect(blocks).toHaveLength(1);
  const parsed: unknown = JSON.parse(blocks[0]);
  expect(parsed).toEqual({
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Beranda",
        item: `${SITE_URL}/`,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: label,
      },
    ],
  });
}

test.describe("info pages", () => {
  test("tentang-kami renders profile metadata, structured data, and branch map", async ({
    page,
  }) => {
    const response = await page.goto("/tentang-kami/");

    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle("Tentang Kami | INTI Kepri");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      ABOUT_DESCRIPTION,
    );
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      "index, follow",
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      `${SITE_URL}/tentang-kami/`,
    );
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      "content",
      "Tentang Kami",
    );
    await expect(
      page.locator('meta[property="og:description"]'),
    ).toHaveAttribute("content", ABOUT_DESCRIPTION);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
      "content",
      `${SITE_URL}/tentang-kami/`,
    );
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      `${SITE_URL}/images/og-image.jpg`,
    );
    await expect(
      page.locator('meta[property="og:image:width"]'),
    ).toHaveAttribute("content", "1200");
    await expect(
      page.locator('meta[property="og:image:height"]'),
    ).toHaveAttribute("content", "630");
    await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute(
      "content",
      OG_IMAGE_ALT,
    );
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
      "content",
      "summary_large_image",
    );
    await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute(
      "content",
      "Tentang Kami",
    );
    await expect(
      page.locator('meta[name="twitter:description"]'),
    ).toHaveAttribute("content", ABOUT_DESCRIPTION);
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute(
      "content",
      `${SITE_URL}/images/og-image.jpg`,
    );
    await expectBreadcrumbJsonLd(page, "Tentang Kami");

    await expect(
      page.getByRole("heading", {
        level: 1,
        name: /Perhimpunan Indonesia Tionghoa/i,
      }),
    ).toBeVisible();
    const mainNav = page.getByRole("navigation", { name: "Navigasi utama" });
    const current = mainNav.locator('a[data-nav-link][aria-current="page"]');
    await expect(current).toHaveCount(1);
    await expect(current).toHaveText("Tentang Kami");
    expect((await page.locator("main").innerText()).length).toBeGreaterThan(
      1000,
    );

    const heroImage = page.locator('main img[src="/images/hero-bg-3.jpeg"]');
    await expect(heroImage).toHaveAttribute("width", "1280");
    await expect(heroImage).toHaveAttribute("height", "851");
    await expect(heroImage).toHaveAttribute("loading", "eager");
    await expect(heroImage).toHaveAttribute("alt", "");
    const historyImage = page.locator('main img[src="/images/hero-bg-2.jpeg"]');
    await expect(historyImage).toHaveAttribute(
      "alt",
      "Pertemuan akbar anggota INTI Kepri",
    );
    await expect(historyImage).toHaveAttribute("width", "1280");
    await expect(historyImage).toHaveAttribute("height", "851");

    const map = page.locator("#jaringan");
    await expect(map).toBeVisible();
    const selectedName = map.locator("[data-jaringan-selected-name]");
    await expect(selectedName).toHaveText("INTI Provinsi Kepri");
    const batamButton = map.locator(
      'button[data-jaringan-branch="1"][data-branch-variant="desktop"]',
    );
    await batamButton.click();
    await expect(batamButton).toHaveAttribute("aria-pressed", "true");
    await expect(selectedName).toHaveText("INTI Kota Batam");
    await expect(map.locator("[data-jaringan-live]")).toHaveText(
      "Cabang terpilih: INTI Kota Batam",
    );
    const reset = map.locator("[data-jaringan-reset]");
    await expect(reset).toBeVisible();
    await reset.click();
    await expect(selectedName).toHaveText("INTI Provinsi Kepri");
    await expect(reset).toBeHidden();
  });

  test("bergabung renders join steps, contact links, and conditional WhatsApp", async ({
    page,
  }) => {
    const response = await page.goto("/bergabung/");

    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle("Cara Bergabung | INTI Kepri");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      JOIN_DESCRIPTION,
    );
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      "index, follow",
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      `${SITE_URL}/bergabung/`,
    );
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      "content",
      "Cara Bergabung",
    );
    await expect(
      page.locator('meta[property="og:description"]'),
    ).toHaveAttribute("content", JOIN_DESCRIPTION);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
      "content",
      `${SITE_URL}/bergabung/`,
    );
    await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute(
      "content",
      "Cara Bergabung",
    );
    await expectBreadcrumbJsonLd(page, "Cara Bergabung");
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Bergabung Bersama INTI Kepri",
      }),
    ).toBeVisible();
    await expect(page.locator("#bergabung")).toHaveCount(0);

    const mainText = await page.locator("main").innerText();
    expect(mainText).toContain("7 cabang di seluruh Kepulauan Riau");
    expect(mainText).toContain("tulus memberi ikhlas mengabdi");
    await expect(page.locator("main ol.space-y-6 > li")).toHaveCount(3);

    const mailHref = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(
      "Bergabung dengan INTI Kepri",
    )}&body=${encodeURIComponent(JOIN_MESSAGE)}`;
    const mailLink = page.getByRole("link", { name: /Kirim Email/ });
    await expect(mailLink).toHaveAttribute("href", mailHref);
    await expect(page.getByText(CONTACT_EMAIL).first()).toBeVisible();

    const mapsLink = page.getByRole("link", {
      name: /Lihat di Google Maps/,
    });
    await expect(mapsLink).toHaveAttribute(
      "href",
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        CONTACT_ADDRESS,
      )}`,
    );
    await expect(mapsLink).toHaveAttribute("target", "_blank");
    await expect(mapsLink).toHaveAttribute("rel", "noopener noreferrer");

    const contactAside = page.getByRole("complementary");
    const facebook = contactAside.getByRole("link", {
      name: "Facebook INTI Kepri",
    });
    await expect(facebook).toHaveAttribute(
      "href",
      "https://www.facebook.com/groups/perhimpunanintikepri/",
    );
    await expect(facebook).toHaveAttribute("target", "_blank");
    await expect(facebook).toHaveAttribute("rel", "noopener noreferrer");
    const instagram = contactAside.getByRole("link", {
      name: "Instagram INTI Kepri",
    });
    await expect(instagram).toHaveAttribute(
      "href",
      "https://www.instagram.com/inti.kepri/",
    );
    await expect(instagram).toHaveAttribute("target", "_blank");
    await expect(instagram).toHaveAttribute("rel", "noopener noreferrer");

    const fields = page.locator("main section").nth(1).locator("ul > li");
    await expect(fields).toHaveCount(8);
    await expect(
      page.getByRole("link", { name: "Baca profil INTI Kepri" }),
    ).toHaveAttribute("href", "/tentang-kami/");

    const whatsapp = readWhatsappNumber();
    if (whatsapp) {
      const waLink = page.getByRole("link", { name: /Chat via WhatsApp/ });
      await expect(waLink).toHaveAttribute(
        "href",
        `https://wa.me/${whatsapp}?text=${encodeURIComponent(JOIN_MESSAGE)}`,
      );
      await expect(waLink).toHaveAttribute("target", "_blank");
      await expect(waLink).toHaveAttribute("rel", "noopener noreferrer");
      await expect(page.getByText(/melalui email atau WhatsApp/)).toBeVisible();
    } else {
      await expect(
        page.getByRole("link", { name: /Chat via WhatsApp/ }),
      ).toHaveCount(0);
      await expect(
        page.getByText(
          "Kirim pesan berisi nama, domisili, dan nomor telepon Anda melalui email.",
        ),
      ).toBeVisible();
    }
  });

  test("404 page keeps noindex and complete social metadata without canonical", async ({
    page,
  }) => {
    const response = await page.goto("/halaman-yang-tidak-ada/");

    expect(response?.status()).toBe(404);
    await expect(page).toHaveTitle("Halaman tidak ditemukan | INTI Kepri");
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Halaman tidak ditemukan",
      }),
    ).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveCount(1);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      "noindex",
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
    await expect(page.locator('meta[property="og:url"]')).toHaveCount(0);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      "content",
      "Halaman tidak ditemukan | INTI Kepri",
    );
    await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute(
      "content",
      OG_IMAGE_ALT,
    );
    await expect(
      page.locator('meta[property="og:image:width"]'),
    ).toHaveAttribute("content", "1200");
    await expect(
      page.locator('meta[property="og:image:height"]'),
    ).toHaveAttribute("content", "630");
    await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute(
      "content",
      "Halaman tidak ditemukan | INTI Kepri",
    );
    await expect(
      page.locator('meta[name="twitter:image:alt"]'),
    ).toHaveAttribute("content", OG_IMAGE_ALT);
    await expect(
      page.locator('meta[name="twitter:image:width"]'),
    ).toHaveAttribute("content", "1200");
    await expect(
      page.locator('meta[name="twitter:image:height"]'),
    ).toHaveAttribute("content", "630");
    await expect(
      page.locator('script[type="application/ld+json"]'),
    ).toHaveCount(0);
    await expect(page.locator("#bergabung")).toHaveCount(0);
    await expect(
      page.getByRole("navigation", { name: "Navigasi utama" }),
    ).toBeVisible();
    await expect(page.getByRole("contentinfo")).toBeVisible();
  });

  test("robots.txt matches the production output", async ({ request }) => {
    const response = await request.get("/robots.txt");

    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"] ?? "").toContain("text/plain");
    expect(await response.text()).toBe(
      "User-Agent: *\nAllow: /\n\nSitemap: https://intikepri.com/sitemap.xml\n",
    );
  });

  test("sitemap.xml lists core, paginated, news, and agenda URLs in order", async ({
    request,
  }) => {
    const response = await request.get("/sitemap.xml");

    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"] ?? "").toContain("xml");
    const xml = await response.text();
    expect(
      xml.startsWith(
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n',
      ),
    ).toBe(true);
    expect(xml.endsWith("</urlset>\n")).toBe(true);

    const news = readJsonArray("news.json").filter(
      (item): item is RawNews & { slug: string } =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as RawNews).slug === "string" &&
        (item as RawNews).slug !== "",
    );
    const agenda = readJsonArray("agenda.json").filter(
      (item): item is RawAgenda & { slug: string } =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as RawAgenda).slug === "string" &&
        (item as RawAgenda).slug !== "",
    );
    const newsPages = Math.ceil(news.length / NEWS_PAGE_SIZE);
    const expected = [
      `${SITE_URL}/`,
      `${SITE_URL}/tentang-kami/`,
      `${SITE_URL}/berita/`,
      ...Array.from(
        { length: Math.max(0, newsPages - 1) },
        (_, index) => `${SITE_URL}/berita/halaman/${index + 2}/`,
      ),
      `${SITE_URL}/agenda/`,
      `${SITE_URL}/galeri/`,
      `${SITE_URL}/direktori/`,
      `${SITE_URL}/pustaka/`,
      `${SITE_URL}/bergabung/`,
      ...news.map((item) => `${SITE_URL}/berita/${item.slug}/`),
      ...agenda.map((item) => `${SITE_URL}/agenda/${item.slug}/`),
    ];
    const actual = Array.from(
      xml.matchAll(/<loc>([^<]*)<\/loc>/g),
      (match) => match[1],
    );
    expect(actual).toEqual(expected);

    const blocks = xml.match(/<url>\n[\s\S]*?\n<\/url>/g) ?? [];
    expect(blocks).toHaveLength(expected.length);
    for (const block of blocks) {
      expect(block).toContain("<loc>");
      expect(block).toContain("<changefreq>");
      expect(block).toContain("<priority>");
    }
    for (const item of news) {
      if (
        typeof item.date === "string" &&
        item.date &&
        !Number.isNaN(Date.parse(item.date))
      ) {
        expect(xml).toContain(
          `<lastmod>${new Date(item.date).toISOString()}</lastmod>`,
        );
      }
    }
    expect(xml).not.toContain("belum-ada-berita");
    expect(xml).not.toContain("belum-ada-agenda");
  });
});
