import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { expect, test } from "@playwright/test";

const DIST = path.resolve(import.meta.dirname, "../../dist");

test.describe("Astro foundation", () => {
  test("unknown path serves the custom 404 with site chrome and noindex", async ({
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
    await expect(
      page.getByText(
        "Halaman yang Anda cari tidak tersedia atau sudah dipindahkan.",
      ),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Kembali ke Beranda" }),
    ).toHaveAttribute("href", "/");
    await expect(
      page.getByRole("link", { name: "Baca Berita Terbaru" }),
    ).toHaveAttribute("href", "/berita/");

    await expect(
      page.getByRole("navigation", { name: "Navigasi utama" }),
    ).toBeVisible();
    const mainNav = page.getByRole("navigation", { name: "Navigasi utama" });
    await expect(
      mainNav.getByRole("link", { name: "Beranda" }),
    ).toHaveAttribute("href", "/");
    await expect(
      mainNav.getByRole("link", { name: "Pustaka" }),
    ).toHaveAttribute("href", "/pustaka/");

    const footer = page.getByRole("contentinfo");
    await expect(footer).toBeVisible();
    await expect(
      footer.getByRole("navigation", { name: "Menu footer" }),
    ).toBeVisible();
    await expect(
      footer.getByRole("link", { name: "Cara Bergabung" }),
    ).toHaveAttribute("href", "/bergabung/");
    await expect(footer).toContainText("Perhimpunan Indonesia Tionghoa");

    await expect(page.locator('meta[name="robots"]')).toHaveCount(1);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      "noindex",
    );
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      "content",
      "Halaman tidak ditemukan | INTI Kepri",
    );
    await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute(
      "content",
      "Halaman tidak ditemukan | INTI Kepri",
    );
    await expect(
      page.locator('meta[name="twitter:image:alt"]'),
    ).toHaveAttribute(
      "content",
      "INTI Kepri — Perhimpunan Indonesia Tionghoa Provinsi Kepulauan Riau",
    );
    await expect(
      page.locator('meta[name="twitter:image:width"]'),
    ).toHaveAttribute("content", "1200");
    await expect(
      page.locator('meta[name="twitter:image:height"]'),
    ).toHaveAttribute("content", "630");
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
  });

  test("navbar mobile menu toggles, locks scroll, and closes on Escape", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/halaman-yang-tidak-ada/");

    const openButton = page.getByRole("button", { name: "Buka menu" });
    const menu = page.locator("#menu-mobile");
    await expect(openButton).toHaveAttribute("aria-expanded", "false");
    await expect(menu).toBeHidden();

    await openButton.click();
    const closeButton = page.getByRole("button", { name: "Tutup menu" });
    await expect(closeButton).toHaveAttribute("aria-expanded", "true");
    await expect(menu).toBeVisible();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe(
      "hidden",
    );

    await page.keyboard.press("Escape");
    await expect(openButton).toHaveAttribute("aria-expanded", "false");
    await expect(menu).toBeHidden();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe("");
  });

  test("build output contains Workers headers, icon assets, and Astro assets", () => {
    test.skip(
      Boolean(process.env.INTIKEPRI_BASE_URL),
      "Local dist artifacts are only available during local builds",
    );
    for (const file of [
      "_headers",
      "favicon.ico",
      "icon.png",
      "icon1.png",
      "apple-icon.png",
      "robots.txt",
      "sitemap.xml",
      "404.html",
    ]) {
      expect(existsSync(path.join(DIST, file)), file).toBe(true);
    }

    const astroDir = path.join(DIST, "_astro");
    expect(existsSync(astroDir)).toBe(true);
    const assets = readdirSync(astroDir, { recursive: true }).map(String);
    expect(assets.length).toBeGreaterThan(0);
    expect(assets.some((file) => file.endsWith(".css"))).toBe(true);
    expect(readFileSync(path.join(DIST, "404.html"), "utf8")).toContain(
      "/_astro/",
    );
    expect(readdirSync(DIST).some((file) => file === "_next")).toBe(false);
  });
});
