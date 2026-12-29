const SVG_NS = "http://www.w3.org/2000/svg";

type IconTag = "path" | "circle" | "rect";
type IconNode = readonly [tag: IconTag, attrs: Record<string, string>];

const ICONS = {
  "lucide:play": {
    nodes: [
      [
        "path",
        {
          d: "M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z",
        },
      ],
    ],
  },
  "lucide:file-text": {
    nodes: [
      [
        "path",
        {
          d: "M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z",
        },
      ],
      ["path", { d: "M14 2v5a1 1 0 0 0 1 1h5" }],
      ["path", { d: "M10 9H8" }],
      ["path", { d: "M16 13H8" }],
      ["path", { d: "M16 17H8" }],
    ],
  },
  "lucide:calendar": {
    nodes: [
      ["path", { d: "M8 2v3" }],
      ["path", { d: "M16 2v3" }],
      ["rect", { width: "18", height: "18", x: "3", y: "3", rx: "2" }],
      ["path", { d: "M3 9h18" }],
    ],
  },
  "lucide:user": {
    nodes: [
      ["path", { d: "M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" }],
      ["circle", { cx: "12", cy: "7", r: "4" }],
    ],
  },
  "lucide:book-open": {
    nodes: [
      [
        "path",
        {
          d: "M12 5v16m8.001-2A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2a5 5 0 0 1 4-2z",
        },
      ],
    ],
  },
  "lucide:chevron-left": {
    nodes: [["path", { d: "m15 18l-6-6l6-6" }]],
  },
  "lucide:chevron-right": {
    nodes: [["path", { d: "m9 18l6-6l-6-6" }]],
  },
  "lucide:arrow-right": {
    nodes: [["path", { d: "M5 12h14m-7-7l7 7l-7 7" }]],
  },
  "lucide:x": {
    nodes: [["path", { d: "M18 6L6 18M6 6l12 12" }]],
  },
} as const satisfies Record<string, { nodes: readonly IconNode[] }>;

export type PustakaIconName = keyof typeof ICONS;

function svgNode(tag: IconTag, attrs: Record<string, string>): SVGElement {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) {
    element.setAttribute(name, value);
  }
  return element;
}

export function createPustakaIcon(
  name: PustakaIconName,
  size: number,
  className?: string,
): SVGSVGElement {
  const spec: { nodes: readonly IconNode[] } = ICONS[name];
  const iconName = name.slice(name.indexOf(":") + 1);
  const svg = document.createElementNS(SVG_NS, "svg");
  const attrs: Record<string, string> = {
    xmlns: SVG_NS,
    width: String(size),
    height: String(size),
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "2",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    class: ["lucide", `lucide-${iconName}`, className]
      .filter(Boolean)
      .join(" "),
    "aria-hidden": "true",
  };
  for (const [attr, value] of Object.entries(attrs)) {
    svg.setAttribute(attr, value);
  }
  for (const [tag, nodeAttrs] of spec.nodes) {
    svg.append(svgNode(tag, nodeAttrs));
  }
  return svg;
}
