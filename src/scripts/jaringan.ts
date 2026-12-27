import { branches } from "@/lib/data";
import {
  KEPRI_ALL_REGION_IDS,
  KEPRI_VIEWBOX,
  kepriMapFrame,
  type KepriMapLabel,
  kepriMapLabels,
  type KepriRegionId,
  kepriRegionsForBranch,
} from "@/lib/kepri-map";

const ALL = KEPRI_ALL_REGION_IDS;
const { w: W, h: H } = KEPRI_VIEWBOX;

const BRANCH_MOBILE_BASE =
  "px-3.5 py-2.5 font-sans text-[13.5px] leading-tight text-left font-medium border transition-colors";
const BRANCH_MOBILE_ON = "bg-[#A42A28] border-[#A42A28] text-white";
const BRANCH_MOBILE_OFF = "bg-white border-[#E5DBCD] text-[#1C1714]";
const BRANCH_DESKTOP_BASE =
  "w-full flex items-center justify-between gap-4 px-5 py-3.5 text-left border transition-colors";
const BRANCH_DESKTOP_ON = "bg-white border-[#A42A28]";
const BRANCH_DESKTOP_OFF = "border-[#E5DBCD] hover:bg-white/60";

const REGION_BASE =
  "cursor-pointer transition-[fill,stroke,opacity] duration-500";
const REGION_ON =
  "fill-[#C4282A] stroke-[#F2C796] [filter:drop-shadow(0_0_10px_rgba(224,57,58,0.65))]";
const REGION_OFF = "fill-[#2E211C] stroke-[#E8B37C]/35 hover:fill-[#4A3229]";

function labelClass(label: KepriMapLabel): string {
  const left = parseFloat(label.left);
  const align =
    left < 22
      ? "translate-x-[-12px]"
      : left > 78
        ? "-translate-x-[calc(100%-12px)]"
        : "-translate-x-1/2";
  return `absolute ${align} ${label.above ? "-translate-y-full -mt-2" : "mt-2"} whitespace-nowrap font-sans text-[9.5px] sm:text-xs tracking-[0.08em] sm:tracking-[0.1em] uppercase text-white/85 pointer-events-none transition-[left,top] duration-[1100ms] ease-[cubic-bezier(.65,0,.35,1)]`;
}

