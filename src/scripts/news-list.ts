import { formatDateID } from "@/lib/format";
import { imageSrcSet } from "@/lib/images";
import {
  ALL_FILTER,
  computeNewsList,
  createNewsSearch,
  type NewsListState,
  pageHref,
} from "@/lib/news-list";
import type { NewsSummary } from "@/types";

const SVG_NS = "http://www.w3.org/2000/svg";
const PAGER_BTN =
  "inline-flex w-10 h-10 items-center justify-center border border-[#DDDDDD] text-[#333333] disabled:opacity-30 hover:border-[#111111]";

interface NewsListPayload {
  items: NewsSummary[];
  initialPage: number;
  locations: string[];
  organizations: string[];
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function parsePayload(section: HTMLElement): NewsListPayload | null {
  const script = section.querySelector<HTMLScriptElement>(
    "[data-news-list-data]",
  );
  if (!script) return null;
  let parsed: Record<string, unknown> | null;
  try {
    parsed = asRecord(JSON.parse(script.textContent ?? ""));
  } catch {
    return null;
  }
  if (!parsed) return null;

  const items: NewsSummary[] = [];
  if (Array.isArray(parsed.items)) {
    for (const raw of parsed.items) {
      const record = asRecord(raw);
      if (!record) continue;
      const item: NewsSummary = {
        title: stringValue(record.title),
        slug: stringValue(record.slug),
        image: stringValue(record.image),
        location: stringValue(record.location),
        organization: stringValue(record.organization),
        author: stringValue(record.author),
        date: stringValue(record.date),
        excerpt: stringValue(record.excerpt),
      };
      if (item.title && item.slug) items.push(item);
    }
  }

  const initialPage =
    typeof parsed.initialPage === "number" &&
    Number.isInteger(parsed.initialPage) &&
    parsed.initialPage >= 1
      ? parsed.initialPage
      : 1;
  const locations = Array.isArray(parsed.locations)
    ? parsed.locations.filter(
        (value): value is string => typeof value === "string",
      )
    : [];
  const organizations = Array.isArray(parsed.organizations)
    ? parsed.organizations.filter(
        (value): value is string => typeof value === "string",
      )
    : [];

  return { items, initialPage, locations, organizations };
}

function svgNode<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string>,
): SVGElementTagNameMap[K] {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) {
    element.setAttribute(name, value);
  }
  return element;
}

function createIcon(
  name: "calendar" | "chevron-left" | "chevron-right",
  size: number,
): SVGSVGElement {
  const svg = svgNode("svg", {
    xmlns: SVG_NS,
    width: String(size),
    height: String(size),
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "2",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    class: `lucide lucide-${name}`,
    "aria-hidden": "true",
  });
  if (name === "calendar") {
    svg.append(
      svgNode("path", { d: "M8 2v3" }),
      svgNode("path", { d: "M16 2v3" }),
      svgNode("rect", {
        x: "3",
        y: "3",
        width: "18",
        height: "18",
        rx: "2",
      }),
      svgNode("path", { d: "M3 9h18" }),
    );
  } else if (name === "chevron-left") {
    svg.append(svgNode("path", { d: "m15 18-6-6 6-6" }));
  } else {
    svg.append(svgNode("path", { d: "m9 18 6-6-6-6" }));
  }
  return svg;
}

function createImage(options: {
  src: string;
  alt: string;
  className: string;
  sizes: string;
  priority?: boolean;
}): HTMLImageElement {
  const img = document.createElement("img");
  img.setAttribute("src", options.src);
  img.setAttribute("alt", options.alt);
  img.setAttribute("class", options.className);
  img.setAttribute("loading", options.priority ? "eager" : "lazy");
  if (options.priority) img.setAttribute("fetchpriority", "high");
  img.setAttribute("decoding", "async");
  const srcset = imageSrcSet(options.src);
  if (srcset) {
    img.setAttribute("srcset", srcset);
    img.setAttribute("sizes", options.sizes);
  }
  return img;
}

function createKicker(text: string): HTMLSpanElement {
  const span = document.createElement("span");
  span.className =
    "inline-block font-sans text-[11px] font-bold tracking-[0.14em] uppercase text-[#A42A28]";
  span.textContent = text;
  return span;
}

function createOrganizationLabel(text: string): HTMLSpanElement {
  const span = document.createElement("span");
  span.className =
    "font-sans text-[11px] uppercase tracking-wider text-[#6B6B6B]";
  span.textContent = text;
  return span;
}

