import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { expect, type Page, test } from "@playwright/test";

const DATA_DIR = path.resolve(import.meta.dirname, "../../src/data");
const SITE_URL = "https://intikepri.com";
const DEFAULT_DESCRIPTION =
  "Perhimpunan Indonesia Tionghoa (INTI) Provinsi Kepulauan Riau - Tulus memberi, ikhlas mengabdi.";
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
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

interface AgendaItem {
  slug: string;
  title: string;
  description: string;
  date: string;
  end_date?: string | null;
  start_time?: string;
  end_time?: string | null;
  venue?: string;
  location?: string;
  organization?: string;
  category?: string;
  image?: string;
}

function readAgenda(): AgendaItem[] {
  const file = path.join(DATA_DIR, "agenda.json");
  if (!existsSync(file)) return [];
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
    return Array.isArray(parsed) ? (parsed as AgendaItem[]) : [];
  } catch {
    return [];
  }
}

const agendaData = readAgenda();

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

function agendaStatus(
  item: AgendaItem,
  nowMs: number,
): "upcoming" | "ongoing" | "past" {
  if (nowMs < agendaStartMs(item)) return "upcoming";
  if (nowMs > agendaEndMs(item)) return "past";
  return "ongoing";
}

function sortAgenda(items: AgendaItem[]): AgendaItem[] {
  return [...items].sort((a, b) => agendaStartMs(a) - agendaStartMs(b));
}

function visibleAgenda(items: AgendaItem[], nowMs: number): AgendaItem[] {
  return sortAgenda(items).filter(
    (item) => agendaStatus(item, nowMs) !== "past",
  );
}

function agendaIso(date: string, time?: string | null): string {
  if (!time) return date;
  const [hh = "00", mm = "00"] = time.split(":");
  return `${date}T${hh.padStart(2, "0")}:${mm.padStart(2, "0")}:00+07:00`;
}

function formatDateID(raw: string): string {
  const [y, m, d] = (raw || "").slice(0, 10).split("-").map(Number);
  if (!y || !m || !d || !MONTHS_ID[m - 1]) return raw;
  return `${d} ${MONTHS_ID[m - 1]} ${y}`;
}

function formatMonthYearID(raw: string): string {
  const key = raw.slice(0, 7);
  const [y, m] = key.split("-").map(Number);
  if (!y || !m || !MONTHS_ID[m - 1]) return raw;
  return `${MONTHS_ID[m - 1]} ${y}`;
}

function dayMonthShortID(raw: string): { day: string; month: string } {
  const [y, m, d] = (raw || "").slice(0, 10).split("-").map(Number);
  if (!y || !m || !d || !MONTHS_ID[m - 1]) return { day: "", month: "" };
  return { day: String(d), month: MONTHS_ID[m - 1].slice(0, 3) };
}

function eventCategories(events: AgendaItem[]): string[] {
  const categories = new Set(
    events.map((item) => (item.category || "").trim()).filter(Boolean),
  );
  return Array.from(categories).sort((a, b) => a.localeCompare(b));
}

function groupByMonth(events: AgendaItem[]): [string, AgendaItem[]][] {
  const groups = new Map<string, AgendaItem[]>();
  for (const item of events) {
    const key = item.date.slice(0, 7);
    const bucket = groups.get(key);
    if (bucket) bucket.push(item);
    else groups.set(key, [item]);
  }
  return Array.from(groups.entries()).map(([key, items]) => [
    formatMonthYearID(`${key}-01`),
    items,
  ]);
}

function descriptionFor(item: AgendaItem): string {
  const text = (item.description || "").replace(/\s+/g, " ").trim();
  return text.length > 160 ? `${text.slice(0, 157).trimEnd()}…` : text;
}

function findExpiringCategoryScenario(items: AgendaItem[]): {
  category: string;
  before: number;
  after: number;
} | null {
  const categories = eventCategories(items);
  for (const category of categories) {
    const categoryEvents = items.filter((item) => item.category === category);
    if (categoryEvents.length === 0) continue;
    const lastEnd = Math.max(...categoryEvents.map(agendaEndMs));
    const before = lastEnd - 30_000;
    const after = lastEnd + 30_000;
    const remaining = categories.filter(
      (other) =>
        other !== category &&
        items.some(
          (item) => item.category === other && agendaEndMs(item) >= after,
        ),
    );
    if (remaining.length >= 2) {
      return { category, before, after };
    }
  }
  return null;
}

