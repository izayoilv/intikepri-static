interface BidangItem {
  name: string;
  desc: string;
}

const TAB_BASE =
  "min-w-0 lg:w-full flex items-baseline gap-2 lg:gap-4 text-left border lg:border-0 lg:border-b lg:border-white/12 px-3 py-2.5 lg:py-4 transition-all duration-300";
const TAB_ON =
  "bg-[#A42A28] border-[#A42A28] text-white lg:bg-[#A42A28]/90 lg:px-5";
const TAB_OFF = "border-white/20 text-white/75 lg:px-1 hover:text-white";

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

export function initBidangTabs(): void {
  if (typeof document === "undefined") return;
  const section = document.querySelector<HTMLElement>("[data-bidang]");
  if (!section || section.dataset.bidangReady === "true") return;

  const dataScript =
    section.querySelector<HTMLScriptElement>("[data-bidang-data]");
  const tabs = Array.from(
    section.querySelectorAll<HTMLButtonElement>("[data-bidang-tab]"),
  );
  const panel = section.querySelector<HTMLElement>("[data-bidang-panel]");
  if (!dataScript || !panel || tabs.length === 0) return;

  let items: BidangItem[] = [];
  try {
    const parsed: unknown = JSON.parse(dataScript.textContent ?? "[]");
    if (Array.isArray(parsed)) {
      items = parsed.filter(
        (item): item is BidangItem =>
          typeof item === "object" &&
          item !== null &&
          typeof (item as BidangItem).name === "string" &&
          typeof (item as BidangItem).desc === "string",
      );
    }
  } catch {
    return;
  }
  if (items.length === 0) return;

  section.dataset.bidangReady = "true";
  const photos = Array.from(panel.querySelectorAll<HTMLImageElement>("img"));
  const numberEl = panel.querySelector<HTMLElement>("[data-bidang-number]");
  const titleEl = panel.querySelector<HTMLElement>("[data-bidang-title]");
  const descEl = panel.querySelector<HTMLElement>("[data-bidang-desc]");
  let active = 0;

  const select = (index: number) => {
    if (index < 0 || index >= tabs.length || index >= items.length) return;
    if (index === active) return;
    active = index;
    render();
  };

  const render = () => {
    const selected = items[active];
    if (!selected) return;
    tabs.forEach((tab, i) => {
      const on = i === active;
      tab.className = `${TAB_BASE} ${on ? TAB_ON : TAB_OFF}`;
      tab.setAttribute("aria-selected", String(on));
      tab.tabIndex = on ? 0 : -1;
    });
    panel.setAttribute("aria-labelledby", tabs[active]?.id ?? "");
    const activePhoto = photos.length > 0 ? active % photos.length : -1;
    photos.forEach((photo, i) => {
      photo.classList.toggle("opacity-50", i === activePhoto);
      photo.classList.toggle("opacity-0", i !== activePhoto);
    });
    if (numberEl) numberEl.textContent = pad2(active + 1);
    if (titleEl) titleEl.textContent = selected.name;
    if (descEl) descEl.textContent = selected.desc;
  };

  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => select(index));
    tab.addEventListener("mouseenter", () => select(index));
    tab.addEventListener("keydown", (event) => {
      const last = tabs.length - 1;
      let next: number | null = null;
      if (event.key === "ArrowDown" || event.key === "ArrowRight") {
        next = index === last ? 0 : index + 1;
      } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
        next = index === 0 ? last : index - 1;
      } else if (event.key === "Home") {
        next = 0;
      } else if (event.key === "End") {
        next = last;
      }
      if (next === null) return;
      event.preventDefault();
      if (next === active) {
        tabs[next]?.focus();
        return;
      }
      active = next;
      render();
      tabs[next]?.focus();
    });
  });

  render();
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => initBidangTabs(), {
      once: true,
    });
  } else {
    initBidangTabs();
  }
}
