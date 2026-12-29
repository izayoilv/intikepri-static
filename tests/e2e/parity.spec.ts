import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { expect, test } from "@playwright/test";

const DIST_DIR = path.resolve(import.meta.dirname, "../../dist");
const DATA_DIR = path.resolve(import.meta.dirname, "../../src/data");
const PUBLIC_DIR = path.resolve(import.meta.dirname, "../../public");
const SITE_URL = "https://intikepri.com";
const OG_IMAGE = `${SITE_URL}/images/og-image.jpg`;
const OG_ALT =
  "INTI Kepri — Perhimpunan Indonesia Tionghoa Provinsi Kepulauan Riau";
const DEFAULT_DESCRIPTION =
  "Perhimpunan Indonesia Tionghoa (INTI) Provinsi Kepulauan Riau - Tulus memberi, ikhlas mengabdi.";
const IS_EXTERNAL = Boolean(process.env.INTIKEPRI_BASE_URL);

interface MetadataContract {
  route: string;
  title: string;
  socialTitle?: string;
  description: string;
  robots: string | RegExp;
  jsonLd: string[];
  optionalJsonLd?: string[];
}

const CORE_ROUTES: MetadataContract[] = [
  {
    route: "/",
    title: `INTI Kepri | Perhimpunan Indonesia Tionghoa Provinsi Kepulauan Riau`,
    socialTitle: `INTI Kepri | Perhimpunan Indonesia Tionghoa Provinsi Kepulauan Riau`,
    description: DEFAULT_DESCRIPTION,
    robots: "index, follow",
    jsonLd: ["Organization"],
  },
  {
    route: "/tentang-kami/",
    title: "Tentang Kami | INTI Kepri",
    description:
      "Profil, sejarah, visi misi, kepengurusan, dan jaringan Perhimpunan INTI Provinsi Kepulauan Riau.",
    robots: "index, follow",
    jsonLd: ["BreadcrumbList"],
  },
  {
    route: "/berita/",
    title: "Berita & Kegiatan | INTI Kepri",
    description:
      "Berita terbaru seputar kegiatan INTI Kepulauan Riau: bakti sosial, pertemuan, dan program kemasyarakatan.",
    robots: "index, follow",
    jsonLd: ["BreadcrumbList"],
  },
  {
    route: "/berita/halaman/2/",
    title: "Berita & Kegiatan — Halaman 2 | INTI Kepri",
    description: "Arsip berita kegiatan INTI Kepulauan Riau, halaman 2.",
    robots: /^(?:index|noindex), follow$/,
    jsonLd: ["BreadcrumbList"],
  },
  {
    route: "/agenda/",
    title: "Agenda Kegiatan | INTI Kepri",
    description:
      "Agenda dan jadwal kegiatan INTI Kepulauan Riau: bakti sosial, rapat, perayaan budaya, dan program kemasyarakatan yang akan datang.",
    robots: "index, follow",
    jsonLd: ["BreadcrumbList"],
  },
  {
    route: "/galeri/",
    title: "Galeri & Dokumentasi | INTI Kepri",
    description:
      "Dokumentasi kegiatan INTI Kepulauan Riau dalam foto: bakti sosial, pertemuan, perayaan budaya, dan program kemasyarakatan.",
    robots: "index, follow",
    jsonLd: ["CollectionPage", "BreadcrumbList"],
  },
  {
    route: "/direktori/",
    title: "Direktori Bisnis | INTI Kepri",
    description:
      "Direktori bisnis anggota dan komunitas INTI Kepulauan Riau: kuliner, jasa, retail, dan UMKM di Batam, Tanjungpinang, Karimun, dan seluruh Kepri.",
    robots: "index, follow",
    jsonLd: ["BreadcrumbList"],
    optionalJsonLd: ["ItemList"],
  },
  {
    route: "/pustaka/",
    title: "Pustaka & Media | INTI Kepri",
    description:
      "Rekaman kegiatan dan dokumen resmi Perhimpunan Indonesia Tionghoa (INTI) Provinsi Kepulauan Riau: makalah, laporan, dan publikasi.",
    robots: "index, follow",
    jsonLd: ["CollectionPage", "BreadcrumbList"],
    optionalJsonLd: ["ItemList"],
  },
  {
    route: "/bergabung/",
    title: "Cara Bergabung | INTI Kepri",
    description:
      "Cara bergabung dan menghubungi Perhimpunan Indonesia Tionghoa (INTI) Provinsi Kepulauan Riau: kontak sekretariat, alamat kantor, dan jaringan cabang se-Kepri.",
    robots: "index, follow",
    jsonLd: ["BreadcrumbList"],
  },
];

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

