import { describe, expect, it } from "bun:test";

import {
  agendaEndMs,
  agendaIso,
  agendaStartMs,
  agendaStatus,
  isAgendaVisible,
  sortAgenda,
} from "../../src/lib/agenda";
import {
  agendaDescription,
  agendaDetailPaths,
  agendaEventLd,
  agendaRelatedEvents,
} from "../../src/lib/agenda-detail";
import {
  AGENDA_ALL,
  agendaCategories,
  computeAgendaList,
  createAgendaSearch,
  groupAgendaByMonth,
  parseAgendaEvents,
  selectUpcomingAgenda,
  visibleAgendaSorted,
} from "../../src/lib/agenda-list";
import type { AgendaEvent } from "../../src/types";

function event(
  slug: string,
  overrides: Partial<AgendaEvent> = {},
): AgendaEvent {
  return {
    slug,
    title: `Agenda ${slug}`,
    description: `Deskripsi ${slug}`,
    date: "2026-12-28",
    end_date: null,
    start_time: "09:00",
    end_time: null,
    venue: "Aula",
    location: "Batam",
    organization: "INTI Kota Batam",
    category: "Sosial",
    image: "https://s3.intikepri.com/assets/agenda/a.jpg",
    ...overrides,
  };
}

function fixtureEvents(): AgendaEvent[] {
  return [
    event("jan", {
      title: "Seminar Ekonomi",
      date: "2027-01-05",
      start_time: "10:00",
      venue: "Hotel",
      location: "Batam",
      category: "Ekonomi",
    }),
    event("past", {
      title: "Bakti Sosial Lampau",
      date: "2026-12-27",
      start_time: "09:00",
      venue: "Lapangan",
      location: "Batam",
      category: "Sosial",
    }),
    event("upcoming", {
      title: "Upacara Bendera",
      date: "2026-12-30",
      start_time: "09:00",
      venue: "Aula",
      location: "Batam",
      category: "Sosial",
    }),
    event("ongoing", {
      title: "Peringatan Budaya",
      date: "2026-12-28",
      start_time: "00:00",
      venue: "Gedung",
      location: "Tj. Pinang",
      category: "Budaya",
    }),
  ];
}

const NOW = new Date("2026-12-28T03:00:00.000Z");

describe("agenda WIB time logic", () => {
  it("computes start and end boundaries in WIB regardless of local timezone", () => {
    const item = event("boundary");

    expect(agendaStartMs(item)).toBe(Date.parse("2026-12-28T02:00:00.000Z"));
    expect(agendaEndMs(item)).toBe(Date.parse("2026-12-28T16:59:59.000Z"));
    expect(agendaStatus(item, new Date("2026-12-28T01:59:59.000Z"))).toBe(
      "upcoming",
    );
    expect(agendaStatus(item, new Date("2026-12-28T02:00:00.000Z"))).toBe(
      "ongoing",
    );
    expect(agendaStatus(item, new Date("2026-12-28T16:59:59.000Z"))).toBe(
      "ongoing",
    );
    expect(agendaStatus(item, new Date("2026-12-28T17:00:00.000Z"))).toBe(
      "past",
    );
  });

  it("honors end_time and multi-day end_date", () => {
    const timed = event("timed", { start_time: "09:00", end_time: "11:30" });
    expect(agendaEndMs(timed)).toBe(Date.parse("2026-12-28T04:30:00.000Z"));
    expect(agendaStatus(timed, new Date("2026-12-28T04:29:59.000Z"))).toBe(
      "ongoing",
    );
    expect(agendaStatus(timed, new Date("2026-12-28T04:30:01.000Z"))).toBe(
      "past",
    );

    const multi = event("multi", {
      start_time: "09:00",
      end_date: "2026-12-29",
    });
    expect(agendaEndMs(multi)).toBe(Date.parse("2026-12-29T16:59:59.000Z"));
    expect(agendaStatus(multi, new Date("2026-12-29T10:00:00.000Z"))).toBe(
      "ongoing",
    );
  });

  it("formats Event JSON-LD dates in WIB ISO", () => {
    expect(agendaIso("2026-12-28", "09:00")).toBe("2026-12-28T09:00:00+07:00");
    expect(agendaIso("2026-12-28", "9:05")).toBe("2026-12-28T09:05:00+07:00");
    expect(agendaIso("2026-12-28", null)).toBe("2026-12-28");
    expect(agendaIso("2026-12-28")).toBe("2026-12-28");
  });

  it("sorts by WIB start and filters out past events", () => {
    const sorted = sortAgenda(fixtureEvents());
    expect(sorted.map((item) => item.slug)).toEqual([
      "past",
      "ongoing",
      "upcoming",
      "jan",
    ]);
    expect(
      sorted.filter((item) => isAgendaVisible(item, NOW)).map((e) => e.slug),
    ).toEqual(["ongoing", "upcoming", "jan"]);
    expect(
      visibleAgendaSorted(fixtureEvents(), NOW).map((e) => e.slug),
    ).toEqual(["ongoing", "upcoming", "jan"]);
    expect(
      selectUpcomingAgenda(fixtureEvents(), NOW, 2).map((e) => e.slug),
    ).toEqual(["ongoing", "upcoming"]);
  });
});

