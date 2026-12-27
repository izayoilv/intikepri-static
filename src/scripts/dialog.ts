const FOCUSABLE =
  'a[href], button:not([disabled]), iframe, input, select, textarea, [tabindex]:not([tabindex="-1"])';

function focusableNodes(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (node) => {
      if (node.hidden || node.closest("[hidden]")) return false;
      if (node.getAttribute("aria-hidden") === "true") return false;
      if (node.getAttribute("tabindex") === "-1") return false;
      if (node instanceof HTMLButtonElement && node.disabled) return false;
      return node.getClientRects().length > 0;
    },
  );
}

export function focusFirstFocusable(container: HTMLElement): void {
  focusableNodes(container)[0]?.focus();
}

export function restoreFocus(element: HTMLElement | null | undefined): void {
  element?.focus?.();
}

export function trapDialogFocus(
  container: HTMLElement,
  open: boolean,
): () => void {
  if (!open || typeof document === "undefined") return () => {};

  const previous =
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
  focusFirstFocusable(container);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Tab") return;
    const nodes = focusableNodes(container);
    if (nodes.length === 0) return;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    } else if (!container.contains(document.activeElement)) {
      event.preventDefault();
      first.focus();
    }
  };

  const onFocusIn = (event: FocusEvent) => {
    const target = event.target;
    if (!(target instanceof Node) || container.contains(target)) return;
    focusFirstFocusable(container);
  };

  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("focusin", onFocusIn);
  return () => {
    document.removeEventListener("keydown", onKeyDown);
    document.removeEventListener("focusin", onFocusIn);
    restoreFocus(previous);
  };
}
