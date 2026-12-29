import { agendaStatus } from "@/lib/agenda";
import { agendaRelatedEvents } from "@/lib/agenda-detail";
import { parseAgendaEvents } from "@/lib/agenda-list";
import { formatDateID } from "@/lib/format";
import { createAgendaIcon } from "@/scripts/agenda-icons";
import type { AgendaEvent } from "@/types";

const PAST_BADGE_CLASS =
  "inline-block bg-white/15 text-white text-xs font-sans px-3 py-1";
const ONGOING_BADGE_CLASS =
  "inline-block bg-[#2E7D32] text-white text-xs font-sans px-3 py-1";

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function parsePayload(
  root: HTMLElement,
): { event: AgendaEvent; all: AgendaEvent[] } | null {
  const script = root.querySelector<HTMLScriptElement>(
    "[data-agenda-detail-data]",
  );
  if (!script) return null;
  let parsed: Record<string, unknown> | null;
  try {
    parsed = asRecord(JSON.parse(script.textContent ?? ""));
  } catch {
    return null;
  }
  if (!parsed) return null;
  const event = parseAgendaEvents([parsed.event])?.[0] ?? null;
  if (!event) return null;
  const all = parseAgendaEvents(parsed.all);
  if (!all) return null;
  return { event, all };
}

function createRelatedCard(event: AgendaEvent): HTMLAnchorElement {
  const link = document.createElement("a");
  link.setAttribute("href", `/agenda/${event.slug}/`);
  link.className = "group";

  const card = document.createElement("div");
  card.className =
    "bg-white border border-[#E5E5E5] hover:shadow-lg transition-shadow h-full p-5";

  const dateRow = document.createElement("p");
  dateRow.className =
    "font-sans text-xs text-[#6B6B6B] flex items-center gap-1.5 mb-3";
  dateRow.append(createAgendaIcon("calendar", 12, "text-[#8F6440]"));
  const time = document.createElement("time");
  time.setAttribute("datetime", event.date);
  time.textContent = formatDateID(event.date);
  dateRow.append(time);

  const title = document.createElement("h3");
  title.className =
    "font-serif text-base font-semibold text-[#1A1A1A] mb-2 line-clamp-2 group-hover:text-[#A42A28] transition-colors";
  title.textContent = event.title;

  const place = document.createElement("p");
  place.className = "font-sans text-xs text-[#6B6B6B] flex items-center gap-1";
  place.append(
    createAgendaIcon("map-pin", 12),
    document.createTextNode(event.venue || event.location),
  );

  card.append(dateRow, title, place);
  link.append(card);
  return link;
}

function setupAgendaDetail(
  root: HTMLElement,
  payload: { event: AgendaEvent; all: AgendaEvent[] },
): void {
  const { event, all } = payload;
  const badges = root.querySelector<HTMLElement>("[data-agenda-status-badges]");
  let relatedSection = root.querySelector<HTMLElement>("[data-agenda-related]");
  const relatedList = root.querySelector<HTMLElement>(
    "[data-agenda-related-list]",
  );

  let now = new Date();
  let lastStatusLabel: string | null =
    badges?.querySelector<HTMLElement>("[data-agenda-status]")?.textContent ??
    null;
  let lastRelatedKey: string | null = null;

  const renderStatus = () => {
    if (!badges) return;
    const status = agendaStatus(event, now);
    let label: string | null = null;
    let className = "";
    if (status === "past") {
      label = "Sudah berlangsung";
      className = PAST_BADGE_CLASS;
    } else if (status === "ongoing") {
      label = "Sedang berlangsung";
      className = ONGOING_BADGE_CLASS;
    }
    if (label === lastStatusLabel) return;
    lastStatusLabel = label;
    for (const existing of Array.from(
      badges.querySelectorAll<HTMLElement>("[data-agenda-status]"),
    )) {
      existing.remove();
    }
    if (!label) return;
    const badge = document.createElement("span");
    badge.className = className;
    badge.dataset.agendaStatus = "";
    badge.textContent = label;
    badges.insertBefore(badge, badges.firstChild);
  };

  const renderRelated = () => {
    const related = agendaRelatedEvents(all, event.slug, now);
    const key = related.map((item) => item.slug).join("\u0000");
    if (key === lastRelatedKey) return;
    lastRelatedKey = key;
    if (related.length === 0) {
      relatedSection?.remove();
      relatedSection = null;
      return;
    }
    if (!relatedSection || !relatedList) return;
    relatedList.replaceChildren(...related.map(createRelatedCard));
  };

  renderStatus();
  renderRelated();
  window.setInterval(() => {
    now = new Date();
    renderStatus();
    renderRelated();
  }, 60_000);
}

export function initAgendaDetail(root?: ParentNode): void {
  if (typeof document === "undefined") return;
  const scope = root ?? document;
  const roots =
    scope instanceof HTMLElement && scope.matches("[data-agenda-detail]")
      ? [scope]
      : Array.from(scope.querySelectorAll<HTMLElement>("[data-agenda-detail]"));
  for (const element of roots) {
    if (element.dataset.agendaDetailReady === "true") continue;
    const payload = parsePayload(element);
    if (!payload) continue;
    setupAgendaDetail(element, payload);
    element.dataset.agendaDetailReady = "true";
  }
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => initAgendaDetail(), {
      once: true,
    });
  } else {
    initAgendaDetail();
  }
}
