import {
  BUSINESS_ALL,
  BUSINESS_PAGE_SIZE,
  type BusinessListFilters,
  businessPhoto,
  businessRegistrationHref,
  computeBusinessList,
  CONTACT_PLATFORMS,
  contactEntries,
  type ContactPlatformKey,
  createBusinessSearch,
  firstContactValue,
  isFeaturedBusiness,
  parseBusinesses,
  sortBusinesses,
} from "@/lib/business";
import { imageSrcSet } from "@/lib/images";
import { safeHttpUrl } from "@/lib/url";
import { restoreFocus, trapDialogFocus } from "@/scripts/dialog";
import {
  createDirektoriIcon,
  type DirektoriIconName,
} from "@/scripts/direktori-icons";
import type { Business } from "@/types";

const PAGINATION_CLASS = "flex items-center justify-center gap-4 mt-12";
const PAGINATION_BUTTON_CLASS =
  "p-2 border border-[#E5E5E5] text-[#666666] disabled:opacity-30 hover:border-[#A42A28]/40";

const CONTACT_ICONS: Record<ContactPlatformKey, DirektoriIconName> = {
  phone: "lucide:phone",
  whatsapp: "simple-icons:whatsapp",
  telegram: "simple-icons:telegram",
  email: "lucide:mail",
  website: "lucide:globe",
  instagram: "simple-icons:instagram",
  facebook: "simple-icons:facebook",
  tiktok: "simple-icons:tiktok",
  x: "simple-icons:x",
  threads: "simple-icons:threads",
  shopee: "simple-icons:shopee",
  line: "simple-icons:line",
  googlemaps: "simple-icons:googlemaps",
};

