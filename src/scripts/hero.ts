export function initHeroParallax(): void {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  const section = document.querySelector<HTMLElement>("[data-hero]");
  if (!section || section.dataset.heroReady === "true") return;
  section.dataset.heroReady = "true";
  const mosaic = section.querySelector<HTMLElement>("[data-hero-mosaic]");
  if (!mosaic) return;

  section.addEventListener("mousemove", (event) => {
    if (!window.matchMedia("(pointer: fine)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rect = section.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    mosaic.style.setProperty("--px", `${Math.round(-x * 30)}px`);
    mosaic.style.setProperty("--py", `${Math.round(-y * 30)}px`);
  });
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => initHeroParallax(), {
      once: true,
    });
  } else {
    initHeroParallax();
  }
}
