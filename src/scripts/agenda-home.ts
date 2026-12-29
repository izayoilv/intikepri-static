import { parseAgendaEvents, selectUpcomingAgenda } from "@/lib/agenda-list";
import { dayMonthShortID } from "@/lib/format";
import { createAgendaIcon } from "@/scripts/agenda-icons";
import { initReveal } from "@/scripts/reveal";
import type { AgendaEvent } from "@/types";

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function parsePayload(root: HTMLElement): AgendaEvent[] | null {
  const script = root.querySelector<HTMLScriptElement>(
    "[data-agenda-home-data]",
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

function createHomeEventLink(event: AgendaEvent): HTMLAnchorElement {
  const link = document.createElement("a");
  link.setAttribute("href", `/agenda/${event.slug}/`);
  link.className =
    "agenda-reveal group relative flex items-center gap-4 md:gap-5 pl-5 md:pl-6 py-3.5";
  link.dataset.reveal = "";

  const dot = document.createElement("span");
  dot.className =
    "absolute -left-[5px] top-1/2 -translate-y-1/2 w-2.5 h-2.5 bg-[#A42A28] rounded-full ring-4 ring-[#FAF6EF] group-hover:scale-125 transition-transform";

  const { day, month } = dayMonthShortID(event.date);
  const timeWrap = document.createElement("time");
  timeWrap.setAttribute("datetime", event.date);
  timeWrap.className =
    "flex-shrink-0 w-12 bg-white border border-[#E5E5E5] group-hover:border-[#A42A28]/40 transition-colors text-center py-1.5";
  const dayEl = document.createElement("p");
  dayEl.className = "font-serif text-lg font-bold text-[#A42A28] leading-none";
  dayEl.textContent = day;
  const monthEl = document.createElement("p");
  monthEl.className =
    "font-sans text-[9px] tracking-widest uppercase text-[#6B6B6B] mt-0.5";
  monthEl.textContent = month;
  timeWrap.append(dayEl, monthEl);

  const body = document.createElement("div");
  body.className = "min-w-0 flex-1";

  const title = document.createElement("h3");
  title.className =
    "font-serif text-base md:text-lg font-semibold text-[#1A1A1A] truncate group-hover:text-[#A42A28] transition-colors";
  title.textContent = event.title;

  const meta = document.createElement("p");
  meta.className =
    "font-sans text-xs text-[#6B6B6B] mt-0.5 flex items-center gap-x-3 gap-y-0.5 truncate";
  if (event.start_time) {
    const time = document.createElement("span");
    time.className = "flex items-center gap-1 flex-shrink-0";
    time.append(
      createAgendaIcon("clock", 11),
      document.createTextNode(
        `${event.start_time}${event.end_time ? ` – ${event.end_time}` : ""}`,
      ),
    );
    meta.append(time);
  }
  const place = document.createElement("span");
  place.className = "flex items-center gap-1 truncate";
  const placeText = document.createElement("span");
  placeText.className = "truncate";
  placeText.textContent = event.venue || event.location;
  place.append(createAgendaIcon("map-pin", 11, "flex-shrink-0"), placeText);
  meta.append(place);

  body.append(title, meta);
  link.append(
    dot,
    timeWrap,
    body,
    createAgendaIcon(
      "arrow-right",
      15,
      "flex-shrink-0 text-[#CCCCCC] group-hover:text-[#A42A28] group-hover:translate-x-0.5 transition-all",
    ),
  );
  return link;
}

function setupAgendaHome(root: HTMLElement, items: AgendaEvent[]): void {
  const list = root.querySelector<HTMLElement>("[data-agenda-home-list]");
  if (!list) return;

  let now = new Date();
  let intervalId: number | null = null;
  let lastKey: string | null = null;

  const stop = () => {
    if (intervalId !== null) {
      window.clearInterval(intervalId);
      intervalId = null;
    }
  };

  const render = () => {
    const events = selectUpcomingAgenda(items, now, 3);
    if (events.length === 0) {
      root.remove();
      stop();
      return;
    }
    const desiredHrefs = events.map((event) => `/agenda/${event.slug}/`);
    const currentHrefs = Array.from(
      list.querySelectorAll<HTMLAnchorElement>("a"),
    ).map((link) => link.getAttribute("href") ?? "");
    const key = desiredHrefs.join("\u0000");
    if (currentHrefs.join("\u0000") === key) {
      lastKey = key;
      return;
    }
    if (key === lastKey) return;
    lastKey = key;
    list.replaceChildren(...events.map(createHomeEventLink));
    initReveal(list);
  };

  render();
  if (root.isConnected) {
    intervalId = window.setInterval(() => {
      now = new Date();
      render();
    }, 60_000);
  }
}

export function initAgendaHome(root?: ParentNode): void {
  if (typeof document === "undefined") return;
  const scope = root ?? document;
  const sections =
    scope instanceof HTMLElement && scope.matches("[data-agenda-home]")
      ? [scope]
      : Array.from(scope.querySelectorAll<HTMLElement>("[data-agenda-home]"));
  for (const section of sections) {
    if (section.dataset.agendaHomeReady === "true") continue;
    const items = parsePayload(section);
    if (!items) continue;
    setupAgendaHome(section, items);
    section.dataset.agendaHomeReady = "true";
  }
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => initAgendaHome(), {
      once: true,
    });
  } else {
    initAgendaHome();
  }
}