function setupJaringan(section: HTMLElement): void {
  const map = section.querySelector<HTMLElement>("[data-jaringan-map]");
  const svg = section.querySelector<SVGSVGElement>("svg");
  const zoom = section.querySelector<SVGGElement>("[data-jaringan-zoom]");
  const ping = section.querySelector<HTMLElement>("[data-jaringan-ping]");
  const reset = section.querySelector<HTMLButtonElement>(
    "[data-jaringan-reset]",
  );
  const live = section.querySelector<HTMLElement>("[data-jaringan-live]");
  const selectedName = section.querySelector<HTMLElement>(
    "[data-jaringan-selected-name]",
  );
  const selectedRegion = section.querySelector<HTMLElement>(
    "[data-jaringan-selected-region]",
  );
  const mobileName = section.querySelector<HTMLElement>(
    "[data-jaringan-mobile-name]",
  );
  const mobileRegion = section.querySelector<HTMLElement>(
    "[data-jaringan-mobile-region]",
  );
  const buttons = Array.from(
    section.querySelectorAll<HTMLButtonElement>("[data-jaringan-branch]"),
  );
  const paths = Array.from(
    section.querySelectorAll<SVGPathElement>("path[data-region-id]"),
  );
  if (!map || !svg || !zoom) return;

  let active = 0;

  const render = () => {
    const branch = branches[active] ?? branches[0];
    const selected = kepriRegionsForBranch(branch?.name ?? "");
    const view = kepriMapFrame(selected);
    const whole = selected.length === ALL.length;
    const labels = kepriMapLabels(selected, view);

    for (const button of buttons) {
      const index = Number(button.dataset.jaringanBranch);
      const on = index === active;
      button.setAttribute("aria-pressed", String(on));
      if (button.dataset.branchVariant === "mobile") {
        button.className = `${BRANCH_MOBILE_BASE} ${on ? BRANCH_MOBILE_ON : BRANCH_MOBILE_OFF}`;
      } else {
        button.className = `${BRANCH_DESKTOP_BASE} ${on ? BRANCH_DESKTOP_ON : BRANCH_DESKTOP_OFF}`;
      }
    }

    svg.setAttribute(
      "aria-label",
      `Peta Kepulauan Riau, menyorot wilayah ${branch?.name ?? ""}`,
    );
    zoom.style.transform = `translate(${view.tx}px, ${view.ty}px) scale(${view.s})`;

    for (const path of paths) {
      const id = path.dataset.regionId as KepriRegionId | undefined;
      const on = id ? selected.includes(id) : false;
      path.setAttribute(
        "class",
        `${REGION_BASE} ${on ? REGION_ON : REGION_OFF}`,
      );
      path.setAttribute("stroke-width", on ? "1.2" : "0.8");
    }

    if (ping) {
      ping.style.left = `${((view.cx * view.s + view.tx) / W) * 100}%`;
      ping.style.top = `${((view.cy * view.s + view.ty) / H) * 100}%`;
      ping.style.opacity = whole ? "0" : "1";
    }

    map
      .querySelectorAll<HTMLElement>("[data-jaringan-label]")
      .forEach((element) => element.remove());
    for (const label of labels) {
      const span = document.createElement("span");
      span.dataset.jaringanLabel = "";
      span.setAttribute("aria-hidden", "true");
      span.className = labelClass(label);
      span.style.left = label.left;
      span.style.top = label.top;
      span.textContent = label.name;
      map.insertBefore(span, reset);
    }

    if (reset) reset.hidden = whole;
    if (selectedName) selectedName.textContent = branch?.name ?? "";
    if (selectedRegion) selectedRegion.textContent = branch?.region ?? "";
    if (mobileName) mobileName.textContent = branch?.name ?? "";
    if (mobileRegion) mobileRegion.textContent = branch?.region ?? "";
    if (live) live.textContent = `Cabang terpilih: ${branch?.name ?? ""}`;
  };

  const setActive = (index: number) => {
    if (index < 0 || index >= branches.length || index === active) return;
    active = index;
    render();
  };

  const pickRegion = (id: KepriRegionId) => {
    const index = branches.findIndex((branch) => {
      const regions = kepriRegionsForBranch(branch.name);
      return regions.length < ALL.length && regions.includes(id);
    });
    if (index >= 0) setActive(index);
  };

  for (const button of buttons) {
    const index = Number(button.dataset.jaringanBranch);
    button.addEventListener("click", () => setActive(index));
    if (button.dataset.branchVariant !== "mobile") {
      button.addEventListener("mouseenter", () => setActive(index));
      button.addEventListener("focus", () => setActive(index));
    }
  }
  for (const path of paths) {
    path.addEventListener("click", () => {
      const id = path.dataset.regionId as KepriRegionId | undefined;
      if (id) pickRegion(id);
    });
  }
  reset?.addEventListener("click", () => setActive(0));

  render();
}

export function initJaringanMap(root?: ParentNode): void {
  if (typeof document === "undefined") return;
  const scope = root ?? document;
  const sections =
    scope instanceof HTMLElement && scope.matches("[data-jaringan]")
      ? [scope]
      : Array.from(scope.querySelectorAll<HTMLElement>("[data-jaringan]"));
  for (const section of sections) {
    if (section.dataset.jaringanReady === "true") continue;
    section.dataset.jaringanReady = "true";
    setupJaringan(section);
  }
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => initJaringanMap(), {
      once: true,
    });
  } else {
    initJaringanMap();
  }
}