function r2Prefix(url: string): boolean {
  return url.startsWith("https://s3.intikepri.com/assets/");
}

test.describe("metadata parity across core routes", () => {
  for (const contract of CORE_ROUTES) {
    test(`${contract.route} keeps title, canonical, social tags, and JSON-LD`, async ({
      page,
    }) => {
      const response = await page.goto(contract.route);
      expect(response?.status()).toBe(200);

      const canonical = `${SITE_URL}${contract.route}`;
      const socialTitle =
        contract.socialTitle ?? contract.title.replace(/ \| INTI Kepri$/, "");

      await expect(page).toHaveTitle(contract.title);
      await expect(page.locator('meta[name="description"]')).toHaveAttribute(
        "content",
        contract.description,
      );
      if (typeof contract.robots === "string") {
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
          "content",
          contract.robots,
        );
      } else {
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
          "content",
          contract.robots,
        );
      }
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        "href",
        canonical,
      );
      await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
        "content",
        socialTitle,
      );
      await expect(
        page.locator('meta[property="og:description"]'),
      ).toHaveAttribute("content", contract.description);
      await expect(page.locator('meta[property="og:type"]')).toHaveAttribute(
        "content",
        "website",
      );
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
        "content",
        canonical,
      );
      await expect(
        page.locator('meta[property="og:site_name"]'),
      ).toHaveAttribute("content", "INTI Kepri");
      await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute(
        "content",
        "id_ID",
      );
      await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
        "content",
        OG_IMAGE,
      );
      await expect(
        page.locator('meta[property="og:image:width"]'),
      ).toHaveAttribute("content", "1200");
      await expect(
        page.locator('meta[property="og:image:height"]'),
      ).toHaveAttribute("content", "630");
      await expect(
        page.locator('meta[property="og:image:alt"]'),
      ).toHaveAttribute("content", OG_ALT);
      await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
        "content",
        "summary_large_image",
      );
      await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute(
        "content",
        socialTitle,
      );
      await expect(
        page.locator('meta[name="twitter:description"]'),
      ).toHaveAttribute("content", contract.description);
      await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute(
        "content",
        OG_IMAGE,
      );

      const blocks = await page
        .locator('script[type="application/ld+json"]')
        .allTextContents();
      expect(blocks.length).toBeGreaterThan(0);
      const types: string[] = [];
      for (const block of blocks) {
        const parsed = JSON.parse(block) as unknown;
        const entries = Array.isArray(parsed) ? parsed : [parsed];
        for (const entry of entries) {
          expect(entry).toBeTruthy();
          expect(typeof entry).toBe("object");
          const record = entry as Record<string, unknown>;
          expect(record["@context"]).toBe("https://schema.org");
          if (typeof record["@type"] === "string") {
            types.push(record["@type"]);
          }
        }
      }
      for (const expectedType of contract.jsonLd) {
        expect(types, contract.route).toContain(expectedType);
      }
      for (const type of types) {
        expect(
          [...contract.jsonLd, ...(contract.optionalJsonLd ?? [])],
          contract.route,
        ).toContain(type);
      }

      expect(await page.content()).not.toContain("/_next/");
    });
  }

  test("404 keeps title, noindex, default social tags, and no canonical", async ({
    page,
  }) => {
    const response = await page.goto("/halaman-yang-tidak-ada/");
    expect(response?.status()).toBe(404);

    await expect(page).toHaveTitle("Halaman tidak ditemukan | INTI Kepri");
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
    await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute(
      "content",
      "Halaman tidak ditemukan | INTI Kepri",
    );
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      OG_IMAGE,
    );
    await expect(
      page.locator('meta[name="twitter:image:alt"]'),
    ).toHaveAttribute("content", OG_ALT);
    await expect(
      page.locator('meta[name="twitter:image:width"]'),
    ).toHaveAttribute("content", "1200");
    await expect(
      page.locator('meta[name="twitter:image:height"]'),
    ).toHaveAttribute("content", "630");
    await expect(
      page.locator('script[type="application/ld+json"]'),
    ).toHaveCount(0);
    await expect(page.getByText("Halaman tidak ditemukan")).toBeVisible();
    expect(await page.content()).not.toContain("/_next/");
  });

  test("internal links use trailing-slash routes", async ({ page }) => {
    for (const route of ["/", "/berita/", "/galeri/", "/direktori/"]) {
      await page.goto(route);
      const hrefs = await page
        .locator("a[href]")
        .evaluateAll((anchors) =>
          anchors.map((anchor) => anchor.getAttribute("href") ?? ""),
        );
      for (const href of hrefs) {
        if (!href.startsWith("/") || href.startsWith("//")) continue;
        const pathname = href.split(/[?#]/, 1)[0] ?? "";
        expect(pathname, `${route} -> ${href}`).toMatch(/\/$/);
      }
    }
  });

  test("deployed Worker redirects missing trailing slash", async ({
    request,
  }) => {
    test.skip(
      !IS_EXTERNAL,
      "Trailing-slash redirect is served by Workers Static Assets; local dist server serves files directly",
    );
    const response = await request.get("/tentang-kami", {
      maxRedirects: 0,
    });
    expect([301, 302, 307, 308]).toContain(response.status());
    expect(response.headers()["location"] ?? "").toMatch(/\/tentang-kami\/$/);
  });

  test("deployed staging serves Astro assets with immutable caching", async ({
    request,
  }) => {
    test.skip(!IS_EXTERNAL, "Only checks response headers on deployed staging");
    const page = await request.get("/");
    expect(page.status()).toBe(200);
    const html = await page.text();
    expect(html).not.toContain("/_next/");
    const asset = html.match(/\/_astro\/[^"' ]+\.(?:js|css|woff2)/)?.[0];
    expect(asset).toBeTruthy();
    const assetResponse = await request.get(asset!);
    expect(assetResponse.status()).toBe(200);
    const cacheControl = assetResponse.headers()["cache-control"] ?? "";
    expect(cacheControl).toContain("max-age=31536000");
    expect(cacheControl).toContain("immutable");
    expect(page.headers()["x-content-type-options"]).toBe("nosniff");
  });
});

test.describe("build artifacts", () => {
  test.beforeEach(() => {
    test.skip(
      IS_EXTERNAL,
      "Local dist artifacts are only available during local builds",
    );
  });

  test("dist keeps Astro headers, valid redirects, and no old framework files", () => {
    const distHeaders = readFileSync(path.join(DIST_DIR, "_headers"), "utf8");
    expect(distHeaders).toContain("/_astro/*");
    expect(distHeaders).toContain("max-age=31536000, immutable");
    expect(distHeaders).not.toContain("/_next");
    expect(distHeaders).toBe(
      readFileSync(path.join(PUBLIC_DIR, "_headers"), "utf8"),
    );
    for (const header of [
      "X-Frame-Options: SAMEORIGIN",
      "X-Content-Type-Options: nosniff",
      "Content-Security-Policy:",
      "X-Robots-Tag: noindex",
      "Cache-Control: no-cache",
    ]) {
      expect(distHeaders).toContain(header);
    }

    expect(existsSync(path.join(DIST_DIR, "_next"))).toBe(false);
    expect(existsSync(path.join(DIST_DIR, "_redirects"))).toBe(true);
    const redirectLines = readFileSync(
      path.join(DIST_DIR, "_redirects"),
      "utf8",
    )
      .split("\n")
      .filter((line) => line.trim() !== "");
    const seenSources = new Set<string>();
    for (const line of redirectLines) {
      expect(line).toMatch(
        /^\/(?:berita|agenda)\/[a-z0-9]+(?:-[a-z0-9]+)*\/ \/(?:berita|agenda)\/[a-z0-9]+(?:-[a-z0-9]+)*\/ 301$/,
      );
      const source = line.split(" ")[0]!;
      expect(seenSources.has(source), line).toBe(false);
      seenSources.add(source);
    }

    for (const file of textFilesUnder(DIST_DIR)) {
      const content = readFileSync(file, "utf8");
      const relative = path.relative(DIST_DIR, file);
      expect(content, relative).not.toContain("internal_contact");
      expect(content, relative).not.toContain("/_next");
      if (relative.endsWith(".html")) {
        expect(content, relative).not.toMatch(
          /(?:href|src|action)\s*=\s*["']\s*javascript:/i,
        );
      }
    }
  });

  test("R2 images keep original URLs in src/OG/JSON-LD and use transform srcset", () => {
    const widths = [320, 640, 960, 1280, 1920];
    const expectSrcSet = (html: string, original: string) => {
      expect(html).toContain(`src="${original}"`);
      const originalPath = original.replace(
        /^https:\/\/s3\.intikepri\.com/,
        "",
      );
      const srcset = html.match(
        new RegExp(
          `srcset="([^"]*${originalPath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[^"]*)"`,
        ),
      )?.[1];
      expect(srcset).toBeTruthy();
      expect(srcset).toContain(
        "cdn-cgi/image/width=320,quality=80,format=auto,fit=scale-down",
      );
      for (const width of widths) {
        expect(srcset).toContain(
          `width=${width},quality=80,format=auto,fit=scale-down`,
        );
      }
    };

    const gallery = readJsonArray("gallery.json") as Array<{
      image?: string;
    }>;
    const galleryImage = gallery.find(
      (item) => typeof item.image === "string" && r2Prefix(item.image),
    )?.image;
    if (galleryImage) {
      const html = readFileSync(
        path.join(DIST_DIR, "galeri/index.html"),
        "utf8",
      );
      expect(html).toContain(`"image":"${galleryImage}"`);
      expectSrcSet(html, galleryImage);
      const ogImage = html.match(
        /<meta property="og:image" content="([^"]*)">/,
      )?.[1];
      expect(ogImage).toBe(OG_IMAGE);
    }

    const business = (
      readJsonArray("business.json") as Array<{
        banner?: string;
        image?: string;
      }>
    ).find((item) => {
      const photo = item.banner || item.image;
      return typeof photo === "string" && r2Prefix(photo);
    });
    const businessImage = business?.banner || business?.image;
    if (businessImage) {
      const html = readFileSync(
        path.join(DIST_DIR, "direktori/index.html"),
        "utf8",
      );
      expectSrcSet(html, businessImage);
      const blocks = Array.from(
        html.matchAll(
          /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,
        ),
      ).map((match) => match[1]!);
      const itemListBlock = blocks.find((block) =>
        block.includes('"@type":"ItemList"'),
      );
      expect(itemListBlock).toBeTruthy();
      expect(itemListBlock).toContain(`"image":"${businessImage}"`);
      expect(itemListBlock).not.toContain("/cdn-cgi/image/");
    }

    const news = readJsonArray("news.json") as Array<{
      slug?: string;
      image?: string;
    }>;
    const article = news.find(
      (item) =>
        typeof item.slug === "string" &&
        typeof item.image === "string" &&
        r2Prefix(item.image),
    );
    if (article) {
      const html = readFileSync(
        path.join(DIST_DIR, `berita/${article.slug}/index.html`),
        "utf8",
      );
      expectSrcSet(html, article.image!);
      expect(html).toContain(
        `<meta property="og:image" content="${article.image}">`,
      );
      const blocks = Array.from(
        html.matchAll(
          /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,
        ),
      ).map((match) => match[1]!);
      const articleBlock = blocks.find((block) =>
        block.includes('"@type":"NewsArticle"'),
      );
      expect(articleBlock).toBeTruthy();
      expect(articleBlock).toContain(`"image":"${article.image}"`);
      expect(articleBlock).not.toContain("/cdn-cgi/image/");
    }
  });
});