function createMeta(
  item: NewsSummary,
  showAuthor: boolean,
): HTMLParagraphElement {
  const meta = document.createElement("p");
  meta.className =
    "font-sans text-xs flex items-center gap-1.5 text-[#6B6B6B] min-w-0";
  const icon = createIcon("calendar", 12);
  icon.setAttribute("class", "lucide lucide-calendar flex-shrink-0");
  meta.append(icon);

  const time = document.createElement("time");
  time.setAttribute("datetime", item.date);
  time.className = "whitespace-nowrap";
  time.textContent = formatDateID(item.date);
  meta.append(time);

  if (showAuthor && item.author) {
    const separator = document.createElement("span");
    separator.setAttribute("aria-hidden", "true");
    separator.textContent = "·";
    const author = document.createElement("span");
    author.className = "truncate";
    author.textContent = item.author;
    meta.append(separator, author);
  }
  return meta;
}

function createLead(item: NewsSummary): HTMLAnchorElement {
  const link = document.createElement("a");
  link.setAttribute("href", `/berita/${item.slug}/`);
  link.className =
    "group grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 pb-8 mb-8 border-b border-[#E5E5E5]";

  const imageWrap = document.createElement("div");
  imageWrap.className =
    "relative lg:col-span-7 aspect-[16/10] overflow-hidden bg-[#EEEEEE]";
  imageWrap.append(
    createImage({
      src: item.image,
      alt: item.title,
      className:
        "absolute inset-0 h-full w-full object-cover group-hover:scale-105 transition-transform duration-500",
      sizes: "(max-width: 1024px) 100vw, 58vw",
      priority: true,
    }),
  );

  const body = document.createElement("div");
  body.className = "lg:col-span-5 flex flex-col justify-center min-w-0";

  const kickers = document.createElement("div");
  kickers.className = "flex items-center gap-2 mb-3";
  kickers.append(
    createKicker(item.location),
    createOrganizationLabel(item.organization),
  );

  const title = document.createElement("h2");
  title.className =
    "font-serif text-2xl md:text-[2rem] font-bold text-[#111111] leading-[1.2] mb-3 group-hover:text-[#A42A28] transition-colors";
  title.textContent = item.title;

  const excerpt = document.createElement("p");
  excerpt.className =
    "font-sans text-sm md:text-[15px] text-[#444444] leading-relaxed mb-4 line-clamp-3";
  excerpt.textContent = item.excerpt;

  body.append(kickers, title, excerpt, createMeta(item, true));
  link.append(imageWrap, body);
  return link;
}

function createSecondary(items: NewsSummary[]): HTMLDivElement {
  const grid = document.createElement("div");
  grid.className =
    "grid grid-cols-1 md:grid-cols-3 gap-x-6 gap-y-5 pb-8 mb-2 border-b border-[#E5E5E5]";

  for (const item of items) {
    const link = document.createElement("a");
    link.setAttribute("href", `/berita/${item.slug}/`);
    link.className = "group flex gap-3 md:block";

    const imageWrap = document.createElement("div");
    imageWrap.className =
      "relative w-[38%] max-w-44 md:w-full md:max-w-none flex-shrink-0 aspect-[16/10] overflow-hidden bg-[#EEEEEE]";
    imageWrap.append(
      createImage({
        src: item.image,
        alt: "",
        className:
          "absolute inset-0 h-full w-full object-cover group-hover:scale-105 transition-transform duration-500",
        sizes: "(max-width: 768px) 38vw, 33vw",
      }),
    );

    const body = document.createElement("div");
    body.className = "min-w-0 flex-1 md:mt-3";

    const kickers = document.createElement("div");
    kickers.className = "flex items-center gap-2 mb-1.5";
    kickers.append(createKicker(item.location));

    const title = document.createElement("h2");
    title.className =
      "font-serif text-base md:text-lg font-bold text-[#111111] leading-snug line-clamp-3 md:line-clamp-2 group-hover:text-[#A42A28] transition-colors";
    title.textContent = item.title;

    const metaWrap = document.createElement("div");
    metaWrap.className = "mt-2";
    metaWrap.append(createMeta(item, false));

    body.append(kickers, title, metaWrap);
    link.append(imageWrap, body);
    grid.append(link);
  }
  return grid;
}

