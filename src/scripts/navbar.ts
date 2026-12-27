const NAV_BASE = "fixed top-0 left-0 right-0 z-40 transition-all duration-500";
const NAV_SOLID = "bg-white/95 backdrop-blur-md shadow-sm";
const NAV_TRANSPARENT = "bg-transparent";

const LOGO_BOX_BASE =
  "w-10 h-10 flex-shrink-0 flex items-center justify-center transition-colors";
const LOGO_BOX_SOLID = "bg-[#A42A28]";
const LOGO_BOX_TRANSPARENT = "bg-white/20 backdrop-blur-sm";

const LOGO_TITLE_BASE =
  "block font-serif font-bold text-sm tracking-wider whitespace-nowrap transition-colors";
const LOGO_TITLE_SOLID = "text-[#1A1A1A]";
const LOGO_TITLE_TRANSPARENT = "text-white";

const LOGO_SUBTITLE_BASE =
  "hidden sm:block text-[9px] -mt-0.5 font-sans whitespace-nowrap transition-colors";
const LOGO_SUBTITLE_SOLID = "text-[#6B6B6B]";
const LOGO_SUBTITLE_TRANSPARENT = "text-white/70";

const TOGGLE_BASE =
  "lg:hidden -mr-2 w-11 h-11 flex items-center justify-center";
const TOGGLE_SOLID = "text-[#333333]";
const TOGGLE_TRANSPARENT = "text-white";

const DESKTOP_LINK_BASE =
  "relative px-3 xl:px-4 py-2 font-sans text-sm tracking-wide whitespace-nowrap transition-all";
const DESKTOP_LINK_ACTIVE_SOLID = "text-[#A42A28] font-medium";
const DESKTOP_LINK_ACTIVE_TRANSPARENT = "text-white font-medium";
const DESKTOP_LINK_INACTIVE_SOLID = "text-[#555555] hover:text-[#A42A28]";
const DESKTOP_LINK_INACTIVE_TRANSPARENT = "text-white/80 hover:text-white";

const INDICATOR_BASE = "absolute bottom-0 left-1/2 -translate-x-1/2 w-6 h-0.5";
const INDICATOR_SOLID = "bg-[#A42A28]";
const INDICATOR_TRANSPARENT = "bg-white";

const MOBILE_LINK_BASE = "block font-sans text-base py-3 px-4";
const MOBILE_LINK_ACTIVE = "text-[#A42A28] font-medium bg-[#A42A28]/5";
const MOBILE_LINK_INACTIVE = "text-[#555555]";

function normalizePath(path: string): string {
  return path.length > 1 ? path.replace(/\/+$/, "") : path;
}

function linkPath(link: HTMLAnchorElement): string {
  const href = link.getAttribute("href") ?? "/";
  try {
    return normalizePath(new URL(href, window.location.origin).pathname);
  } catch {
    return normalizePath(href);
  }
}

function isActivePath(target: string, current: string): boolean {
  return target === "/"
    ? current === "/"
    : current === target || current.startsWith(`${target}/`);
}

function setClass(element: Element | null, value: string): void {
  if (element instanceof HTMLElement) element.className = value;
}