interface DirektoriPayload {
  items: Business[];
  pageSize: number;
  registerHref: string;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function parsePayload(section: HTMLElement): DirektoriPayload | null {
  const script = section.querySelector<HTMLScriptElement>(
    "[data-direktori-list-data]",
  );
  if (!script) return null;
  let parsed: Record<string, unknown> | null;
  try {
    parsed = asRecord(JSON.parse(script.textContent ?? ""));
  } catch {
    return null;
  }
  if (!parsed) return null;
  const items = parseBusinesses(parsed.items);
  if (!items) return null;
  const pageSize =
    typeof parsed.pageSize === "number" &&
    Number.isInteger(parsed.pageSize) &&
    parsed.pageSize > 0
      ? parsed.pageSize
      : BUSINESS_PAGE_SIZE;
  const registerHref =
    typeof parsed.registerHref === "string" &&
    parsed.registerHref.startsWith("mailto:")
      ? parsed.registerHref
      : businessRegistrationHref();
  return { items, pageSize, registerHref };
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

function createBusinessImage(options: {
  src: string;
  alt: string;
  className: string;
  sizes: string;
  width?: number;
  height?: number;
}): HTMLImageElement {
  const image = document.createElement("img");
  image.src = options.src;
  image.alt = options.alt;
  image.className = options.className;
  image.loading = "lazy";
  image.decoding = "async";
  if (options.width !== undefined) {
    image.setAttribute("width", String(options.width));
  }
  if (options.height !== undefined) {
    image.setAttribute("height", String(options.height));
  }
  const srcset = imageSrcSet(options.src);
  if (srcset) {
    image.srcset = srcset;
    image.sizes = options.sizes;
  }
  return image;
}

function createEmptyState(
  hasAnyItems: boolean,
  registerHref: string,
): HTMLDivElement {
  const wrapper = el("div", "text-center py-20");
  wrapper.append(
    createDirektoriIcon("lucide:store", 40, "mx-auto text-[#E5E5E5] mb-4"),
  );
  wrapper.append(
    el(
      "p",
      "text-[#6B6B6B] font-sans mb-6",
      hasAnyItems
        ? "Tidak ada bisnis yang cocok."
        : "Belum ada bisnis terdaftar. Jadilah yang pertama!",
    ),
  );
  if (!hasAnyItems) {
    const link = el(
      "a",
      "inline-flex items-center gap-2 text-[#A42A28] font-sans text-sm font-medium",
    );
    link.href = registerHref;
    link.append(
      createDirektoriIcon("lucide:mail", 16),
      document.createTextNode(" Daftarkan bisnis Anda via email"),
    );
    wrapper.append(link);
  }
  return wrapper;
}

function createBusinessCard(business: Business, index: number): HTMLDivElement {
  const card = el(
    "div",
    "group bg-white border border-[#E5E5E5] hover:shadow-lg transition-shadow flex flex-col sm:flex-row cursor-pointer overflow-hidden",
  );
  card.setAttribute("role", "button");
  card.tabIndex = 0;
  card.setAttribute("data-direktori-card", "");
  card.dataset.direktoriCardIndex = String(index);
  card.setAttribute("aria-label", `Lihat detail ${business.name}`);

  const imageWrap = el(
    "div",
    "relative sm:w-56 md:w-64 flex-shrink-0 aspect-[16/9] sm:aspect-auto sm:min-h-[132px] bg-[#F7F7F7] overflow-hidden",
  );
  const photo = businessPhoto(business);
  if (photo) {
    imageWrap.append(
      createBusinessImage({
        src: photo,
        alt: `Foto ${business.name}`,
        className:
          "absolute inset-0 h-full w-full object-cover group-hover:scale-105 transition-transform duration-500",
        sizes: "(max-width: 768px) 100vw, 256px",
      }),
    );
  } else {
    const fallback = el(
      "div",
      "absolute inset-0 flex items-center justify-center",
    );
    fallback.append(createDirektoriIcon("lucide:store", 30, "text-[#DDDDDD]"));
    imageWrap.append(fallback);
  }
  imageWrap.append(
    el(
      "div",
      "hidden sm:block absolute inset-0 bg-gradient-to-r from-transparent from-45% to-white",
    ),
    el(
      "div",
      "sm:hidden absolute inset-0 bg-gradient-to-b from-transparent from-55% to-white",
    ),
  );

  const body = el("div", "flex-1 min-w-0 px-4 py-3.5 md:px-5 flex flex-col");
  const titleRow = el("div", "flex flex-wrap items-center gap-x-2 gap-y-1");
  titleRow.append(
    el(
      "h2",
      "font-serif text-lg md:text-xl font-semibold text-[#1A1A1A] leading-snug group-hover:text-[#A42A28] transition-colors",
      business.name,
    ),
  );
  if (isFeaturedBusiness(business)) {
    titleRow.append(
      el(
        "span",
        "bg-[#C8956C]/15 text-[#8F6440] font-sans text-[10px] tracking-wider uppercase px-2 py-0.5 font-medium",
        "Unggulan",
      ),
    );
  }

  const meta = el(
    "p",
    "font-sans text-xs text-[#6B6B6B] mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5",
  );
  meta.append(el("span", "text-[#A42A28]", business.category));
  if (business.location) {
    meta.append(el("span", "w-1 h-1 bg-[#DDDDDD] rounded-full"));
    const location = el("span", "flex items-center gap-1");
    location.append(
      createDirektoriIcon("lucide:map-pin", 11, "text-[#8F6440]"),
      document.createTextNode(` ${business.location}`),
    );
    meta.append(location);
  }
  if (business.owner) {
    meta.append(el("span", "w-1 h-1 bg-[#DDDDDD] rounded-full"));
    const owner = el("span", "flex items-center gap-1");
    owner.append(
      createDirektoriIcon("lucide:user", 11),
      document.createTextNode(` ${business.owner}`),
    );
    meta.append(owner);
  }

  body.append(titleRow, meta);
  if (business.description) {
    body.append(
      el(
        "p",
        "mt-1.5 font-sans text-sm text-[#666666] leading-relaxed line-clamp-2",
        business.description,
      ),
    );
  }
  if (business.products_services) {
    const products = el(
      "p",
      "mt-1 font-sans text-xs text-[#666666] leading-relaxed line-clamp-1",
    );
    products.append(
      el("span", "text-[#8F6440] font-medium", "Produk / Jasa:"),
      document.createTextNode(` ${business.products_services}`),
    );
    body.append(products);
  }

  const actions = el(
    "div",
    "mt-auto pt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5",
  );
  const website = safeHttpUrl(firstContactValue(business.contacts, "website"));
  if (website) {
    const link = el(
      "a",
      "inline-flex items-center gap-1.5 text-[#A42A28] font-sans text-xs font-semibold underline-offset-4 hover:underline",
    );
    link.href = website;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.append(
      createDirektoriIcon("lucide:globe", 13),
      document.createTextNode(" Kunjungi Website "),
      createDirektoriIcon("lucide:arrow-right", 12),
    );
    actions.append(link);
  }
  if (business.address) {
    const address = el(
      "span",
      "hidden md:inline-flex font-sans text-[11px] text-[#767676] truncate items-center gap-1",
    );
    address.append(
      createDirektoriIcon("lucide:map-pin", 11, "text-[#8F6440]"),
      document.createTextNode(` ${business.address}`),
    );
    actions.append(address);
  }
  body.append(actions);
  card.append(imageWrap, body);
  return card;
}

function buildModalContent(
  business: Business,
): [HTMLDivElement, HTMLDivElement] {
  const hero = el("div", "relative aspect-[16/9] bg-[#1A1A1A] overflow-hidden");
  const heroPhoto = business.banner || business.image;
  if (heroPhoto) {
    hero.append(
      createBusinessImage({
        src: heroPhoto,
        alt: `Foto ${business.name}`,
        className: "absolute inset-0 h-full w-full object-cover",
        sizes: "100vw",
      }),
    );
  } else {
    const placeholder = el(
      "div",
      "absolute inset-0 flex items-center justify-center bg-[#F7F7F7]",
    );
    placeholder.append(
      createDirektoriIcon("lucide:store", 48, "text-[#DDDDDD]"),
    );
    hero.append(placeholder);
  }
  hero.append(
    el(
      "div",
      "absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent",
    ),
  );

  const closeButton = el(
    "button",
    "absolute top-3 right-3 p-2 bg-black/40 text-white hover:bg-black/60 transition-colors",
  );
  closeButton.type = "button";
  closeButton.setAttribute("aria-label", "Tutup detail");
  closeButton.append(createDirektoriIcon("lucide:x", 18));
  hero.append(closeButton);

  const heroContent = el("div", "absolute bottom-0 inset-x-0 p-5 md:p-6");
  const badges = el(
    "p",
    "font-sans text-[11px] flex flex-wrap items-center gap-x-2 gap-y-1 mb-2",
  );
  badges.append(
    el("span", "bg-[#A42A28] text-white px-2 py-0.5", business.category),
  );
  if (business.location) {
    const location = el("span", "text-white/80 flex items-center gap-1");
    location.append(
      createDirektoriIcon("lucide:map-pin", 11, "text-[#8F6440]"),
      document.createTextNode(` ${business.location}`),
    );
    badges.append(location);
  }
  if (isFeaturedBusiness(business)) {
    badges.append(
      el(
        "span",
        "bg-[#C8956C] text-white px-2 py-0.5 tracking-wider uppercase text-[10px]",
        "Unggulan",
      ),
    );
  }
  heroContent.append(
    badges,
    el(
      "h2",
      "font-serif text-2xl md:text-3xl font-bold text-white leading-snug",
      business.name,
    ),
  );
  if (business.owner || business.since) {
    const owner = el(
      "p",
      "font-sans text-xs text-white/70 mt-1.5 flex items-center gap-1",
    );
    owner.append(
      createDirektoriIcon("lucide:user", 12),
      document.createTextNode(
        ` ${business.owner ?? ""}${business.since ? ` • Berdiri ${business.since}` : ""}`,
      ),
    );
    heroContent.append(owner);
  }
  hero.append(heroContent);

  const body = el("div", "p-6 md:p-8");
  if (business.description) {
    body.append(
      el(
        "p",
        "font-sans text-sm text-[#444444] leading-relaxed whitespace-pre-line mb-5",
        business.description,
      ),
    );
  }
  if (business.products_services) {
    const products = el("div", "mb-5");
    products.setAttribute("data-direktori-products", "");
    products.append(
      el(
        "p",
        "font-sans text-[10px] tracking-wider uppercase text-[#8F6440] mb-1",
        "Produk / Jasa",
      ),
      el(
        "p",
        "font-sans text-sm text-[#444444] leading-relaxed whitespace-pre-line",
        business.products_services,
      ),
    );
    body.append(products);
  }
  if (business.photos && business.photos.length > 0) {
    const photoSection = el("div", "mb-6");
    const strip = el("div", "flex gap-2 overflow-x-auto pb-1");
    strip.setAttribute("data-direktori-photos", "");
    business.photos.forEach((photo, index) => {
      strip.append(
        createBusinessImage({
          src: photo,
          alt: `Foto ${business.name} ${index + 1}`,
          className:
            "flex-none w-40 aspect-[4/3] object-cover border border-[#E5E5E5]",
          sizes: "160px",
          width: 400,
          height: 300,
        }),
      );
    });
    photoSection.append(strip);
    body.append(photoSection);
  }
  if (business.address) {
    const address = el(
      "p",
      "font-sans text-sm text-[#666666] flex items-start gap-2 mb-6",
    );
    address.append(
      createDirektoriIcon(
        "lucide:map-pin",
        14,
        "mt-0.5 flex-shrink-0 text-[#8F6440]",
      ),
      document.createTextNode(` ${business.address}`),
    );
    body.append(address);
  }

  const actions = el("div", "flex flex-wrap gap-2");
  for (const contact of contactEntries(business.contacts)) {
    const platform = CONTACT_PLATFORMS.find(
      (entry) => entry.key === contact.key,
    );
    if (!platform) continue;
    const href = platform.href(contact.value);
    if (!href) continue;
    const isWebsite = platform.key === "website";
    const link = el(
      "a",
      isWebsite
        ? "inline-flex items-center gap-2 bg-[#A42A28] text-white px-4 py-2.5 font-sans text-xs font-medium hover:bg-[#8a2320] transition-colors"
        : "inline-flex items-center gap-2 border border-[#E5E5E5] text-[#666666] px-4 py-2.5 font-sans text-xs font-medium hover:border-[#A42A28]/40 hover:text-[#A42A28] transition-colors",
    );
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.append(
      createDirektoriIcon(CONTACT_ICONS[platform.key], 14),
      document.createTextNode(
        ` ${isWebsite ? "Kunjungi Website" : platform.label}`,
      ),
    );
    actions.append(link);
  }
  body.append(actions);
  return [hero, body];
}

function setupDirektoriList(
  section: HTMLElement,
  payload: DirektoriPayload,
): boolean {
  const searchInput = section.querySelector<HTMLInputElement>(
    "[data-direktori-search]",
  );
  const countEl = section.querySelector<HTMLElement>("[data-direktori-count]");
  const resultsEl = section.querySelector<HTMLElement>(
    "[data-direktori-results]",
  );
  if (!searchInput || !countEl || !resultsEl) return false;

  const categorySelect = section.querySelector<HTMLSelectElement>(
    "[data-direktori-category]",
  );
  const locationSelect = section.querySelector<HTMLSelectElement>(
    "[data-direktori-location]",
  );
  const modal = section.querySelector<HTMLElement>("[data-direktori-modal]");
  const modalPanel = modal?.querySelector<HTMLElement>(
    "[data-direktori-modal-panel]",
  );
  if (payload.items.length > 0 && (!modal || !modalPanel)) return false;

  const items = payload.items;
  const fuse = createBusinessSearch(sortBusinesses(items));
  const state: BusinessListFilters = {
    search: searchInput.value,
    category: categorySelect?.value || BUSINESS_ALL,
    location: locationSelect?.value || BUSINESS_ALL,
  };
  let page = 1;
  let lastTotalPages = 1;
  let visibleItems: Business[] = [];
  let paginationEl = section.querySelector<HTMLElement>(
    "[data-direktori-pagination]",
  );

  let selected: Business | null = null;
  let lastTrigger: HTMLElement | null = null;
  let cleanupFocus: (() => void) | null = null;
  let previousBodyOverflow: string | null = null;

  const closeModal = () => {
    if (!selected || !modal) return;
    const cleanup = cleanupFocus;
    cleanupFocus = null;
    const trigger = lastTrigger;
    lastTrigger = null;
    selected = null;
    modal.hidden = true;
    modal.setAttribute("aria-hidden", "true");
    if (previousBodyOverflow !== null) {
      document.body.style.overflow = previousBodyOverflow;
      previousBodyOverflow = null;
    }
    cleanup?.();
    if (trigger?.isConnected) restoreFocus(trigger);
  };

  const openModal = (business: Business, trigger: HTMLElement) => {
    if (!modal || !modalPanel) return;
    lastTrigger = trigger;
    selected = business;
    const [hero, body] = buildModalContent(business);
    modalPanel.replaceChildren(hero, body);
    const closeButton = hero.querySelector<HTMLButtonElement>(
      'button[aria-label="Tutup detail"]',
    );
    closeButton?.addEventListener("click", closeModal);
    modal.setAttribute("aria-label", `Detail bisnis: ${business.name}`);
    modal.hidden = false;
    modal.removeAttribute("aria-hidden");
    previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    cleanupFocus = trapDialogFocus(modal, true);
  };

  const bindPagination = (container: HTMLElement) => {
    if (container.dataset.direktoriPaginationReady === "true") return;
    container.dataset.direktoriPaginationReady = "true";
    container.addEventListener("click", (event) => {
      const target = event.target instanceof Element ? event.target : null;
      const button = target?.closest<HTMLButtonElement>("button");
      if (!button || button.disabled) return;
      let nextPage = page;
      if (button.hasAttribute("data-direktori-prev")) nextPage = page - 1;
      else if (button.hasAttribute("data-direktori-next")) nextPage = page + 1;
      else return;
      const clamped = Math.min(Math.max(1, nextPage), lastTotalPages);
      if (clamped === page) return;
      page = clamped;
      render();
    });
  };

  const createPagination = (): HTMLElement => {
    const container = el("div", PAGINATION_CLASS);
    container.setAttribute("data-direktori-pagination", "");
    const prev = el("button", PAGINATION_BUTTON_CLASS);
    prev.type = "button";
    prev.setAttribute("data-direktori-prev", "");
    prev.setAttribute("aria-label", "Halaman sebelumnya");
    prev.append(createDirektoriIcon("lucide:chevron-left", 16));
    const label = el("span", "font-sans text-sm text-[#666666]");
    label.setAttribute("data-direktori-page", "");
    const next = el("button", PAGINATION_BUTTON_CLASS);
    next.type = "button";
    next.setAttribute("data-direktori-next", "");
    next.setAttribute("aria-label", "Halaman berikutnya");
    next.append(createDirektoriIcon("lucide:chevron-right", 16));
    container.append(prev, label, next);
    bindPagination(container);
    return container;
  };

  const renderPagination = (totalPages: number, currentPage: number) => {
    if (totalPages <= 1) {
      paginationEl?.remove();
      paginationEl = null;
      return;
    }
    if (!paginationEl) {
      paginationEl = createPagination();
      resultsEl.after(paginationEl);
    }
    const prev = paginationEl.querySelector<HTMLButtonElement>(
      "[data-direktori-prev]",
    );
    const next = paginationEl.querySelector<HTMLButtonElement>(
      "[data-direktori-next]",
    );
    const label = paginationEl.querySelector<HTMLElement>(
      "[data-direktori-page]",
    );
    if (prev) prev.disabled = currentPage <= 1;
    if (next) next.disabled = currentPage >= totalPages;
    if (label) label.textContent = `${currentPage} / ${totalPages}`;
  };

  const render = () => {
    const computed = computeBusinessList(items, state, page, fuse);
    page = computed.currentPage;
    lastTotalPages = computed.totalPages;
    visibleItems = computed.items;
    countEl.textContent = `${computed.filtered.length} bisnis ditemukan`;
    if (computed.items.length === 0) {
      resultsEl.replaceChildren(
        createEmptyState(items.length > 0, payload.registerHref),
      );
    } else {
      const list = el("div", "space-y-4");
      computed.items.forEach((business, index) => {
        list.append(createBusinessCard(business, index));
      });
      resultsEl.replaceChildren(list);
    }
    renderPagination(computed.totalPages, computed.currentPage);
  };

  if (paginationEl) bindPagination(paginationEl);

  searchInput.addEventListener("input", () => {
    state.search = searchInput.value;
    page = 1;
    render();
  });
  categorySelect?.addEventListener("change", () => {
    state.category = categorySelect.value || BUSINESS_ALL;
    page = 1;
    render();
  });
  locationSelect?.addEventListener("change", () => {
    state.location = locationSelect.value || BUSINESS_ALL;
    page = 1;
    render();
  });

  resultsEl.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (target.closest("a[href]")) return;
    const card = target.closest<HTMLElement>("[data-direktori-card]");
    if (!card || !resultsEl.contains(card)) return;
    const index = Number(card.dataset.direktoriCardIndex);
    if (!Number.isInteger(index)) return;
    const business = visibleItems[index];
    if (!business) return;
    openModal(business, card);
  });