function absoluteImage(raw: string | undefined): string {
  if (!raw) return `${SITE_URL}/images/og-image.jpg`;
  if (/^https?:\/\//i.test(raw)) return raw;
  return new URL(raw, `${SITE_URL}/`).toString();
}

function eventLd(item: AgendaItem): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: item.title,
    description: (item.description || "").replace(/\s+/g, " ").slice(0, 300),
    startDate: agendaIso(item.date, item.start_time),
    ...(item.end_date || item.end_time
      ? {
          endDate: agendaIso(item.end_date || item.date, item.end_time || null),
        }
      : {}),
    ...(item.image ? { image: absoluteImage(item.image) } : {}),
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: {
      "@type": "Place",
      name: item.venue || item.location || "",
      address: {
        "@type": "PostalAddress",
        addressLocality: item.location || "",
        addressRegion: "Kepulauan Riau",
        addressCountry: "ID",
      },
    },
    organizer: {
      "@type": "Organization",
      name: "INTI Kepri",
      url: `${SITE_URL}/`,
    },
    url: `${SITE_URL}/agenda/${item.slug}/`,
  };
}

function collectPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

async function timelineHrefs(page: Page): Promise<string[]> {
  return page
    .locator("[data-agenda-timeline] > div > div.space-y-4 > a")
    .evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("href") ?? ""),
    );
}

