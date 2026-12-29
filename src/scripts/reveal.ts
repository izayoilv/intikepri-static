const REVEAL_SELECTOR = "[data-reveal]";

export function initReveal(root?: ParentNode): void {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return;
  }
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  if (typeof IntersectionObserver === "undefined") return;

  const scope = root ?? document;
  const elements = Array.from(
    scope.querySelectorAll<HTMLElement>(REVEAL_SELECTOR),
  );
  if (elements.length === 0) return;

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("is-revealed");
        observer.unobserve(entry.target);
      }
    },
    { rootMargin: "0px 0px -8% 0px" },
  );

  elements.forEach((element, index) => {
    if (element.getBoundingClientRect().top < window.innerHeight) return;
    if (element.classList.contains("reveal-pending")) return;
    element.classList.add("reveal-pending");
    element.style.transitionDelay = `${(index % 6) * 70}ms`;
    observer.observe(element);
  });
}
