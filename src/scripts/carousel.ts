interface CarouselPhoto {
  title: string;
  image?: string;
}

const DOT_BASE = "h-2 w-2 rounded-full transition-colors";
const DOT_ON = "bg-[#E8B37C]";
const DOT_OFF = "bg-white/30 hover:bg-white/60";

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

export function initGalleryCarousel(): void {
  if (typeof document === "undefined") return;
  const section = document.querySelector<HTMLElement>("[data-carousel]");
  if (!section || section.dataset.carouselReady === "true") return;

  const dataScript = section.querySelector<HTMLScriptElement>(
    "[data-carousel-data]",
  );
  const slides = Array.from(
    section.querySelectorAll<HTMLButtonElement>("[data-carousel-slide]"),
  );
  if (!dataScript || slides.length === 0) return;

  let photos: CarouselPhoto[] = [];
  try {
    const parsed: unknown = JSON.parse(dataScript.textContent ?? "[]");
    if (Array.isArray(parsed)) {
      photos = parsed.filter(
        (item): item is CarouselPhoto =>
          typeof item === "object" &&
          item !== null &&
          typeof (item as CarouselPhoto).title === "string",
      );
    }
  } catch {
    return;
  }
  if (photos.length === 0) return;

  section.dataset.carouselReady = "true";
  const total = slides.length;
  const initialActive = slides.findIndex((slide) =>
    (slide.getAttribute("aria-label") ?? "").startsWith("Foto aktif:"),
  );
  let current =
    initialActive >= 0 ? initialActive : Math.min(2, Math.max(total - 1, 0));

  const prev = section.querySelector<HTMLButtonElement>("[data-carousel-prev]");
  const next = section.querySelector<HTMLButtonElement>("[data-carousel-next]");
  const caption = section.querySelector<HTMLElement>("[data-carousel-caption]");
  const counter = section.querySelector<HTMLElement>("[data-carousel-counter]");
  const dots = Array.from(
    section.querySelectorAll<HTMLButtonElement>("[data-carousel-dot]"),
  );
  const track = section.querySelector<HTMLElement>("[data-carousel-track]");

  const render = () => {
    slides.forEach((slide, index) => {
      let off = index - current;
      if (off > total / 2) off -= total;
      if (off < -total / 2) off += total;
      const distance = Math.abs(off);
      const hidden = distance > 2;
      const title = photos[index]?.title ?? "";
      slide.setAttribute(
        "aria-label",
        off === 0 ? `Foto aktif: ${title}` : `Tampilkan foto: ${title}`,
      );
      if (hidden) slide.setAttribute("aria-hidden", "true");
      else slide.removeAttribute("aria-hidden");
      slide.tabIndex = hidden ? -1 : 0;
      slide.style.transform = `translateX(${off * 62}%) translateZ(${-distance * 180}px) rotateY(${-off * 32}deg)`;
      slide.style.zIndex = String(20 - distance);
      slide.style.opacity = hidden
        ? "0"
        : distance === 0
          ? "1"
          : distance === 1
            ? "0.85"
            : "0.5";
      slide.style.filter =
        distance === 0 ? "none" : "brightness(0.55) saturate(0.8)";
    });

    if (caption) caption.textContent = photos[current]?.title ?? "";
    if (counter) {
      counter.textContent = `${pad2(current + 1)} / ${pad2(total)}`;
    }
    dots.forEach((dot, index) => {
      const on = index === current;
      dot.className = `${DOT_BASE} ${on ? DOT_ON : DOT_OFF}`;
      if (on) dot.setAttribute("aria-current", "true");
      else dot.removeAttribute("aria-current");
    });
  };

  const go = (delta: number) => {
    current = (current + delta + total) % total;
    render();
  };

  const setCurrent = (index: number) => {
    if (!Number.isInteger(index) || index < 0 || index >= total) return;
    current = index;
    render();
  };

  let suppressClick = false;

  prev?.addEventListener("click", () => go(-1));
  next?.addEventListener("click", () => go(1));
  slides.forEach((slide, index) => {
    slide.addEventListener("click", () => {
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      let off = index - current;
      if (off > total / 2) off -= total;
      if (off < -total / 2) off += total;
      if (off !== 0) setCurrent(index);
    });
  });
  dots.forEach((dot, index) => {
    dot.addEventListener("click", () => setCurrent(index));
  });

  let startX: number | null = null;
  track?.addEventListener("pointerdown", (event) => {
    startX = event.clientX;
  });
  track?.addEventListener("pointerup", (event) => {
    if (startX === null) return;
    const delta = event.clientX - startX;
    startX = null;
    if (Math.abs(delta) > 40) {
      go(delta < 0 ? 1 : -1);
      suppressClick = true;
      window.setTimeout(() => {
        suppressClick = false;
      }, 0);
    }
  });

  render();
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => initGalleryCarousel(), {
      once: true,
    });
  } else {
    initGalleryCarousel();
  }
}
