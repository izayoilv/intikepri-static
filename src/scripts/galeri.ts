import {
  clampGaleriPage,
  galeriPageItems,
  galeriTotalPages,
  parseGalleryPhotos,
  stepGaleriLightbox,
} from "@/lib/galeri";
import { imageSrcSet } from "@/lib/images";
import { restoreFocus, trapDialogFocus } from "@/scripts/dialog";
import type { GalleryPhoto } from "@/types";

const GRID_CLASS =
  "grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-4";
const CARD_CLASS =
  "group relative aspect-[4/3] bg-[#F7F7F7] overflow-hidden text-left";
const IMAGE_CLASS =
  "absolute inset-0 h-full w-full object-cover group-hover:scale-105 transition-transform duration-500";
const GRID_SIZES = "(max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw";
const LIGHTBOX_SIZES = "(max-width: 1024px) 100vw, 1024px";

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function parsePayload(section: HTMLElement): GalleryPhoto[] | null {
  const script = section.querySelector<HTMLScriptElement>(
    "[data-galeri-list-data]",
  );
  if (!script) return null;
  let parsed: Record<string, unknown> | null;
  try {
    parsed = asRecord(JSON.parse(script.textContent ?? ""));
  } catch {
    return null;
  }
  if (!parsed) return null;
  return parseGalleryPhotos(parsed.items);
}

function createPhotoButton(
  photo: GalleryPhoto,
  index: number,
): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.galeriTrigger = String(index);
  button.className = CARD_CLASS;
  button.setAttribute("aria-label", `Perbesar foto: ${photo.title}`);

  const image = document.createElement("img");
  image.src = photo.image;
  image.alt = photo.title;
  image.loading = "lazy";
  image.decoding = "async";
  image.className = IMAGE_CLASS;
  const srcset = imageSrcSet(photo.image);
  if (srcset) {
    image.srcset = srcset;
    image.sizes = GRID_SIZES;
  }

  button.append(image);
  return button;
}

function createGrid(items: GalleryPhoto[]): HTMLDivElement {
  const grid = document.createElement("div");
  grid.className = GRID_CLASS;
  grid.dataset.galeriGrid = "";
  items.forEach((photo, index) => {
    grid.append(createPhotoButton(photo, index));
  });
  return grid;
}

