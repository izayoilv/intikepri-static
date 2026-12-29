import { ORG_NAME, SITE_NAME, SITE_URL } from "@/lib/site";

export { SITE_NAME, SITE_URL };

export const DEFAULT_OG_IMAGE = {
  url: "/images/og-image.jpg",
  width: 1200,
  height: 630,
  alt: `${SITE_NAME} — ${ORG_NAME}`,
} as const;

export interface PageMetaInput {
  title: string;
  description: string;
  /** Use the title verbatim instead of appending "| INTI Kepri". */
  absoluteTitle?: boolean;
  /** Site-relative canonical path with trailing slash, e.g. "/berita/". */
  path: string;
  image?: string | null;
  type?: "website" | "article";
  publishedTime?: string;
  noindex?: boolean;
}

export type RobotsDirective = "index, follow" | "noindex, follow";

export interface PageMeta {
  title: string;
  fullTitle: string;
  description: string;
  canonicalPath: string;
  image: string;
  imageAlt: string;
  type: "website" | "article";
  publishedTime?: string;
  noindex: boolean;
  robots: RobotsDirective;
}

function normalizeCanonicalPath(rawPath: string): string {
  const pathWithoutQuery = rawPath.trim().split(/[?#]/, 1)[0] ?? "";
  if (!pathWithoutQuery) return "/";
  const withLeadingSlash = pathWithoutQuery.startsWith("/")
    ? pathWithoutQuery
    : `/${pathWithoutQuery}`;
  const collapsed = withLeadingSlash.replace(/\/+/g, "/");
  const withoutTrailingSlash = collapsed.replace(/\/+$/, "");
  return withoutTrailingSlash ? `${withoutTrailingSlash}/` : "/";
}

function resolveImageUrl(image: string): string {
  if (/^https?:\/\//i.test(image)) return image;
  return new URL(image, `${SITE_URL}/`).toString();
}

export function buildPageMeta({
  title,
  description,
  absoluteTitle = false,
  path,
  image,
  type = "website",
  publishedTime,
  noindex = false,
}: PageMetaInput): PageMeta {
  const fullTitle = absoluteTitle ? title : `${title} | ${SITE_NAME}`;
  const customImage = typeof image === "string" ? image.trim() : "";
  const canonicalPath = normalizeCanonicalPath(path);

  return {
    title,
    fullTitle,
    description,
    canonicalPath,
    image: customImage
      ? resolveImageUrl(customImage)
      : resolveImageUrl(DEFAULT_OG_IMAGE.url),
    imageAlt: customImage ? title : DEFAULT_OG_IMAGE.alt,
    type,
    ...(type === "article" && publishedTime ? { publishedTime } : {}),
    noindex,
    robots: noindex ? "noindex, follow" : "index, follow",
  };
}