describe("agenda list helpers", () => {
  it("groups events by month preserving sorted order", () => {
    const groups = groupAgendaByMonth(
      sortAgenda(fixtureEvents()).filter((item) => isAgendaVisible(item, NOW)),
    );
    expect(groups.map(([month]) => month)).toEqual([
      "Desember 2026",
      "Januari 2027",
    ]);
    expect(groups[0]?.[1].map((item) => item.slug)).toEqual([
      "ongoing",
      "upcoming",
    ]);
    expect(groups[1]?.[1].map((item) => item.slug)).toEqual(["jan"]);
  });

  it("derives trimmed category options from visible data", () => {
    const visible = [
      event("a", { category: " Sosial " }),
      event("b", { category: "" }),
      event("c", { category: "Budaya" }),
      event("d", { category: "Sosial" }),
      event("e", { category: "Ekonomi" }),
    ];
    expect(agendaCategories(visible)).toEqual([
      AGENDA_ALL,
      "Budaya",
      "Ekonomi",
      "Sosial",
    ]);
    expect(agendaCategories([])).toEqual([AGENDA_ALL]);
  });

  it("computes visible, searched, and filtered agenda state", () => {
    const items = fixtureEvents();
    const initial = computeAgendaList(
      items,
      { search: "", category: AGENDA_ALL, status: AGENDA_ALL },
      NOW,
    );
    expect(initial.all.map((item) => item.slug)).toEqual([
      "past",
      "ongoing",
      "upcoming",
      "jan",
    ]);
    expect(initial.visible.map((item) => item.slug)).toEqual([
      "ongoing",
      "upcoming",
      "jan",
    ]);
    expect(initial.categories).toEqual([
      AGENDA_ALL,
      "Budaya",
      "Ekonomi",
      "Sosial",
    ]);
    expect(initial.filtered.map((item) => item.slug)).toEqual([
      "ongoing",
      "upcoming",
      "jan",
    ]);

    const byTitle = computeAgendaList(
      items,
      { search: "Upacara", category: AGENDA_ALL, status: AGENDA_ALL },
      NOW,
    );
    expect(byTitle.filtered.map((item) => item.slug)).toEqual(["upcoming"]);

    const byVenue = computeAgendaList(
      items,
      { search: "Gedung", category: AGENDA_ALL, status: AGENDA_ALL },
      NOW,
    );
    expect(byVenue.filtered.map((item) => item.slug)).toEqual(["ongoing"]);

    const byLocation = computeAgendaList(
      items,
      { search: "Tj. Pinang", category: AGENDA_ALL, status: AGENDA_ALL },
      NOW,
    );
    expect(byLocation.filtered.map((item) => item.slug)).toEqual(["ongoing"]);

    const category = computeAgendaList(
      items,
      { search: "", category: "Sosial", status: AGENDA_ALL },
      NOW,
    );
    expect(category.filtered.map((item) => item.slug)).toEqual(["upcoming"]);

    const upcoming = computeAgendaList(
      items,
      { search: "", category: AGENDA_ALL, status: "Akan Datang" },
      NOW,
    );
    expect(upcoming.filtered.map((item) => item.slug)).toEqual([
      "upcoming",
      "jan",
    ]);

    const ongoing = computeAgendaList(
      items,
      { search: "", category: AGENDA_ALL, status: "Sedang Berlangsung" },
      NOW,
    );
    expect(ongoing.filtered.map((item) => item.slug)).toEqual(["ongoing"]);

    const combined = computeAgendaList(
      items,
      { search: "Bendera", category: "Sosial", status: "Akan Datang" },
      NOW,
    );
    expect(combined.filtered.map((item) => item.slug)).toEqual(["upcoming"]);

    const noMatch = computeAgendaList(
      items,
      { search: "zzzz-tidak-ada", category: AGENDA_ALL, status: AGENDA_ALL },
      NOW,
    );
    expect(noMatch.filtered).toEqual([]);
    expect(noMatch.visible).toHaveLength(3);
  });

  it("returns all events in sorted order when now is null (SSR) and handles empty visible", () => {
    const items = fixtureEvents();
    const server = computeAgendaList(
      items,
      { search: "", category: AGENDA_ALL, status: "Akan Datang" },
      null,
    );
    expect(server.visible.map((item) => item.slug)).toEqual([
      "past",
      "ongoing",
      "upcoming",
      "jan",
    ]);
    expect(server.filtered.map((item) => item.slug)).toEqual([
      "past",
      "ongoing",
      "upcoming",
      "jan",
    ]);

    const allPast = computeAgendaList(
      [event("past", { date: "2026-12-20" })],
      { search: "", category: AGENDA_ALL, status: AGENDA_ALL },
      NOW,
    );
    expect(allPast.visible).toEqual([]);
    expect(allPast.filtered).toEqual([]);
    expect(allPast.categories).toEqual([AGENDA_ALL]);
  });

  it("builds a Fuse search over title, venue, and location", () => {
    const fuse = createAgendaSearch(fixtureEvents());
    expect(fuse.search("Gedung").map((result) => result.item.slug)).toEqual([
      "ongoing",
    ]);
    expect(fuse.search("Tj. Pinang").map((result) => result.item.slug)).toEqual(
      ["ongoing"],
    );
    expect(
      fuse.search("Peringatan Budaya").map((result) => result.item.slug),
    ).toEqual(["ongoing"]);
  });

  it("parses and normalizes agenda payload events", () => {
    const parsed = parseAgendaEvents([
      {
        slug: "a",
        title: "Agenda A",
        description: "Deskripsi",
        date: "2026-12-28",
        end_date: null,
        start_time: "09:00",
        end_time: "11:00",
        venue: "Aula",
        location: "Batam",
        organization: "INTI",
        category: "Sosial",
        image: "/images/a.jpg",
      },
      { slug: "", title: "Tanpa slug", date: "2026-12-28" },
      "invalid",
    ]);
    expect(parsed).toHaveLength(1);
    expect(parsed?.[0]).toEqual({
      slug: "a",
      title: "Agenda A",
      description: "Deskripsi",
      date: "2026-12-28",
      end_date: null,
      start_time: "09:00",
      end_time: "11:00",
      venue: "Aula",
      location: "Batam",
      organization: "INTI",
      category: "Sosial",
      image: "/images/a.jpg",
    });
  });

  it("returns null for malformed payload shapes", () => {
    expect(parseAgendaEvents(null)).toBeNull();
    expect(parseAgendaEvents(undefined)).toBeNull();
    expect(parseAgendaEvents("not-an-array")).toBeNull();
    expect(parseAgendaEvents(42)).toBeNull();
    expect(parseAgendaEvents({ items: [] })).toBeNull();
    expect(parseAgendaEvents([])).toEqual([]);
    expect(parseAgendaEvents([{ slug: "" }, "invalid"])).toEqual([]);
  });
});

