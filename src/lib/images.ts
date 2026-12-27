export const IMAGE_WIDTHS = [320, 640, 960, 1280, 1920] as const;

export type ImageWidth = (typeof IMAGE_WIDTHS)[number];

export const IMAGE_FORMATS = [
  "auto",
  "avif",
  "webp",
  "jpeg",
  "baseline-jpeg",
  "json",
] as const;

export type ImageFormat = (typeof IMAGE_FORMATS)[number];

export const IMAGE_FITS = [
  "scale-down",
  "contain",
  "cover",
  "crop",
  "aspect-crop",
  "pad",
  "squeeze",
  "scale-up",
] as const;

export type ImageFit = (typeof IMAGE_FITS)[number];

export interface ImageTransformOptions {
  quality?: number;
  format?: ImageFormat;
  fit?: ImageFit;
}

const ALLOWED_WIDTHS = new Set<number>(IMAGE_WIDTHS);
const ALLOWED_FORMATS = new Set<string>(IMAGE_FORMATS);
const ALLOWED_FITS = new Set<string>(IMAGE_FITS);
const R2_HOST = "s3.intikepri.com";
const R2_ASSET_PREFIX = "/assets/";

function validateTransformOptions(opts: ImageTransformOptions): void {
  const quality = opts.quality ?? 80;
  if (!Number.isInteger(quality) || quality < 1 || quality > 100) {
    throw new Error("Unsupported image quality");
  }
  const format = opts.format ?? "auto";
  if (!ALLOWED_FORMATS.has(format)) {
    throw new Error("Unsupported image format");
  }
  const fit = opts.fit ?? "scale-down";
  if (!ALLOWED_FITS.has(fit)) {
    throw new Error("Unsupported image fit");
  }
}

function r2AssetPath(originalUrl: string): string | null {
  let url: URL;
  try {
    url = new URL(originalUrl);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.hostname !== R2_HOST || url.port) {
    return null;
  }
  if (
    !url.pathname.startsWith(R2_ASSET_PREFIX) ||
    url.pathname.length <= R2_ASSET_PREFIX.length
  ) {
    return null;
  }
  return url.pathname;
}

export function imageTransformUrl(
  originalUrl: string,
  width: number,
  opts: ImageTransformOptions = {},
): string | null {
  const assetPath = r2AssetPath(originalUrl);
  if (!assetPath) return null;
  if (!Number.isInteger(width) || !ALLOWED_WIDTHS.has(width)) {
    throw new Error("Unsupported image width");
  }
  validateTransformOptions(opts);

  const quality = opts.quality ?? 80;
  const format = opts.format ?? "auto";
  const fit = opts.fit ?? "scale-down";
  const options = `width=${width},quality=${quality},format=${format},fit=${fit}`;
  return `https://${R2_HOST}/cdn-cgi/image/${options}${assetPath}`;
}

export function imageSrcSet(
  originalUrl: string,
  widths: readonly number[] = IMAGE_WIDTHS,
): string | null {
  if (!r2AssetPath(originalUrl) || widths.length === 0) return null;

  return widths
    .map((width) => {
      const url = imageTransformUrl(originalUrl, width);
      if (!url) return "";
      return `${url} ${width}w`;
    })
    .join(", ");
}
