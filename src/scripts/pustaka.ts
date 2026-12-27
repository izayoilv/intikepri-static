import { formatDateID } from "@/lib/format";
import { imageSrcSet } from "@/lib/images";
import {
  clampDocumentPage,
  createPustakaDocumentSearch,
  createPustakaVideoSearch,
  documentPageItems,
  documentTotalPages,
  fallbackYoutubeThumbnail,
  filterPustakaSearch,
  formatBytes,
  parsePustakaDocuments,
  parsePustakaVideos,
  youtubeEmbedUrl,
  youtubeThumbUrl,
} from "@/lib/pustaka";
import { restoreFocus, trapDialogFocus } from "@/scripts/dialog";
import {
  createPustakaIcon,
  type PustakaIconName,
} from "@/scripts/pustaka-icons";
import type { DocumentItem, VideoItem } from "@/types";

const TAB_BASE = "inline-flex items-center gap-2 px-5 py-2.5 font-sans text-sm";
const VIDEO_TAB_ACTIVE = `${TAB_BASE} transition-colors bg-[#1A1A1A] text-white`;
const VIDEO_TAB_INACTIVE = `${TAB_BASE} transition-colors bg-white text-[#666666] hover:text-[#1A1A1A]`;
const DOC_TAB_ACTIVE = `${TAB_BASE} border-l border-[#E5E5E5] transition-colors bg-[#1A1A1A] text-white`;
const DOC_TAB_INACTIVE = `${TAB_BASE} border-l border-[#E5E5E5] transition-colors bg-white text-[#666666] hover:text-[#1A1A1A]`;
const COUNT_ACTIVE = "text-white/60";
const COUNT_INACTIVE = "text-[#767676]";
const PAGINATION_CLASS = "flex items-center justify-center gap-4 mt-12";
const PAGINATION_BUTTON_CLASS =
  "p-2 border border-[#E5E5E5] text-[#666666] disabled:opacity-30 hover:border-[#A42A28]/40";