describe("agenda detail helpers", () => {
  it("uses a sentinel detail path when agenda is empty", () => {
    expect(agendaDetailPaths([])).toEqual([{ slug: "belum-ada-agenda" }]);
    expect(agendaDetailPaths(["a", "b"])).toEqual([
      { slug: "a" },
      { slug: "b" },
    ]);
  });

  it("truncates and normalizes descriptions to 160 characters", () => {
    expect(
      agendaDescription(event("short", { description: "  Halo \n dunia  " })),
    ).toBe("Halo dunia");
    const longText = "Kata ".repeat(60).trim();
    const description = agendaDescription(
      event("long", { description: `  ${longText}  ` }),
    );
    expect(description.length).toBeLessThanOrEqual(160);
    expect(description.endsWith("…")).toBe(true);
    expect(description).toBe(`${longText.slice(0, 157).trimEnd()}…`);
  });

  it("builds exact Event JSON-LD with WIB times, original image, and conditionals", () => {
    const basic = event("budaya", {
      title: "Peringatan Budaya",
      description: "  Acara   budaya\n tahunan  ",
      date: "2026-12-28",
      start_time: "09:00",
      venue: "Gedung",
      location: "Tj. Pinang",
      image: "https://s3.intikepri.com/assets/agenda/budaya.jpg",
    });
    expect(agendaEventLd(basic)).toEqual({
      "@context": "https://schema.org",
      "@type": "Event",
      name: "Peringatan Budaya",
      description: " Acara budaya tahunan ",
      startDate: "2026-12-28T09:00:00+07:00",
      image: "https://s3.intikepri.com/assets/agenda/budaya.jpg",
      eventStatus: "https://schema.org/EventScheduled",
      eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
      location: {
        "@type": "Place",
        name: "Gedung",
        address: {
          "@type": "PostalAddress",
          addressLocality: "Tj. Pinang",
          addressRegion: "Kepulauan Riau",
          addressCountry: "ID",
        },
      },
      organizer: {
        "@type": "Organization",
        name: "INTI Kepri",
        url: "https://intikepri.com/",
      },
      url: "https://intikepri.com/agenda/budaya/",
    });

    const withEnd = event("akhir", {
      end_time: "11:30",
      image: "/images/agenda.jpg",
    });
    const withEndLd = agendaEventLd(withEnd);
    expect(withEndLd.endDate).toBe("2026-12-28T11:30:00+07:00");
    expect(withEndLd.image).toBe("https://intikepri.com/images/agenda.jpg");

    const endDateOnly = agendaEventLd(
      event("banyak-hari", { end_date: "2026-12-29" }),
    );
    expect(endDateOnly.endDate).toBe("2026-12-29");

    const noImage = agendaEventLd(event("tanpa-foto", { image: undefined }));
    expect(noImage).not.toHaveProperty("image");
    expect(noImage).not.toHaveProperty("endDate");

    const longDescription = "Kata ".repeat(80).trim();
    const longRaw = `  ${longDescription}  `;
    const longLd = agendaEventLd(event("panjang", { description: longRaw }));
    expect(longLd.description).toBe(longRaw.replace(/\s+/g, " ").slice(0, 300));
  });

  it("selects related events sorted, excluding current, and filtering past when now is set", () => {
    const items = fixtureEvents();
    expect(
      agendaRelatedEvents(items, "ongoing", NOW).map((item) => item.slug),
    ).toEqual(["upcoming", "jan"]);
    expect(
      agendaRelatedEvents(items, "ongoing", null).map((item) => item.slug),
    ).toEqual(["past", "upcoming", "jan"]);

    const many = [
      event("event-1", { date: "2026-12-29" }),
      event("event-2", { date: "2026-12-30" }),
      event("event-3", { date: "2026-12-31" }),
      event("event-4", { date: "2027-01-01" }),
      event("event-5", { date: "2027-01-02" }),
    ];
    expect(
      agendaRelatedEvents(many, "event-1", NOW).map((item) => item.slug),
    ).toEqual(["event-2", "event-3", "event-4"]);
  });
});