function createRest(
  items: NewsSummary[],
  isFrontPage: boolean,
): HTMLDivElement {
  const wrapper = document.createElement("div");
  if (isFrontPage) wrapper.className = "mt-8";

  if (isFrontPage) {
    const heading = document.createElement("h2");
    heading.className =
      "font-serif text-xl md:text-2xl font-bold text-[#111111] mb-2 flex items-center gap-3";
    const square = document.createElement("span");
    square.className = "w-2.5 h-2.5 bg-[#A42A28] flex-shrink-0";
    heading.append(square, document.createTextNode("Berita Lainnya"));
    wrapper.append(heading);
  }

  const list = document.createElement("div");
  for (const item of items) {
    const link = document.createElement("a");
    link.setAttribute("href", `/berita/${item.slug}/`);
    link.className = "group flex gap-4 py-5 border-b border-[#E5E5E5]";

    const body = document.createElement("div");
    body.className = "min-w-0 flex-1";

    const kickers = document.createElement("div");
    kickers.className = "flex items-center gap-2 mb-1.5";
    kickers.append(
      createKicker(item.location),
      createOrganizationLabel(item.organization),
    );

    const title = document.createElement("h3");
    title.className =
      "font-serif text-lg md:text-xl font-bold text-[#111111] leading-snug line-clamp-2 group-hover:text-[#A42A28] transition-colors";
    title.textContent = item.title;

    const excerpt = document.createElement("p");
    excerpt.className =
      "hidden md:block font-sans text-sm text-[#555555] leading-relaxed mt-1.5 line-clamp-2";
    excerpt.textContent = item.excerpt;

    const metaWrap = document.createElement("div");
    metaWrap.className = "mt-2";
    metaWrap.append(createMeta(item, false));

    body.append(kickers, title, excerpt, metaWrap);

    const imageWrap = document.createElement("div");
    imageWrap.className =
      "relative w-28 sm:w-40 md:w-52 flex-shrink-0 aspect-[16/10] overflow-hidden bg-[#EEEEEE] self-start";
    imageWrap.append(
      createImage({
        src: item.image,
        alt: "",
        className:
          "absolute inset-0 h-full w-full object-cover group-hover:scale-105 transition-transform duration-500",
        sizes: "208px",
      }),
    );

    link.append(body, imageWrap);
    list.append(link);
  }

  wrapper.append(list);
  return wrapper;
}

function createPagerButton(
  action: "prev" | "next",
  label: string,
  disabled: boolean,
): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = PAGER_BTN;
  button.disabled = disabled;
  button.setAttribute("aria-label", label);
  button.dataset.newsPagerAction = action;
  button.append(
    createIcon(action === "prev" ? "chevron-left" : "chevron-right", 16),
  );
  return button;
}

function createPagerLink(
  action: "prev" | "next",
  label: string,
  href: string,
): HTMLAnchorElement {
  const link = document.createElement("a");
  link.setAttribute("href", href);
  link.className = PAGER_BTN;
  link.setAttribute("aria-label", label);
  link.append(
    createIcon(action === "prev" ? "chevron-left" : "chevron-right", 16),
  );
  return link;
}

function createPagerDisabled(action: "prev" | "next"): HTMLSpanElement {
  const span = document.createElement("span");
  span.className = `${PAGER_BTN} opacity-30`;
  span.setAttribute("aria-hidden", "true");
  span.append(
    createIcon(action === "prev" ? "chevron-left" : "chevron-right", 16),
  );
  return span;
}

