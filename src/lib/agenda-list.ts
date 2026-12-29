import Fuse from "fuse.js";

import { agendaStatus, isAgendaVisible, sortAgenda } from "@/lib/agenda";
import { formatMonthYearID } from "@/lib/format";
import type { AgendaEvent } from "@/types";

export const AGENDA_ALL = "Semua";

export type AgendaStatusFilter = "Semua" | "Akan Datang" | "Sedang Berlangsung";

export interface AgendaListFilters {
  search: string;
  category: string;
  status: AgendaStatusFilter;
}

export interface AgendaListState {
  all: AgendaEvent[];
  visible: AgendaEvent[];
  categories: string[];
  filtered: AgendaEvent[];
}

export function groupAgendaByMonth(
  events: readonly AgendaEvent[],
): [string, AgendaEvent[]][] {
  const map = new Map<string, AgendaEvent[]>();
  for (const event of events) {
    const key = event.date.slice(0, 7);
    const bucket = map.get(key);
    if (bucket) bucket.push(event);
    else map.set(key, [event]);
  }
  return Array.from(map.entries()).map(([key, eventsInMonth]) => [
    formatMonthYearID(`${key}-01`),
    eventsInMonth,
  ]);
}

export function agendaCategories(visible: readonly AgendaEvent[]): string[] {
  const categories = new Set(
    visible.map((event) => (event.category || "").trim()).filter(Boolean),
  );
  return [
    AGENDA_ALL,
    ...Array.from(categories).sort((a, b) => a.localeCompare(b)),
  ];
}

export function createAgendaSearch(
  items: readonly AgendaEvent[],
): Fuse<AgendaEvent> {
  return new Fuse([...items], {
    keys: ["title", "venue", "location"],
    threshold: 0.4,
    ignoreLocation: true,
  });
}

export function filterVisibleAgenda(
  items: readonly AgendaEvent[],
  now: Date | null,
): AgendaEvent[] {
  const sorted = sortAgenda([...items]);
  return now ? sorted.filter((event) => isAgendaVisible(event, now)) : sorted;
}

export function visibleAgendaSorted(
  items: readonly AgendaEvent[],
  now: Date,
): AgendaEvent[] {
  return sortAgenda(items.filter((event) => isAgendaVisible(event, now)));
}

export function selectUpcomingAgenda(
  items: readonly AgendaEvent[],
  now: Date,
  limit = 3,
): AgendaEvent[] {
  return visibleAgendaSorted(items, now).slice(0, limit);
}

export function filterAgendaList(
  visible: readonly AgendaEvent[],
  filters: AgendaListFilters,
  now: Date | null,
  fuse?: Fuse<AgendaEvent>,
): AgendaEvent[] {
  const query = filters.search.trim();
  const base = query
    ? (fuse ?? createAgendaSearch(visible))
        .search(filters.search)
        .map((result) => result.item)
    : [...visible];

  return base.filter((event) => {
    if (
      filters.category !== AGENDA_ALL &&
      event.category !== filters.category
    ) {
      return false;
    }
    if (filters.status === AGENDA_ALL || !now) return true;
    return (
      agendaStatus(event, now) ===
      (filters.status === "Akan Datang" ? "upcoming" : "ongoing")
    );
  });
}

export function computeAgendaList(
  items: readonly AgendaEvent[],
  filters: AgendaListFilters,
  now: Date | null = null,
  fuse?: Fuse<AgendaEvent>,
): AgendaListState {
  const all = sortAgenda([...items]);
  const visible = now
    ? all.filter((event) => isAgendaVisible(event, now))
    : all;
  const categories = agendaCategories(visible);
  const filtered = filterAgendaList(visible, filters, now, fuse);
  return { all, visible, categories, filtered };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function nullableString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

export function parseAgendaEvents(value: unknown): AgendaEvent[] | null {
  if (!Array.isArray(value)) return null;
  const events: AgendaEvent[] = [];
  for (const raw of value) {
    const record = asRecord(raw);
    if (!record) continue;
    const slug = stringValue(record.slug);
    const title = stringValue(record.title);
    const date = stringValue(record.date);
    if (!slug || !title || !date) continue;
    const image = stringValue(record.image);
    events.push({
      slug,
      title,
      description: stringValue(record.description),
      date,
      end_date: nullableString(record.end_date),
      start_time: stringValue(record.start_time),
      end_time: nullableString(record.end_time),
      venue: stringValue(record.venue),
      location: stringValue(record.location),
      organization: stringValue(record.organization),
      category: stringValue(record.category),
      ...(image ? { image } : {}),
    });
  }
  return events;
}
