const SVG_NS = "http://www.w3.org/2000/svg";

export type AgendaIconName =
  "arrow-right" | "calendar" | "chevron-right" | "clock" | "map-pin";

function svgNode<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string>,
): SVGElementTagNameMap[K] {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) {
    element.setAttribute(name, value);
  }
  return element;
}

export function createAgendaIcon(
  name: AgendaIconName,
  size: number,
  className?: string,
): SVGSVGElement {
  const svg = svgNode("svg", {
    xmlns: SVG_NS,
    width: String(size),
    height: String(size),
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "2",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    class: ["lucide", `lucide-${name}`, className].filter(Boolean).join(" "),
    "aria-hidden": "true",
  });
  if (name === "clock") {
    svg.append(
      svgNode("circle", { cx: "12", cy: "12", r: "10" }),
      svgNode("path", { d: "M12 6v6l4 2" }),
    );
  } else if (name === "map-pin") {
    svg.append(
      svgNode("path", {
        d: "M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0",
      }),
      svgNode("circle", { cx: "12", cy: "10", r: "3" }),
    );
  } else if (name === "chevron-right") {
    svg.append(svgNode("path", { d: "m9 18 6-6-6-6" }));
  } else if (name === "arrow-right") {
    svg.append(svgNode("path", { d: "M5 12h14m-7-7l7 7l-7 7" }));
  } else {
    svg.append(
      svgNode("path", { d: "M8 2v3" }),
      svgNode("path", { d: "M16 2v3" }),
      svgNode("rect", {
        x: "3",
        y: "3",
        width: "18",
        height: "18",
        rx: "2",
      }),
      svgNode("path", { d: "M3 9h18" }),
    );
  }
  return svg;
}
