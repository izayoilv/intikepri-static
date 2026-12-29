import { imageSrcSet } from "@/lib/images";

const IMAGE_SIZES = "(max-width: 896px) 100vw, 672px";
const IMG_TAG = /<img\b([^>]*)>/gi;
const ATTR = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*"([^"]*)"/g;

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  apos: "'",
  gt: ">",
  lt: "<",
  nbsp: "\u00a0",
  quot: '"',
};

function decodeEntities(value: string): string {
  return value.replace(
    /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,
    (match, raw: string) => {
      if (raw.startsWith("#")) {
        const code =
          raw[1]?.toLowerCase() === "x"
            ? Number.parseInt(raw.slice(2), 16)
            : Number.parseInt(raw.slice(1), 10);
        try {
          return String.fromCodePoint(code);
        } catch {
          return match;
        }
      }
      return NAMED_ENTITIES[raw.toLowerCase()] ?? match;
    },
  );
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function parseAttrs(raw: string): Map<string, string> {
  const attrs = new Map<string, string>();
  for (const match of raw.matchAll(ATTR)) {
    const name = match[1]?.toLowerCase();
    const value = match[2];
    if (name && value !== undefined) attrs.set(name, value);
  }
  return attrs;
}

function wrapImage(rawAttrs: string): string {
  const attrs = parseAttrs(rawAttrs);
  const srcRaw = attrs.get("src") ?? "";
  const altRaw = attrs.get("alt") ?? "";
  const classRaw = decodeEntities(attrs.get("class") ?? "");
  const sizeClass = classRaw.includes("img-s")
    ? " img-s"
    : classRaw.includes("img-m")
      ? " img-m"
      : "";
  const srcset = srcRaw ? imageSrcSet(decodeEntities(srcRaw)) : null;
  const srcsetAttrs = srcset
    ? ` srcset="${escapeAttr(srcset)}" sizes="${IMAGE_SIZES}"`
    : "";

  return `<div class="article-img-wrap${sizeClass}"><img src="${srcRaw}" alt="${altRaw}" width="1280" height="720" loading="lazy" decoding="async"${srcsetAttrs}></div>`;
}

export function wrapArticleImages(html: string): string {
  if (!html) return "";
  return html.replace(IMG_TAG, (_match, rawAttrs: string) =>
    wrapImage(rawAttrs),
  );
}
