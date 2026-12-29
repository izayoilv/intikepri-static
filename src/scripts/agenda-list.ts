import { agendaStatus } from "@/lib/agenda";
import {
  AGENDA_ALL,
  type AgendaListFilters,
  type AgendaStatusFilter,
  computeAgendaList,
  groupAgendaByMonth,
  parseAgendaEvents,
} from "@/lib/agenda-list";
import { dayMonthShortID } from "@/lib/format";
import { createAgendaIcon } from "@/scripts/agenda-icons";
import type { AgendaEvent } from "@/types";

const CARD_CLASS =
  "group flex gap-4 md:gap-6 bg-white border border-[#E5E5E5] hover:border-[#A42A28]/40 hover:shadow-lg transition-all p-4 md:p-5";
const CATEGORY_CLASS =
  "inline-block bg-[#A42A28]/10 text-[#A42A28] text-[10px] font-sans px-2 py-0.5";
const ONGOING_BADGE_CLASS =
  "inline-block bg-[#2E7D32]/10 text-[#2E7D32] text-[10px] font-sans px-2 py-0.5";
const UPCOMING_BADGE_CLASS =
  "inline-block bg-[#C8956C]/15 text-[#8F6440] text-[10px] font-sans px-2 py-0.5";

function isAgendaStatusFilter(value: string): value is AgendaStatusFilter {
  return (
    value === "Semua" ||
    value === "Akan Datang" ||
    value === "Sedang Berlangsung"
  );
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function parsePayload(section: HTMLElement): AgendaEvent[] | null {
  const script = section.querySelector<HTMLScriptElement>(
    "[data-agenda-list-data]",
  );
  if (!script) return null;
  let parsed: Record<string, unknown> | null;
  try {
    parsed = asRecord(JSON.parse(script.textContent ?? ""));
  } catch {
    return null;
  }
  if (!parsed) return null;
  return parseAgendaEvents(parsed.items);
}

function createEmptyState(visibleCount: number): HTMLDivElement {
  const wrapper = document.createElement("div");
  wrapper.className = "text-center py-20";

  const icon = createAgendaIcon("calendar", 40, "mx-auto text-[#E5E5E5] mb-4");
  const message = document.createElement("p");
  message.className = "text-[#6B6B6B] font-sans";
  message.textContent =
    visibleCount === 0
      ? "Belum ada agenda terjadwal."
      : "Tidak ada agenda yang cocok.";

  wrapper.append(icon, message);
  return wrapper;
}

function createStatusBadge(
  label: "Akan Datang" | "Sedang Berlangsung",
): HTMLSpanElement {
  const span = document.createElement("span");
  span.className =
    label === "Sedang Berlangsung" ? ONGOING_BADGE_CLASS : UPCOMING_BADGE_CLASS;
  span.dataset.agendaStatus = "";
  span.textContent = label;
  return span;
}

function createAgendaCard(
  event: AgendaEvent,
  status: ReturnType<typeof agendaStatus> | null,
): HTMLAnchorElement {
  const link = document.createElement("a");
  link.setAttribute("href", `/agenda/${event.slug}/`);
  link.className = CARD_CLASS;

  const { day, month } = dayMonthShortID(event.date);
  const time = document.createElement("time");
  time.setAttribute("datetime", event.date);
  time.className =
    "flex-shrink-0 w-14 text-center border-r border-[#E5E5E5] pr-4";
  const dayEl = document.createElement("p");
  dayEl.className =
    "font-serif text-2xl md:text-3xl font-bold text-[#A42A28] leading-none";
  dayEl.textContent = day;
  const monthEl = document.createElement("p");
  monthEl.className =
    "font-sans text-[10px] tracking-widest uppercase text-[#6B6B6B] mt-1";
  monthEl.textContent = month;
  time.append(dayEl, monthEl);

  const body = document.createElement("div");
  body.className = "min-w-0 flex-1";

  const badges = document.createElement("div");
  badges.className = "flex flex-wrap items-center gap-2 mb-1.5";
  if (event.category) {
    const category = document.createElement("span");
    category.className = CATEGORY_CLASS;
    category.textContent = event.category;
    badges.append(category);
  }
  if (status === "ongoing") {
    badges.append(createStatusBadge("Sedang Berlangsung"));
  } else if (status === "upcoming") {
    badges.append(createStatusBadge("Akan Datang"));
  }

  const title = document.createElement("h2");
  title.className =
    "font-serif text-base md:text-lg font-semibold text-[#1A1A1A] line-clamp-2 group-hover:text-[#A42A28] transition-colors";
  title.textContent = event.title;

  const meta = document.createElement("p");
  meta.className =
    "font-sans text-xs text-[#6B6B6B] mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1";
  if (event.start_time) {
    const timeWrap = document.createElement("span");
    timeWrap.className = "flex items-center gap-1";
    const text = document.createTextNode(
      `${event.start_time}${event.end_time ? ` – ${event.end_time}` : ""}`,
    );
    timeWrap.append(createAgendaIcon("clock", 12), text);
    meta.append(timeWrap);
  }
  const placeWrap = document.createElement("span");
  placeWrap.className = "flex items-center gap-1";
  placeWrap.append(
    createAgendaIcon("map-pin", 12),
    document.createTextNode(event.venue || event.location),
  );
  meta.append(placeWrap);

  body.append(badges, title, meta);
  link.append(
    time,
    body,
    createAgendaIcon(
      "chevron-right",
      18,
      "self-center flex-shrink-0 text-[#DDDDDD] group-hover:text-[#A42A28] transition-colors",
    ),
  );
  return link;
}

function createTimeline(events: AgendaEvent[], now: Date): HTMLDivElement {
  const root = document.createElement("div");
  root.className = "relative border-l border-[#E5E5E5] ml-2 md:ml-4";
  root.dataset.agendaTimeline = "";

  for (const [month, monthEvents] of groupAgendaByMonth(events)) {
    const group = document.createElement("div");
    group.className = "mb-10 last:mb-0";

    const header = document.createElement("div");
    header.className = "relative mb-5 -ml-[7px]";
    const dot = document.createElement("span");
    dot.className =
      "inline-block w-3 h-3 bg-[#A42A28] rounded-full align-middle";
    const label = document.createElement("span");
    label.className =
      "ml-3 font-sans text-xs tracking-[0.2em] uppercase text-[#6B6B6B]";
    label.dataset.agendaMonth = "";
    label.textContent = month;
    header.append(dot, label);

    const list = document.createElement("div");
    list.className = "space-y-4 pl-6 md:pl-8";
    for (const event of monthEvents) {
      list.append(createAgendaCard(event, agendaStatus(event, now)));
    }

    group.append(header, list);
    root.append(group);
  }
  return root;
}

function setupAgendaList(section: HTMLElement, items: AgendaEvent[]): boolean {
  const searchInput = section.querySelector<HTMLInputElement>(
    "[data-agenda-search]",
  );
  const statusSelect = section.querySelector<HTMLSelectElement>(
    "[data-agenda-status-filter]",
  );
  const countEl = section.querySelector<HTMLElement>("[data-agenda-count]");
  const resultsEl = section.querySelector<HTMLElement>("[data-agenda-results]");
  if (!searchInput || !statusSelect || !countEl || !resultsEl) return false;

  let categoryWrap = section.querySelector<HTMLElement>(
    "[data-agenda-category-wrap]",
  );
  let categorySelect = section.querySelector<HTMLSelectElement>(
    "[data-agenda-category]",
  );

  const initialStatus = statusSelect.value;
  const state: AgendaListFilters = {
    search: searchInput.value,
    category: categorySelect?.value || AGENDA_ALL,
    status: isAgendaStatusFilter(initialStatus) ? initialStatus : AGENDA_ALL,
  };

  let now = new Date();
  let lastKey: string | null = null;
  let lastCategoriesKey: string | null = categorySelect
    ? Array.from(categorySelect.options)
        .map((option) => option.value)
        .join("\u0000")
    : null;

  const updateCategories = (categories: string[]) => {
    if (!categoryWrap || !categorySelect) return;
    if (categories.length <= 2) {
      categoryWrap.remove();
      categoryWrap = null;
      categorySelect = null;
      lastCategoriesKey = null;
      return;
    }
    const key = categories.join("\u0000");
    if (key !== lastCategoriesKey) {
      lastCategoriesKey = key;
      categorySelect.replaceChildren(
        ...categories.map((category) => {
          const option = document.createElement("option");
          option.value = category;
          option.textContent =
            category === AGENDA_ALL ? "Semua Kategori" : category;
          return option;
        }),
      );
    }
    categorySelect.value = categories.includes(state.category)
      ? state.category
      : AGENDA_ALL;
  };

  const render = () => {
    let computed = computeAgendaList(items, state, now);
    if (
      state.category !== AGENDA_ALL &&
      !computed.categories.includes(state.category)
    ) {
      state.category = AGENDA_ALL;
      computed = computeAgendaList(items, state, now);
    }
    const key = JSON.stringify({
      count: computed.filtered.length,
      visible: computed.visible.length,
      categories: computed.categories,
      events: computed.filtered.map((event) => [
        event.slug,
        agendaStatus(event, now),
      ]),
    });
    if (key === lastKey) return;
    lastKey = key;

    countEl.textContent = `${computed.filtered.length} agenda ditemukan`;
    updateCategories(computed.categories);
    resultsEl.replaceChildren(
      computed.filtered.length === 0
        ? createEmptyState(computed.visible.length)
        : createTimeline(computed.filtered, now),
    );
  };

  searchInput.addEventListener("input", () => {
    state.search = searchInput.value;
    render();
  });
  statusSelect.addEventListener("change", () => {
    const value = statusSelect.value;
    state.status = isAgendaStatusFilter(value) ? value : AGENDA_ALL;
    render();
  });
  if (categorySelect) {
    const select = categorySelect;
    select.addEventListener("change", () => {
      state.category = select.value || AGENDA_ALL;
      render();
    });
  }

  render();
  window.setInterval(() => {
    now = new Date();
    render();
  }, 60_000);
  return true;
}

export function initAgendaList(root?: ParentNode): void {
  if (typeof document === "undefined") return;
  const scope = root ?? document;
  const sections =
    scope instanceof HTMLElement && scope.matches("[data-agenda-list]")
      ? [scope]
      : Array.from(scope.querySelectorAll<HTMLElement>("[data-agenda-list]"));
  for (const section of sections) {
    if (section.dataset.agendaListReady === "true") continue;
    const items = parsePayload(section);
    if (!items) continue;
    if (setupAgendaList(section, items)) {
      section.dataset.agendaListReady = "true";
    }
  }
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => initAgendaList(), {
      once: true,
    });
  } else {
    initAgendaList();
  }
}