  resultsEl.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    if (!(event.target instanceof HTMLElement)) return;
    if (event.target.closest("a[href]")) return;
    const card = event.target.closest<HTMLElement>("[data-direktori-card]");
    if (!card || event.target !== card || !resultsEl.contains(card)) return;
    event.preventDefault();
    const index = Number(card.dataset.direktoriCardIndex);
    if (!Number.isInteger(index)) return;
    const business = visibleItems[index];
    if (!business) return;
    openModal(business, card);
  });

  if (modal) {
    modal.addEventListener("click", (event) => {
      if (event.target === modal) closeModal();
    });
    window.addEventListener("keydown", (event) => {
      if (selected && event.key === "Escape") closeModal();
    });
  }

  render();
  return true;
}

export function initDirektori(root?: ParentNode): void {
  if (typeof document === "undefined") return;
  const scope = root ?? document;
  const sections =
    scope instanceof HTMLElement && scope.matches("[data-direktori-list]")
      ? [scope]
      : Array.from(
          scope.querySelectorAll<HTMLElement>("[data-direktori-list]"),
        );
  for (const section of sections) {
    if (section.dataset.direktoriListReady === "true") continue;
    const payload = parsePayload(section);
    if (!payload) continue;
    if (setupDirektoriList(section, payload)) {
      section.dataset.direktoriListReady = "true";
    }
  }
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => initDirektori(), {
      once: true,
    });
  } else {
    initDirektori();
  }
}