function setupNewsList(
  section: HTMLElement,
  payload: NewsListPayload,
): boolean {
  const searchInput =
    section.querySelector<HTMLInputElement>("[data-news-search]");
  const locationSelect = section.querySelector<HTMLSelectElement>(
    "[data-news-location]",
  );
  const organizationSelect = section.querySelector<HTMLSelectElement>(
    "[data-news-organization]",
  );
  const countEl = section.querySelector<HTMLElement>("[data-news-count]");
  const resultsEl = section.querySelector<HTMLElement>("[data-news-results]");
  if (
    !searchInput ||
    !locationSelect ||
    !organizationSelect ||
    !countEl ||
    !resultsEl
  ) {
    return false;
  }

  const fuse = createNewsSearch(payload.items);
  const initialLocation =
    payload.locations.length > 0
      ? payload.locations.includes(locationSelect.value)
        ? locationSelect.value
        : (payload.locations[0] ?? ALL_FILTER)
      : locationSelect.value || ALL_FILTER;
  const initialOrganization =
    payload.organizations.length > 0
      ? payload.organizations.includes(organizationSelect.value)
        ? organizationSelect.value
        : (payload.organizations[0] ?? ALL_FILTER)
      : organizationSelect.value || ALL_FILTER;

  const state = {
    search: searchInput.value,
    location: initialLocation,
    organization: initialOrganization,
    page: payload.initialPage,
  };
  let lastState: NewsListState<NewsSummary> = computeNewsList(
    payload.items,
    state,
    fuse,
  );
  let nav = section.querySelector<HTMLElement>("[data-news-pager]");
  const resultsParent = resultsEl.parentElement;

  const bindPager = (pager: HTMLElement) => {
    if (pager.dataset.newsPagerReady === "true") return;
    pager.dataset.newsPagerReady = "true";
    pager.addEventListener("click", onPagerClick);
  };

  const getPager = (): HTMLElement => {
    if (!nav) {
      nav = document.createElement("nav");
      nav.dataset.newsPager = "";
      nav.setAttribute("aria-label", "Navigasi halaman berita");
      nav.className = "flex items-center justify-center gap-4 mt-12";
    }
    bindPager(nav);
    if (!nav.isConnected && resultsParent) resultsParent.append(nav);
    return nav;
  };

  const renderPager = (computed: NewsListState<NewsSummary>) => {
    if (computed.totalPages <= 1) {
      nav?.remove();
      return;
    }
    const pager = getPager();
    const active = document.activeElement;
    const activeAction =
      active instanceof HTMLElement && pager.contains(active)
        ? active.dataset.newsPagerAction
        : undefined;

    const prev = computed.filtersActive
      ? createPagerButton(
          "prev",
          "Halaman sebelumnya",
          computed.currentPage === 1,
        )
      : computed.currentPage > 1
        ? createPagerLink(
            "prev",
            "Halaman sebelumnya",
            pageHref(computed.currentPage - 1),
          )
        : createPagerDisabled("prev");

    const indicator = document.createElement("span");
    indicator.className = "font-sans text-sm text-[#333333]";
    indicator.textContent = `Halaman ${computed.currentPage} dari ${computed.totalPages}`;

    const next = computed.filtersActive
      ? createPagerButton(
          "next",
          "Halaman berikutnya",
          computed.currentPage === computed.totalPages,
        )
      : computed.currentPage < computed.totalPages
        ? createPagerLink(
            "next",
            "Halaman berikutnya",
            pageHref(computed.currentPage + 1),
          )
        : createPagerDisabled("next");

    pager.replaceChildren(prev, indicator, next);

    if (activeAction) {
      const focused = pager.querySelector<HTMLButtonElement>(
        `[data-news-pager-action="${activeAction}"]`,
      );
      if (focused && !focused.disabled) focused.focus();
    }
  };

  const renderResults = (computed: NewsListState<NewsSummary>) => {
    if (computed.items.length === 0) {
      const empty = document.createElement("p");
      empty.className = "text-center text-[#6B6B6B] font-sans py-20";
      empty.textContent = "Tidak ada berita yang cocok.";
      resultsEl.replaceChildren(empty);
      return;
    }
    const nodes: Node[] = [];
    if (computed.lead) nodes.push(createLead(computed.lead));
    if (computed.secondary.length > 0) {
      nodes.push(createSecondary(computed.secondary));
    }
    if (computed.rest.length > 0) {
      nodes.push(createRest(computed.rest, computed.isFrontPage));
    }
    resultsEl.replaceChildren(...nodes);
  };

  const render = () => {
    const computed = computeNewsList(payload.items, state, fuse);
    lastState = computed;
    countEl.textContent = `${computed.filtered.length} berita ditemukan`;
    renderResults(computed);
    renderPager(computed);
  };

  function onPagerClick(event: MouseEvent) {
    const target =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>("[data-news-pager-action]")
        : null;
    if (!target || target.hasAttribute("disabled")) return;
    const action = target.dataset.newsPagerAction;
    if (action === "prev") {
      state.page = Math.max(1, lastState.currentPage - 1);
    } else if (action === "next") {
      state.page = Math.min(lastState.totalPages, lastState.currentPage + 1);
    } else {
      return;
    }
    render();
  }

  if (nav) bindPager(nav);

  searchInput.addEventListener("input", () => {
    state.search = searchInput.value;
    state.page = 1;
    render();
  });
  locationSelect.addEventListener("change", () => {
    state.location = locationSelect.value;
    state.page = 1;
    render();
  });
  organizationSelect.addEventListener("change", () => {
    state.organization = organizationSelect.value;
    state.page = 1;
    render();
  });

  return true;
}

export function initNewsList(root?: ParentNode): void {
  if (typeof document === "undefined") return;
  const scope = root ?? document;
  const sections =
    scope instanceof HTMLElement && scope.matches("[data-news-list]")
      ? [scope]
      : Array.from(scope.querySelectorAll<HTMLElement>("[data-news-list]"));
  for (const section of sections) {
    if (section.dataset.newsListReady === "true") continue;
    const payload = parsePayload(section);
    if (!payload) continue;
    if (setupNewsList(section, payload)) {
      section.dataset.newsListReady = "true";
    }
  }
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => initNewsList(), {
      once: true,
    });
  } else {
    initNewsList();
  }
}