export function initNavbar(): void {
  if (typeof document === "undefined" || typeof window === "undefined") return;

  const nav = document.querySelector<HTMLElement>("[data-navbar]");
  if (!nav || nav.dataset.navbarReady === "true") return;
  nav.dataset.navbarReady = "true";

  const toggle = nav.querySelector<HTMLButtonElement>("[data-nav-toggle]");
  const menu = document.querySelector<HTMLElement>("[data-nav-menu]");
  const overlay =
    document.querySelector<HTMLButtonElement>("[data-nav-overlay]");
  if (!toggle || !menu) return;

  const logoBox = nav.querySelector<HTMLElement>("[data-nav-logo-box]");
  const logoTitle = nav.querySelector<HTMLElement>("[data-nav-logo-title]");
  const logoSubtitle = nav.querySelector<HTMLElement>(
    "[data-nav-logo-subtitle]",
  );
  const desktopLinks = Array.from(
    nav.querySelectorAll<HTMLAnchorElement>("[data-nav-link]"),
  );
  const mobileLinks = Array.from(
    menu.querySelectorAll<HTMLAnchorElement>("[data-nav-mobile-link]"),
  );
  const menuIcon = toggle.querySelector<HTMLElement>('[data-nav-icon="menu"]');
  const closeIcon = toggle.querySelector<HTMLElement>(
    '[data-nav-icon="close"]',
  );

  const currentPath = normalizePath(window.location.pathname || "/");
  const isHome = currentPath === "/";
  let open = false;
  let scrolled = window.scrollY > 20;
  let bodyOverflowBeforeLock = "";

  const isActive = (link: HTMLAnchorElement) =>
    isActivePath(linkPath(link), currentPath);

  const render = () => {
    const solid = scrolled || !isHome || open;

    setClass(nav, `${NAV_BASE} ${solid ? NAV_SOLID : NAV_TRANSPARENT}`);
    setClass(
      logoBox,
      `${LOGO_BOX_BASE} ${solid ? LOGO_BOX_SOLID : LOGO_BOX_TRANSPARENT}`,
    );
    setClass(
      logoTitle,
      `${LOGO_TITLE_BASE} ${solid ? LOGO_TITLE_SOLID : LOGO_TITLE_TRANSPARENT}`,
    );
    setClass(
      logoSubtitle,
      `${LOGO_SUBTITLE_BASE} ${solid ? LOGO_SUBTITLE_SOLID : LOGO_SUBTITLE_TRANSPARENT}`,
    );
    setClass(
      toggle,
      `${TOGGLE_BASE} ${solid ? TOGGLE_SOLID : TOGGLE_TRANSPARENT}`,
    );

    for (const link of desktopLinks) {
      const active = isActive(link);
      if (active) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");

      const stateClass = active
        ? solid
          ? DESKTOP_LINK_ACTIVE_SOLID
          : DESKTOP_LINK_ACTIVE_TRANSPARENT
        : solid
          ? DESKTOP_LINK_INACTIVE_SOLID
          : DESKTOP_LINK_INACTIVE_TRANSPARENT;
      setClass(link, `${DESKTOP_LINK_BASE} ${stateClass}`);

      const indicator = link.querySelector<HTMLElement>("[data-nav-indicator]");
      if (indicator) {
        indicator.hidden = !active;
        setClass(
          indicator,
          `${INDICATOR_BASE} ${solid ? INDICATOR_SOLID : INDICATOR_TRANSPARENT}`,
        );
      }
    }

    for (const link of mobileLinks) {
      const active = isActive(link);
      if (active && open) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
      setClass(
        link,
        `${MOBILE_LINK_BASE} ${active ? MOBILE_LINK_ACTIVE : MOBILE_LINK_INACTIVE}`,
      );
    }

    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Tutup menu" : "Buka menu");
    if (menuIcon) menuIcon.style.display = open ? "none" : "";
    if (closeIcon) closeIcon.style.display = open ? "" : "none";
    menu.hidden = !open;
    if (overlay) overlay.hidden = !open;
  };

  const setOpen = (next: boolean) => {
    if (next === open) return;
    open = next;
    if (open) {
      bodyOverflowBeforeLock = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = bodyOverflowBeforeLock;
    }
    render();
  };

  toggle.addEventListener("click", () => setOpen(!open));
  overlay?.addEventListener("click", () => setOpen(false));
  for (const link of menu.querySelectorAll<HTMLAnchorElement>("a[href]")) {
    link.addEventListener("click", () => setOpen(false));
  }
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && open) {
      setOpen(false);
      toggle.focus();
    }
  });
  window.addEventListener(
    "scroll",
    () => {
      const next = window.scrollY > 20;
      if (next === scrolled) return;
      scrolled = next;
      render();
    },
    { passive: true },
  );

  render();
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => initNavbar(), {
      once: true,
    });
  } else {
    initNavbar();
  }
}