interface PustakaPayload {
  videos: VideoItem[];
  documents: DocumentItem[];
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function parsePayload(section: HTMLElement): PustakaPayload | null {
  const script = section.querySelector<HTMLScriptElement>(
    "[data-pustaka-data]",
  );
  if (!script) return null;
  let parsed: Record<string, unknown> | null;
  try {
    parsed = asRecord(JSON.parse(script.textContent ?? ""));
  } catch {
    return null;
  }
  if (!parsed) return null;
  const videos = parsePustakaVideos(parsed.videos);
  const documents = parsePustakaDocuments(parsed.documents);
  if (!videos || !documents) return null;
  return { videos, documents };
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function createTime(raw: string): HTMLTimeElement {
  const time = document.createElement("time");
  time.dateTime = raw;
  time.textContent = formatDateID(raw);
  return time;
}

function createEmptyState(
  iconName: PustakaIconName,
  message: string,
): HTMLDivElement {
  const wrapper = el("div", "text-center py-20");
  wrapper.append(
    createPustakaIcon(iconName, 40, "mx-auto text-[#E5E5E5] mb-4"),
  );
  wrapper.append(el("p", "text-[#6B6B6B] font-sans", message));
  return wrapper;
}

function createThumbImage(
  video: VideoItem,
  className: string,
  quality: "maxres" | "hq",
): HTMLImageElement {
  const image = document.createElement("img");
  image.src = youtubeThumbUrl(video.youtube_id, quality) ?? "";
  image.alt = video.title;
  image.loading = "lazy";
  image.decoding = "async";
  image.className = className;
  image.dataset.pustakaThumb = "";
  image.dataset.pustakaVideoId = video.youtube_id;
  if (quality === "maxres") {
    image.addEventListener("error", () => {
      const current = image.getAttribute("src") ?? image.src;
      const fallback = fallbackYoutubeThumbnail(current, video.youtube_id);
      if (!fallback) return;
      image.src = fallback;
    });
  }
  return image;
}

function createVideoMeta(
  video: VideoItem,
  className: string,
): HTMLParagraphElement {
  const meta = el("p", className);
  meta.append(
    createPustakaIcon("lucide:calendar", 12),
    document.createTextNode(" "),
    createTime(video.date),
  );
  return meta;
}

function createFeaturedVideo(
  video: VideoItem,
  index: number,
): HTMLButtonElement {
  const button = el("button", "group w-full mb-6 text-left");
  button.type = "button";
  button.dataset.pustakaVideoIndex = String(index);
  button.setAttribute("aria-label", `Putar video: ${video.title}`);

  const frame = el(
    "div",
    "relative w-full aspect-video sm:max-h-[480px] bg-[#1A1A1A] overflow-hidden",
  );
  frame.append(
    createThumbImage(
      video,
      "absolute inset-0 h-full w-full object-cover group-hover:scale-105 transition-transform duration-500",
      "maxres",
    ),
    el(
      "div",
      "hidden sm:block absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent",
    ),
  );

  const playBadge = el(
    "span",
    "absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-12 h-12 sm:w-16 sm:h-16 rounded-full sm:rounded-none bg-black/60 sm:bg-[#A42A28] text-white flex items-center justify-center group-hover:scale-110 transition-transform",
  );
  playBadge.append(createPustakaIcon("lucide:play", 22, "ml-0.5 sm:ml-1"));
  frame.append(playBadge);

  const overlay = el(
    "div",
    "hidden sm:block absolute bottom-0 left-0 p-5 md:p-6 max-w-2xl",
  );
  overlay.append(
    el(
      "h2",
      "font-serif text-xl md:text-2xl font-bold text-white leading-snug",
      video.title,
    ),
    createVideoMeta(
      video,
      "font-sans text-xs text-white/70 mt-1.5 flex items-center gap-1",
    ),
  );
  frame.append(overlay);

  const mobile = el("div", "sm:hidden mt-3");
  mobile.append(
    el(
      "h2",
      "font-serif text-lg font-bold text-[#111111] leading-snug group-hover:text-[#A42A28] transition-colors",
      video.title,
    ),
    createVideoMeta(
      video,
      "font-sans text-xs text-[#6B6B6B] mt-1 flex items-center gap-1",
    ),
  );

  button.append(frame, mobile);
  return button;
}

function createGridVideo(video: VideoItem, index: number): HTMLButtonElement {
  const button = el(
    "button",
    "group flex gap-3 sm:block text-left py-4 sm:py-0 border-b border-[#EEEEEE] sm:border-0 last:border-0",
  );
  button.type = "button";
  button.dataset.pustakaVideoIndex = String(index);
  button.setAttribute("aria-label", `Putar video: ${video.title}`);

  const imageWrap = el(
    "div",
    "relative w-[38%] max-w-40 sm:w-full sm:max-w-none flex-shrink-0 aspect-video bg-[#1A1A1A] overflow-hidden",
  );
  imageWrap.append(
    createThumbImage(
      video,
      "absolute inset-0 h-full w-full object-cover group-hover:scale-105 transition-transform duration-500",
      "hq",
    ),
  );

  const playOverlay = el(
    "span",
    "absolute inset-0 flex items-center justify-center",
  );
  const playBadge = el(
    "span",
    "w-9 h-9 sm:w-11 sm:h-11 rounded-full sm:rounded-none bg-black/60 sm:bg-[#A42A28]/90 text-white flex items-center justify-center sm:opacity-0 sm:group-hover:opacity-100 sm:group-hover:scale-110 transition-all",
  );
  playBadge.append(createPustakaIcon("lucide:play", 15, "ml-0.5"));
  playOverlay.append(playBadge);
  imageWrap.append(playOverlay);

  const body = el("div", "min-w-0 flex-1");
  body.append(
    el(
      "h3",
      "font-serif text-sm sm:text-base font-semibold text-[#111111] leading-snug sm:mt-3 line-clamp-2 group-hover:text-[#A42A28] transition-colors",
      video.title,
    ),
    createVideoMeta(
      video,
      "font-sans text-xs text-[#6B6B6B] mt-1 flex items-center gap-1",
    ),
  );

  button.append(imageWrap, body);
  return button;
}

function createDocumentCard(documentItem: DocumentItem): HTMLAnchorElement {
  const link = document.createElement("a");
  link.href = documentItem.file_url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.dataset.pustakaDocument = "";
  link.className =
    "group bg-white border border-[#E5E5E5] hover:shadow-lg transition-shadow flex gap-4 md:gap-5 p-4 md:p-5";

  const coverWrap = el(
    "div",
    "relative flex-shrink-0 w-24 sm:w-28 aspect-[3/4] bg-[#F7F7F7] border border-[#DDDDDD] overflow-hidden flex flex-col items-center justify-center",
  );
  if (documentItem.cover_url) {
    const cover = document.createElement("img");
    cover.src = documentItem.cover_url;
    cover.alt = `Sampul ${documentItem.title}`;
    cover.setAttribute("width", "112");
    cover.setAttribute("height", "149");
    cover.loading = "lazy";
    cover.decoding = "async";
    cover.className = "absolute inset-0 h-full w-full object-cover";
    const srcset = imageSrcSet(documentItem.cover_url);
    if (srcset) {
      cover.srcset = srcset;
      cover.sizes = "(max-width: 640px) 96px, 112px";
    }
    coverWrap.append(cover);
  } else {
    coverWrap.append(
      createPustakaIcon("lucide:file-text", 28, "text-[#8F6440]"),
      el(
        "span",
        "font-sans text-[9px] tracking-widest uppercase text-[#767676] mt-1",
        "PDF",
      ),
    );
  }

  const body = el("div", "min-w-0 flex-1 flex flex-col");
  const titleRow = el("div", "flex flex-wrap items-center gap-x-2 gap-y-1");
  titleRow.append(
    el(
      "h2",
      "font-serif text-lg md:text-xl font-semibold text-[#1A1A1A] leading-snug group-hover:text-[#A42A28] transition-colors",
      documentItem.title,
    ),
  );

  const meta = el(
    "p",
    "font-sans text-xs text-[#6B6B6B] mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5",
  );
  if (documentItem.author) {
    const author = el("span", "flex items-center gap-1");
    author.append(
      createPustakaIcon("lucide:user", 11),
      document.createTextNode(` ${documentItem.author}`),
    );
    meta.append(author, el("span", "w-1 h-1 bg-[#DDDDDD] rounded-full"));
  }
  const dateWrap = el("span", "flex items-center gap-1");
  dateWrap.append(
    createPustakaIcon("lucide:calendar", 11),
    document.createTextNode(" "),
    createTime(documentItem.date),
  );
  meta.append(dateWrap);

  if (documentItem.pages) {
    meta.append(
      el("span", "w-1 h-1 bg-[#DDDDDD] rounded-full"),
      el("span", undefined, `${documentItem.pages} hal`),
    );
  }
  const bytes = formatBytes(documentItem.file_bytes);
  if (bytes) {
    meta.append(
      el("span", "w-1 h-1 bg-[#DDDDDD] rounded-full"),
      el("span", undefined, bytes),
    );
  }
  body.append(titleRow, meta);

  if (documentItem.description) {
    body.append(
      el(
        "p",
        "mt-1.5 font-sans text-sm text-[#666666] leading-relaxed line-clamp-2",
        documentItem.description,
      ),
    );
  }

  const action = el(
    "span",
    "mt-auto pt-2 inline-flex items-center gap-1.5 text-[#A42A28] font-sans text-xs font-semibold group-hover:gap-2.5 transition-all",
  );
  action.append(
    createPustakaIcon("lucide:file-text", 13),
    document.createTextNode(" Baca PDF "),
    createPustakaIcon("lucide:arrow-right", 12),
  );
  body.append(action);

  link.append(coverWrap, body);
  return link;
}

function setupPustaka(section: HTMLElement, payload: PustakaPayload): boolean {
  const videoTab = section.querySelector<HTMLButtonElement>(
    '[data-pustaka-tab="video"]',
  );
  const documentTab = section.querySelector<HTMLButtonElement>(
    '[data-pustaka-tab="dokumen"]',
  );
  const videoCount = videoTab?.querySelector<HTMLElement>(
    "[data-pustaka-count]",
  );
  const documentCount = documentTab?.querySelector<HTMLElement>(
    "[data-pustaka-count]",
  );
  const searchInput = section.querySelector<HTMLInputElement>(
    "[data-pustaka-search]",
  );
  const resultsEl = section.querySelector<HTMLElement>(
    "[data-pustaka-results]",
  );
  if (
    !videoTab ||
    !documentTab ||
    !videoCount ||
    !documentCount ||
    !searchInput ||
    !resultsEl
  ) {
    return false;
  }

  const modal = section.querySelector<HTMLElement>("[data-pustaka-modal]");
  const modalTitle = modal?.querySelector<HTMLElement>(
    "[data-pustaka-modal-title]",
  );
  const modalVideo = modal?.querySelector<HTMLElement>(
    "[data-pustaka-modal-video]",
  );
  const modalClose = modal?.querySelector<HTMLButtonElement>(
    "[data-pustaka-modal-close]",
  );
  if (
    payload.videos.length > 0 &&
    (!modal || !modalTitle || !modalVideo || !modalClose)
  ) {
    return false;
  }

  const { videos, documents } = payload;
  const videoFuse = createPustakaVideoSearch(videos);
  const documentFuse = createPustakaDocumentSearch(documents);

  let tab: "video" | "dokumen" = "video";
  let search = searchInput.value;
  let page = 1;
  let visibleVideos: VideoItem[] = videos;

  let playing: VideoItem | null = null;
  let lastTrigger: HTMLElement | null = null;
  let cleanupFocus: (() => void) | null = null;
  let previousBodyOverflow: string | null = null;

  const closeModal = () => {
    if (!playing) return;
    const cleanup = cleanupFocus;
    cleanupFocus = null;
    const trigger = lastTrigger;
    lastTrigger = null;
    playing = null;
    modalVideo?.replaceChildren();
    if (modalTitle) modalTitle.textContent = "";
    if (modal) {
      modal.hidden = true;
      modal.setAttribute("aria-hidden", "true");
      modal.setAttribute("aria-label", "Putar video");
    }
    if (previousBodyOverflow !== null) {
      document.body.style.overflow = previousBodyOverflow;
      previousBodyOverflow = null;
    }
    cleanup?.();
    if (trigger?.isConnected) restoreFocus(trigger);
  };

  const openModal = (video: VideoItem, trigger: HTMLElement) => {
    if (!modal || !modalTitle || !modalVideo) return;
    const embedUrl = youtubeEmbedUrl(video.youtube_id);
    if (!embedUrl) return;
    lastTrigger = trigger;
    playing = video;
    modalTitle.textContent = video.title;
    modal.setAttribute("aria-label", `Putar video: ${video.title}`);
    const iframe = document.createElement("iframe");
    iframe.src = embedUrl;
    iframe.title = video.title;
    iframe.setAttribute(
      "allow",
      "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture",
    );
    iframe.allowFullscreen = true;
    iframe.className = "w-full h-full";
    modalVideo.replaceChildren(iframe);
    modal.hidden = false;
    modal.removeAttribute("aria-hidden");
    previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    cleanupFocus = trapDialogFocus(modal, true);
  };

  const render = () => {
    const isVideo = tab === "video";
    videoTab.className = isVideo ? VIDEO_TAB_ACTIVE : VIDEO_TAB_INACTIVE;
    videoTab.setAttribute("aria-pressed", String(isVideo));
    documentTab.className = isVideo ? DOC_TAB_INACTIVE : DOC_TAB_ACTIVE;
    documentTab.setAttribute("aria-pressed", String(!isVideo));

    videoCount.className = isVideo ? COUNT_ACTIVE : COUNT_INACTIVE;
    videoCount.textContent = `(${videos.length})`;
    documentCount.className = isVideo ? COUNT_INACTIVE : COUNT_ACTIVE;
    documentCount.textContent = `(${documents.length})`;

    searchInput.placeholder = isVideo
      ? "Cari video..."
      : "Cari dokumen, penulis...";
    searchInput.setAttribute(
      "aria-label",
      isVideo ? "Cari video" : "Cari dokumen",
    );

    visibleVideos = filterPustakaSearch(videos, videoFuse, search);
    const filteredDocuments = filterPustakaSearch(
      documents,
      documentFuse,
      search,
    );

    resultsEl.replaceChildren();

    if (isVideo) {
      if (visibleVideos.length === 0) {
        resultsEl.append(
          createEmptyState(
            "lucide:play",
            videos.length === 0
              ? "Belum ada video yang dipublikasikan."
              : "Tidak ada video yang cocok.",
          ),
        );
        return;
      }
      const featured = visibleVideos[0];
      if (!featured) return;
      resultsEl.append(createFeaturedVideo(featured, 0));

      const gridVideos = visibleVideos.slice(1);
      if (gridVideos.length > 0) {
        const grid = el(
          "div",
          "grid grid-cols-1 gap-x-5 sm:grid-cols-2 lg:grid-cols-3 sm:gap-y-6",
        );
        gridVideos.forEach((video, index) => {
          grid.append(createGridVideo(video, index + 1));
        });
        resultsEl.append(grid);
      }
      return;
    }

    if (filteredDocuments.length === 0) {
      resultsEl.append(
        createEmptyState(
          "lucide:book-open",
          documents.length === 0
            ? "Belum ada dokumen yang dipublikasikan."
            : "Tidak ada dokumen yang cocok.",
        ),
      );
      return;
    }

    const totalPages = documentTotalPages(filteredDocuments.length);
    const currentPage = clampDocumentPage(page, filteredDocuments.length);
    const pageDocuments = documentPageItems(filteredDocuments, currentPage);
    const list = el("div", "max-w-5xl space-y-4");
    pageDocuments.forEach((documentItem) => {
      list.append(createDocumentCard(documentItem));
    });
    resultsEl.append(list);

    if (totalPages > 1) {
      const pagination = el("div", PAGINATION_CLASS);
      pagination.dataset.pustakaPagination = "";

      const prev = el("button", PAGINATION_BUTTON_CLASS);
      prev.type = "button";
      prev.disabled = currentPage === 1;
      prev.dataset.pustakaPrev = "";
      prev.setAttribute("aria-label", "Halaman sebelumnya");
      prev.append(createPustakaIcon("lucide:chevron-left", 16));
      prev.addEventListener("click", () => {
        if (currentPage <= 1) return;
        page = currentPage - 1;
        render();
      });

      const label = el(
        "span",
        "font-sans text-sm text-[#666666]",
        `${currentPage} / ${totalPages}`,
      );
      label.dataset.pustakaPage = "";

      const next = el("button", PAGINATION_BUTTON_CLASS);
      next.type = "button";
      next.disabled = currentPage === totalPages;
      next.dataset.pustakaNext = "";
      next.setAttribute("aria-label", "Halaman berikutnya");
      next.append(createPustakaIcon("lucide:chevron-right", 16));
      next.addEventListener("click", () => {
        if (currentPage >= totalPages) return;
        page = currentPage + 1;
        render();
      });

      pagination.append(prev, label, next);
      resultsEl.append(pagination);
    }
  };

  videoTab.addEventListener("click", () => {
    tab = "video";
    page = 1;
    render();
  });
  documentTab.addEventListener("click", () => {
    tab = "dokumen";
    page = 1;
    render();
  });
  searchInput.addEventListener("input", () => {
    search = searchInput.value;
    page = 1;
    render();
  });

  resultsEl.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const trigger = target.closest<HTMLElement>("[data-pustaka-video-index]");
    if (!trigger || !resultsEl.contains(trigger)) return;
    const index = Number(trigger.dataset.pustakaVideoIndex);
    if (!Number.isInteger(index)) return;
    const video = visibleVideos[index];
    if (!video) return;
    openModal(video, trigger);
  });

  if (modal) {
    modal.addEventListener("click", (event) => {
      if (event.target === modal) closeModal();
    });
    modalClose?.addEventListener("click", closeModal);
    window.addEventListener("keydown", (event) => {
      if (playing && event.key === "Escape") closeModal();
    });
  }

  render();
  return true;
}

export function initPustaka(root?: ParentNode): void {
  if (typeof document === "undefined") return;
  const scope = root ?? document;
  const sections =
    scope instanceof HTMLElement && scope.matches("[data-pustaka]")
      ? [scope]
      : Array.from(scope.querySelectorAll<HTMLElement>("[data-pustaka]"));
  for (const section of sections) {
    if (section.dataset.pustakaReady === "true") continue;
    const payload = parsePayload(section);
    if (!payload) continue;
    if (setupPustaka(section, payload)) {
      section.dataset.pustakaReady = "true";
    }
  }
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => initPustaka(), {
      once: true,
    });
  } else {
    initPustaka();
  }
}