test.describe("agenda pages", () => {
  test("list renders metadata, heading, filter controls, and results", async ({
    page,
  }) => {
    const errors = collectPageErrors(page);
    const response = await page.goto("/agenda/");
    const now = Date.now();

    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle("Agenda Kegiatan | INTI Kepri");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      "Agenda dan jadwal kegiatan INTI Kepulauan Riau: bakti sosial, rapat, perayaan budaya, dan program kemasyarakatan yang akan datang.",
    );
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      "index, follow",
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      `${SITE_URL}/agenda/`,
    );
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      "content",
      "Agenda Kegiatan",
    );
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute(
      "content",
      "website",
    );
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
      "content",
      `${SITE_URL}/agenda/`,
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
      page.getByRole("heading", { level: 1, name: "Agenda Kegiatan" }),
    ).toBeVisible();
    await expect(
      page.getByText(
        "Jadwal kegiatan INTI Kepulauan Riau. Ikuti dan berpartisipasilah.",
      ),
    ).toBeVisible();

    const search = page.getByRole("textbox", { name: "Cari agenda" });
    await expect(search).toBeVisible();
    await expect(search).toHaveAttribute(
      "placeholder",
      "Cari agenda atau tempat...",
    );
    await expect(search).toHaveValue("");

    const status = page.getByRole("combobox", { name: "Filter status" });
    await expect(status).toBeVisible();
    await expect(status).toHaveValue("Semua");
    await expect(status.locator("option")).toHaveText([
      "Semua Status",
      "Akan Datang",
      "Sedang Berlangsung",
    ]);

    const visible = visibleAgenda(agendaData, now);
    const categories = eventCategories(visible);
    const category = page.getByRole("combobox", { name: "Filter kategori" });
    if (categories.length >= 2) {
      await expect(category).toBeVisible();
      await expect(category).toHaveValue("Semua");
      await expect(category.locator("option")).toHaveText([
        "Semua Kategori",
        ...categories,
      ]);
    } else {
      await expect(category).toHaveCount(0);
    }

    const count = page.locator('main p[aria-live="polite"]');
    await expect(count).toHaveText(`${visible.length} agenda ditemukan`);

    if (visible.length === 0) {
      await expect(page.getByText("Belum ada agenda terjadwal.")).toBeVisible();
    } else {
      await expect(
        page.locator(`main a[href="/agenda/${visible[0]?.slug}/"]`).first(),
      ).toBeVisible();
      await expect(
        page.getByText(visible[0]?.title ?? "").first(),
      ).toBeVisible();
    }

    expect(errors).toEqual([]);
  });

  test("list renders all sorted events without JavaScript", async ({
    browser,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    const response = await page.goto("/agenda/");

    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { level: 1, name: "Agenda Kegiatan" }),
    ).toBeVisible();
    await expect(
      page.getByRole("textbox", { name: "Cari agenda" }),
    ).toBeVisible();
    await expect(page.locator('main p[aria-live="polite"]')).toHaveText(
      `${agendaData.length} agenda ditemukan`,
    );

    const categories = eventCategories(agendaData);
    const category = page.getByRole("combobox", { name: "Filter kategori" });
    if (categories.length >= 2) {
      await expect(category).toBeVisible();
      await expect(category.locator("option")).toHaveText([
        "Semua Kategori",
        ...categories,
      ]);
    } else {
      await expect(category).toHaveCount(0);
    }

    if (agendaData.length === 0) {
      await expect(page.getByText("Belum ada agenda terjadwal.")).toBeVisible();
    } else {
      const sorted = sortAgenda(agendaData);
      await expect(
        page.locator(`main a[href="/agenda/${sorted[0]?.slug}/"]`).first(),
      ).toBeVisible();
      await expect(page.locator("[data-agenda-timeline] a")).toHaveCount(
        agendaData.length,
      );
      await expect(page.locator("[data-agenda-status]")).toHaveCount(0);
      const labels = groupByMonth(sorted).map(([label]) => label);
      await expect(page.locator("[data-agenda-month]")).toHaveText(labels);
    }

    await context.close();
  });

  test("search, category, and status filters update timeline without navigating", async ({
    page,
  }) => {
    test.skip(agendaData.length === 0, "No agenda data available");
    await page.goto("/agenda/");
    const visible = visibleAgenda(agendaData, Date.now());
    test.skip(visible.length === 0, "No visible upcoming agenda");
    await page.evaluate(() => {
      (window as unknown as { __agendaMarker?: string }).__agendaMarker =
        "kept";
    });

    const first = visible[0]!;
    const search = page.getByRole("textbox", { name: "Cari agenda" });
    const count = page.locator('main p[aria-live="polite"]');
    const status = page.getByRole("combobox", { name: "Filter status" });
    const category = page.getByRole("combobox", { name: "Filter kategori" });

    await search.fill(first.title);
    const searchedCount = Number(
      ((await count.textContent()) ?? "").split(" ")[0],
    );
    expect(searchedCount).toBeGreaterThanOrEqual(1);
    await expect(
      page.locator(`[data-agenda-timeline] a[href="/agenda/${first.slug}/"]`),
    ).toBeVisible();
    await search.fill("");
    await expect(count).toHaveText(`${visible.length} agenda ditemukan`);

    const place = first.venue || first.location || "";
    if (place) {
      await search.fill(place);
      const placeCount = Number(
        ((await count.textContent()) ?? "").split(" ")[0],
      );
      expect(placeCount).toBeGreaterThanOrEqual(1);
      await expect(
        page.locator(`[data-agenda-timeline] a[href="/agenda/${first.slug}/"]`),
      ).toBeVisible();
      await search.fill("");
    }

    const noMatch = "zzzz-agenda-tidak-ada-xyz";
    await search.fill(noMatch);
    await expect(count).toHaveText("0 agenda ditemukan");
    await expect(page.getByText("Tidak ada agenda yang cocok.")).toBeVisible();
    await expect(page.locator("[data-agenda-timeline] a")).toHaveCount(0);
    await search.fill("");
    await expect(count).toHaveText(`${visible.length} agenda ditemukan`);

    const categories = eventCategories(visible);
    if (categories.length >= 2) {
      const selected = categories[0]!;
      const expected = visible.filter((item) => item.category === selected);
      await category.selectOption(selected);
      await expect(count).toHaveText(`${expected.length} agenda ditemukan`);
      expect(await timelineHrefs(page)).toEqual(
        expected.map((item) => `/agenda/${item.slug}/`),
      );
      await category.selectOption("Semua");
      await expect(count).toHaveText(`${visible.length} agenda ditemukan`);
    }

    const upcoming = visible.filter(
      (item) => agendaStatus(item, Date.now()) === "upcoming",
    );
    await status.selectOption("Akan Datang");
    await expect(count).toHaveText(`${upcoming.length} agenda ditemukan`);
    if (upcoming.length > 0) {
      await expect(
        page.locator(
          `[data-agenda-timeline] a[href="/agenda/${upcoming[0]?.slug}/"]`,
        ),
      ).toBeVisible();
    } else {
      await expect(
        page.getByText("Tidak ada agenda yang cocok."),
      ).toBeVisible();
    }
    await status.selectOption("Semua");

    const ongoing = visible.filter(
      (item) => agendaStatus(item, Date.now()) === "ongoing",
    );
    await status.selectOption("Sedang Berlangsung");
    await expect(count).toHaveText(`${ongoing.length} agenda ditemukan`);
    if (ongoing.length > 0) {
      await expect(
        page.locator(
          `[data-agenda-timeline] a[href="/agenda/${ongoing[0]?.slug}/"]`,
        ),
      ).toBeVisible();
    }
    await status.selectOption("Semua");
    await expect(count).toHaveText(`${visible.length} agenda ditemukan`);

    expect(
      await page.evaluate(
        () =>
          (window as unknown as { __agendaMarker?: string }).__agendaMarker ??
          null,
      ),
    ).toBe("kept");
    expect(new URL(page.url()).pathname).toBe("/agenda/");
  });

  test("timeline groups events by month and shows WIB status badges", async ({
    page,
  }) => {
    test.skip(agendaData.length === 0, "No agenda data available");
    await page.goto("/agenda/");
    const now = Date.now();
    const visible = visibleAgenda(agendaData, now);
    test.skip(visible.length === 0, "No visible upcoming agenda");

    const groups = groupByMonth(visible);
    await expect(page.locator("[data-agenda-month]")).toHaveText(
      groups.map(([label]) => label),
    );
    expect(await timelineHrefs(page)).toEqual(
      groups
        .flatMap(([, items]) => items)
        .map((item) => `/agenda/${item.slug}/`),
    );

    for (const item of visible) {
      const card = page.locator(
        `[data-agenda-timeline] a[href="/agenda/${item.slug}/"]`,
      );
      const status = agendaStatus(item, now);
      const { day, month } = dayMonthShortID(item.date);
      await expect(card.locator("time")).toContainText(day);
      await expect(card.locator("time")).toContainText(month);
      if (status === "ongoing") {
        await expect(card.locator("[data-agenda-status]")).toHaveText(
          "Sedang Berlangsung",
        );
      } else {
        await expect(card.locator("[data-agenda-status]")).toHaveText(
          "Akan Datang",
        );
      }
    }
  });

  test("clicking a timeline card navigates to the agenda detail page", async ({
    page,
  }) => {
    test.skip(agendaData.length === 0, "No agenda data available");
    await page.goto("/agenda/");
    const visible = visibleAgenda(agendaData, Date.now());
    test.skip(visible.length === 0, "No visible upcoming agenda");
    const target = visible[0]!;

    const card = page
      .locator(`[data-agenda-timeline] a[href="/agenda/${target.slug}/"]`)
      .first();
    await expect(card).toBeVisible();
    await card.click();

    await expect(page).toHaveURL(
      (url) => url.pathname === `/agenda/${target.slug}/`,
    );
    await expect(
      page.getByRole("heading", { level: 1, name: target.title }),
    ).toBeVisible();
  });

  test("category filter resets when the selected category expires while others remain", async ({
    page,
  }) => {
    const scenario = findExpiringCategoryScenario(agendaData);
    test.skip(!scenario, "No category expiry scenario in agenda data");
    const { category, before, after } = scenario!;
    await page.clock.install({ time: new Date(before) });
    await page.goto("/agenda/");

    const categorySelect = page.getByRole("combobox", {
      name: "Filter kategori",
    });
    const count = page.locator('main p[aria-live="polite"]');
    await expect(categorySelect).toBeVisible();
    await categorySelect.selectOption(category);
    await expect(categorySelect).toHaveValue(category);

    const expectedBefore = visibleAgenda(agendaData, before)
      .filter((item) => item.category === category)
      .map((item) => `/agenda/${item.slug}/`);
    expect(expectedBefore.length).toBeGreaterThan(0);
    expect(await timelineHrefs(page)).toEqual(expectedBefore);
    await expect(count).toHaveText(`${expectedBefore.length} agenda ditemukan`);

    await page.clock.fastForward(60_000);

    await expect(categorySelect).toBeVisible();
    await expect(categorySelect).toHaveValue("Semua");
    const visibleAfter = visibleAgenda(agendaData, after);
    const expectedAfter = visibleAfter.map((item) => `/agenda/${item.slug}/`);
    expect(expectedAfter.length).toBeGreaterThan(0);
    expect(
      visibleAfter.some((item) => item.category && item.category !== category),
    ).toBe(true);
    expect(await timelineHrefs(page)).toEqual(expectedAfter);
    await expect(count).toHaveText(`${expectedAfter.length} agenda ditemukan`);
  });

  test("list statuses update every minute", async ({ page }) => {
    test.skip(agendaData.length === 0, "No agenda data available");
    const target = sortAgenda(agendaData)[0]!;
    const start = agendaStartMs(target);
    await page.clock.install({ time: new Date(start - 60_000) });
    await page.goto("/agenda/");

    const card = page.locator(
      `[data-agenda-timeline] a[href="/agenda/${target.slug}/"]`,
    );
    await expect(card).toBeVisible();
    await expect(card.locator("[data-agenda-status]")).toHaveText(
      "Akan Datang",
    );
    await page.clock.fastForward(60_000);
    await expect(card.locator("[data-agenda-status]")).toHaveText(
      "Sedang Berlangsung",
    );
  });

  test("sentinel detail fallback renders noindex not-found state", async ({
    page,
  }) => {
    test.skip(
      agendaData.length > 0,
      "Uses empty agenda data; sentinel covered by fixture verification",
    );
    const response = await page.goto("/agenda/belum-ada-agenda/");

    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle("Agenda tidak ditemukan | INTI Kepri");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      DEFAULT_DESCRIPTION,
    );
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      "noindex",
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      "content",
      "Agenda tidak ditemukan | INTI Kepri",
    );
    await expect(page.locator('meta[property="og:url"]')).toHaveCount(0);
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute(
      "content",
      "website",
    );
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      `${SITE_URL}/images/og-image.jpg`,
    );
    await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute(
      "content",
      "Agenda tidak ditemukan | INTI Kepri",
    );
    await expect(
      page.getByRole("heading", { level: 1, name: "Agenda tidak ditemukan" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Kembali ke daftar agenda" }),
    ).toHaveAttribute("href", "/agenda/");

    const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(breadcrumb).toBeVisible();
    await expect(
      breadcrumb.getByRole("link", { name: "Agenda" }),
    ).toHaveAttribute("href", "/agenda/");
    await expect(breadcrumb).toContainText("Tidak ditemukan");

    const blocks = await page
      .locator('script[type="application/ld+json"]')
      .allTextContents();
    const parsed = blocks.map((block) => JSON.parse(block) as unknown);
    const event = parsed.find(
      (item) =>
        Boolean(item) &&
        typeof item === "object" &&
        (item as Record<string, unknown>)["@type"] === "Event",
    );
    expect(event).toBeUndefined();
  });

  test("detail renders metadata, Event JSON-LD, info, image, and related events", async ({
    page,
  }) => {
    test.skip(agendaData.length === 0, "No agenda data available");
    const item = agendaData[0]!;
    const errors = collectPageErrors(page);
    const response = await page.goto(`/agenda/${item.slug}/`);
    const now = Date.now();

    expect(response?.status()).toBe(200);
    const title = await page.title();
    expect(title).toBe(`${item.title} | INTI Kepri`);
    expect(title.split("| INTI Kepri")).toHaveLength(2);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      descriptionFor(item),
    );
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      "index, follow",
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      `${SITE_URL}/agenda/${item.slug}/`,
    );
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      "content",
      item.title,
    );
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute(
      "content",
      "website",
    );
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
      "content",
      `${SITE_URL}/agenda/${item.slug}/`,
    );
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      absoluteImage(item.image),
    );
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
      "content",
      "summary_large_image",
    );

    const blocks = await page
      .locator('script[type="application/ld+json"]')
      .allTextContents();
    const parsed = blocks.map((block) => JSON.parse(block) as unknown);
    const event = parsed.find(
      (entry) =>
        Boolean(entry) &&
        typeof entry === "object" &&
        (entry as Record<string, unknown>)["@type"] === "Event",
    );
    expect(event).toEqual(eventLd(item));

    const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(
      breadcrumb.getByRole("link", { name: "Agenda" }),
    ).toHaveAttribute("href", "/agenda/");
    await expect(breadcrumb.locator('[aria-current="page"]')).toHaveText(
      item.title,
    );
    await expect(
      page.getByRole("heading", { level: 1, name: item.title }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Kembali ke Agenda" }),
    ).toHaveAttribute("href", "/agenda/");

    const main = page.locator("main");
    await expect(main).toContainText("Tanggal");
    await expect(main).toContainText(formatDateID(item.date));
    await expect(main).toContainText("Tempat");
    const place = item.venue
      ? `${item.venue}, ${item.location}`
      : (item.location ?? "");
    if (place) await expect(main).toContainText(place);
    if (item.start_time) {
      await expect(main).toContainText("Waktu");
      const timeText = item.end_time
        ? `${item.start_time} – ${item.end_time}`
        : item.start_time;
      await expect(main).toContainText(timeText);
    }
    if (item.organization) {
      await expect(main).toContainText("Penyelenggara");
      await expect(main).toContainText(item.organization);
    }

    const article = page.locator("article");
    await expect(article).toBeVisible();
    const articleText = (await article.innerText()).replace(/\s+/g, " ").trim();
    const expectedDescription = (item.description || "")
      .replace(/\s+/g, " ")
      .trim();
    if (expectedDescription) {
      expect(articleText).toContain(expectedDescription);
    }
    if (item.image) {
      const image = article.locator("img");
      await expect(image).toHaveAttribute("src", item.image);
      await expect(image).toHaveAttribute("alt", `Foto ${item.title}`);
      if (item.image.startsWith("https://s3.intikepri.com/assets/")) {
        await expect(image).toHaveAttribute(
          "srcset",
          /cdn-cgi\/image\/width=320,quality=80,format=auto,fit=scale-down/,
        );
        await expect(image).toHaveAttribute("sizes", /.+/);
      }
    } else {
      await expect(article.locator("img")).toHaveCount(0);
    }

    const related = visibleAgenda(
      agendaData.filter((entry) => entry.slug !== item.slug),
      now,
    ).slice(0, 3);
    if (related.length > 0) {
      await expect(
        page.getByRole("heading", { name: "Agenda Lainnya" }),
      ).toBeVisible();
      await expect(page.getByText("Jangan Lewatkan")).toBeVisible();
      await expect(
        page.getByRole("link", { name: /Lihat Semua/ }),
      ).toHaveAttribute("href", "/agenda/");
      const hrefs = await page
        .locator("[data-agenda-related-list] a")
        .evaluateAll((nodes) =>
          nodes.map((node) => node.getAttribute("href") ?? ""),
        );
      expect(hrefs).toEqual(related.map((entry) => `/agenda/${entry.slug}/`));
    } else {
      await expect(
        page.getByRole("heading", { name: "Agenda Lainnya" }),
      ).toHaveCount(0);
    }

    expect(errors).toEqual([]);
  });

  test("detail live status badge updates on client and past events are filtered", async ({
    page,
    browser,
  }) => {
    test.skip(agendaData.length === 0, "No agenda data available");
    const item = agendaData[0]!;
    const start = agendaStartMs(item);

    await page.clock.install({ time: new Date(start - 60_000) });
    await page.goto(`/agenda/${item.slug}/`);
    await expect(page.locator("[data-agenda-status]")).toHaveCount(0);
    await page.clock.fastForward(60_000);
    await expect(page.locator("[data-agenda-status]")).toHaveText(
      "Sedang berlangsung",
    );

    const afterAll = Math.max(...agendaData.map(agendaEndMs)) + 60_000;
    const pastContext = await browser.newContext();
    const pastPage = await pastContext.newPage();
    await pastPage.clock.install({ time: new Date(afterAll) });
    await pastPage.goto(`/agenda/${item.slug}/`);
    await expect(pastPage.locator("[data-agenda-status]")).toHaveText(
      "Sudah berlangsung",
    );
    await expect(pastPage.locator("[data-agenda-related]")).toHaveCount(0);
    await expect(
      pastPage.getByRole("heading", { name: "Agenda Lainnya" }),
    ).toHaveCount(0);
    await pastContext.close();
  });
});
