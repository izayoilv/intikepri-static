const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_SLUG_LENGTH = 100;

const ROUTE_PREFIX = {
  news: "berita",
  agenda: "agenda",
} as const;

type RedirectResourceType = keyof typeof ROUTE_PREFIX;

interface RedirectItem {
  resourceType: RedirectResourceType;
  oldSlug: string;
  newSlug: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isValidSlug(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= MAX_SLUG_LENGTH &&
    SLUG_PATTERN.test(value)
  );
}

function parseRedirectItem(value: unknown): RedirectItem | null {
  if (!isRecord(value)) return null;

  const { resource_type, old_slug, new_slug } = value;
  if (resource_type !== "news" && resource_type !== "agenda") {
    return null;
  }
  if (!isValidSlug(old_slug) || !isValidSlug(new_slug)) return null;
  if (old_slug === new_slug) return null;

  return { resourceType: resource_type, oldSlug: old_slug, newSlug: new_slug };
}

export function toRedirectLines(items: unknown): string[] {
  if (!Array.isArray(items)) return [];

  const seen = new Set<string>();
  const lines: string[] = [];

  for (const item of items) {
    const parsed = parseRedirectItem(item);
    if (!parsed) continue;

    const sourceKey = `${parsed.resourceType}:${parsed.oldSlug}`;
    if (seen.has(sourceKey)) continue;
    seen.add(sourceKey);

    const prefix = ROUTE_PREFIX[parsed.resourceType];
    lines.push(
      `/${prefix}/${parsed.oldSlug}/ /${prefix}/${parsed.newSlug}/ 301`,
    );
  }

  return lines.sort();
}