function setupGaleriList(section: HTMLElement, items: GalleryPhoto[]): boolean {
  const resultsEl = section.querySelector<HTMLElement>("[data-galeri-results]");
  if (!resultsEl) return false;
  if (items.length === 0) return true;

  const prevButton =
    section.querySelector<HTMLButtonElement>("[data-galeri-prev]");
  const nextButton =
    section.querySelector<HTMLButtonElement>("[data-galeri-next]");
  const pageLabel = section.querySelector<HTMLElement>("[data-galeri-page]");
  const totalPages = galeriTotalPages(items.length);
  if (totalPages > 1 && (!prevButton || !nextButton || !pageLabel)) {
    return false;
  }

  const lightbox = section.querySelector<HTMLElement>("[data-galeri-lightbox]");
  const closeButton = lightbox?.querySelector<HTMLButtonElement>(
    "[data-galeri-close]",
  );
  const photoPrevButton = lightbox?.querySelector<HTMLButtonElement>(
    "[data-galeri-photo-prev]",
  );
  const photoNextButton = lightbox?.querySelector<HTMLButtonElement>(
    "[data-galeri-photo-next]",
  );
  const lightboxContent = lightbox?.querySelector<HTMLElement>(
    "[data-galeri-lightbox-content]",
  );
  const lightboxTitle = lightbox?.querySelector<HTMLElement>(
    "[data-galeri-lightbox-title]",
  );
  const lightboxCounter = lightbox?.querySelector<HTMLElement>(
    "[data-galeri-lightbox-counter]",
  );
  const lightboxImage = lightbox?.querySelector<HTMLImageElement>("img");
  if (
    !lightbox ||
    !closeButton ||
    !photoPrevButton ||
    !photoNextButton ||
    !lightboxContent ||
    !lightboxTitle ||
    !lightboxCounter ||
    !lightboxImage
  ) {
    return false;
  }

  let page = 1;
  let pageItems = galeriPageItems(items, page);
  let lightboxIndex: number | null = null;
  let cleanupFocus: (() => void) | null = null;
  let previousBodyOverflow: string | null = null;
  let lastTrigger: HTMLElement | null = null;

  const renderLightbox = () => {
    if (lightboxIndex === null) return;
    const photo = pageItems[lightboxIndex];
    if (!photo) return;

    lightbox.setAttribute("aria-label", `Foto: ${photo.title}`);
    lightboxImage.src = photo.image;
    lightboxImage.alt = photo.title;
    const srcset = imageSrcSet(photo.image);
    if (srcset) {
      lightboxImage.srcset = srcset;
      lightboxImage.sizes = LIGHTBOX_SIZES;
    } else {
      lightboxImage.removeAttribute("srcset");
      lightboxImage.removeAttribute("sizes");
    }
    lightboxTitle.textContent = photo.title;
    lightboxCounter.textContent = `${lightboxIndex + 1} / ${pageItems.length}`;
    const hasMultiple = pageItems.length > 1;
    photoPrevButton.hidden = !hasMultiple;
    photoNextButton.hidden = !hasMultiple;
  };

  const closeLightbox = () => {
    if (lightboxIndex === null) return;
    const cleanup = cleanupFocus;
    cleanupFocus = null;
    const trigger = lastTrigger;
    lastTrigger = null;
    lightboxIndex = null;
    lightbox.hidden = true;
    lightbox.setAttribute("aria-hidden", "true");
    if (previousBodyOverflow !== null) {
      document.body.style.overflow = previousBodyOverflow;
      previousBodyOverflow = null;
    }
    cleanup?.();
    if (trigger?.isConnected) restoreFocus(trigger);
  };

  const openLightbox = (index: number, trigger: HTMLElement | null) => {
    if (pageItems.length === 0) return;
    const normalized =
      ((Math.trunc(index) % pageItems.length) + pageItems.length) %
      pageItems.length;
    if (lightboxIndex !== null) {
      lightboxIndex = normalized;
      renderLightbox();
      return;
    }
    lastTrigger =
      trigger ??
      (document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null);
    lightboxIndex = normalized;
    lightbox.hidden = false;
    lightbox.removeAttribute("aria-hidden");
    renderLightbox();
    previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    cleanupFocus = trapDialogFocus(lightbox, true);
  };

  const stepLightbox = (direction: 1 | -1) => {
    if (lightboxIndex === null) return;
    lightboxIndex = stepGaleriLightbox(
      lightboxIndex,
      direction,
      pageItems.length,
    );
    renderLightbox();
  };

  const updatePagination = () => {
    if (prevButton) prevButton.disabled = page <= 1;
    if (nextButton) nextButton.disabled = page >= totalPages;
    if (pageLabel) pageLabel.textContent = `${page} / ${totalPages}`;
  };

  const goToPage = (nextPage: number) => {
    const clamped = clampGaleriPage(nextPage, items.length);
    if (clamped === page) return;
    page = clamped;
    if (lightboxIndex !== null) closeLightbox();
    pageItems = galeriPageItems(items, page);
    resultsEl.replaceChildren(createGrid(pageItems));
    updatePagination();
  };

  resultsEl.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const trigger = target.closest<HTMLElement>("[data-galeri-trigger]");
    if (!trigger || !resultsEl.contains(trigger)) return;
    const index = Number(trigger.dataset.galeriTrigger);
    if (!Number.isInteger(index)) return;
    openLightbox(index, trigger);
  });

  prevButton?.addEventListener("click", () => goToPage(page - 1));
  nextButton?.addEventListener("click", () => goToPage(page + 1));

  lightbox.addEventListener("click", (event) => {
    if (event.target === lightbox) closeLightbox();
  });
  lightboxContent.addEventListener("click", (event) => {
    event.stopPropagation();
  });
  closeButton.addEventListener("click", () => closeLightbox());
  photoPrevButton.addEventListener("click", (event) => {
    event.stopPropagation();
    stepLightbox(-1);
  });
  photoNextButton.addEventListener("click", (event) => {
    event.stopPropagation();
    stepLightbox(1);
  });

  window.addEventListener("keydown", (event) => {
    if (lightboxIndex === null) return;
    if (event.key === "Escape") closeLightbox();
    else if (event.key === "ArrowLeft") stepLightbox(-1);
    else if (event.key === "ArrowRight") stepLightbox(1);
  });

  updatePagination();
  return true;
}

export function initGaleri(root?: ParentNode): void {
  if (typeof document === "undefined") return;
  const scope = root ?? document;
  const sections =
    scope instanceof HTMLElement && scope.matches("[data-galeri-list]")
      ? [scope]
      : Array.from(scope.querySelectorAll<HTMLElement>("[data-galeri-list]"));
  for (const section of sections) {
    if (section.dataset.galeriListReady === "true") continue;
    const items = parsePayload(section);
    if (!items) continue;
    if (setupGaleriList(section, items)) {
      section.dataset.galeriListReady = "true";
    }
  }
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => initGaleri(), {
      once: true,
    });
  } else {
    initGaleri();
  }
}
