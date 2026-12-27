const FLAT = "rotateX(0deg) rotateY(0deg)";

export function initIntroTilt(): void {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  const card = document.querySelector<HTMLElement>("[data-intro-tilt]");
  if (!card || card.dataset.introTiltReady === "true") return;
  card.dataset.introTiltReady = "true";

  card.addEventListener("mousemove", (event) => {
    if (!window.matchMedia("(pointer: fine)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rect = card.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    card.style.transform = `rotateX(${(-y * 6).toFixed(2)}deg) rotateY(${(x * 8).toFixed(2)}deg)`;
  });
  card.addEventListener("mouseleave", () => {
    card.style.transform = FLAT;
  });
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => initIntroTilt(), {
      once: true,
    });
  } else {
    initIntroTilt();
  }
}
