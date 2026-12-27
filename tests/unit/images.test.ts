import { describe, expect, it } from "bun:test";

import {
  IMAGE_WIDTHS,
  imageSrcSet,
  imageTransformUrl,
} from "../../src/lib/images";

const R2_IMAGE = "https://s3.intikepri.com/assets/news/a.jpg";
const TRANSFORM_PREFIX = "https://s3.intikepri.com/cdn-cgi/image/width=";
const DEFAULT_OPTIONS = ",quality=80,format=auto,fit=scale-down";

describe("imageTransformUrl", () => {
  it("builds transform URLs for all allowlisted widths with defaults", () => {
    expect(IMAGE_WIDTHS).toEqual([320, 640, 960, 1280, 1920]);

    for (const width of IMAGE_WIDTHS) {
      expect(imageTransformUrl(R2_IMAGE, width)).toBe(
        `${TRANSFORM_PREFIX}${width}${DEFAULT_OPTIONS}/assets/news/a.jpg`,
      );
    }
  });

  it("supports explicit quality, format, and fit options", () => {
    expect(
      imageTransformUrl(R2_IMAGE, 640, {
        quality: 70,
        format: "webp",
        fit: "cover",
      }),
    ).toBe(
      `${TRANSFORM_PREFIX}640,quality=70,format=webp,fit=cover/assets/news/a.jpg`,
    );
    expect(
      imageTransformUrl(R2_IMAGE, 640, {
        quality: 1,
        format: "baseline-jpeg",
        fit: "contain",
      }),
    ).toBe(
      `${TRANSFORM_PREFIX}640,quality=1,format=baseline-jpeg,fit=contain/assets/news/a.jpg`,
    );
    expect(
      imageTransformUrl(R2_IMAGE, 640, { quality: 100, fit: "pad" }),
    ).toBe(
      `${TRANSFORM_PREFIX}640,quality=100,format=auto,fit=pad/assets/news/a.jpg`,
    );
  });

  it("rejects non-integer or out-of-range quality", () => {
    for (const quality of [0, 101, 80.5, Number.NaN]) {
      expect(() => imageTransformUrl(R2_IMAGE, 640, { quality })).toThrow(
        "Unsupported image quality",
      );
    }
  });

  it("rejects formats and fits outside the allowlist", () => {
    expect(() =>
      imageTransformUrl(R2_IMAGE, 640, {
        format: "svg" as never,
      }),
    ).toThrow("Unsupported image format");
    expect(() =>
      imageTransformUrl(R2_IMAGE, 640, {
        fit: "stretch" as never,
      }),
    ).toThrow("Unsupported image fit");
  });

  it("strips query and hash while preserving encoded path segments", () => {
    expect(
      imageTransformUrl(
        "https://s3.intikepri.com/assets/news/my%20photo.jpg?token=abc&x=1#frag",
        960,
      ),
    ).toBe(
      `${TRANSFORM_PREFIX}960${DEFAULT_OPTIONS}/assets/news/my%20photo.jpg`,
    );
  });

  it("rejects widths outside the allowlist", () => {
    expect(() => imageTransformUrl(R2_IMAGE, 500)).toThrow(
      "Unsupported image width",
    );
    expect(() => imageTransformUrl(R2_IMAGE, 641)).toThrow(
      "Unsupported image width",
    );
  });

  it("returns null for local and non-R2 URLs", () => {
    expect(imageTransformUrl("/images/Logo-INTI.png", 640)).toBeNull();
    expect(
      imageTransformUrl("https://example.com/assets/news/a.jpg", 640),
    ).toBeNull();
    expect(
      imageTransformUrl("http://s3.intikepri.com/assets/news/a.jpg", 640),
    ).toBeNull();
    expect(
      imageTransformUrl("https://s3.intikepri.com/other/a.jpg", 640),
    ).toBeNull();
    expect(
      imageTransformUrl("https://s3.intikepri.com/assets/../secret.jpg", 640),
    ).toBeNull();
    expect(
      imageTransformUrl("https://s3.intikepri.com/assets/", 640),
    ).toBeNull();
  });
});

describe("imageSrcSet", () => {
  it("emits all allowlisted widths by default", () => {
    const srcset = imageSrcSet(R2_IMAGE);
    expect(srcset).not.toBeNull();

    const entries = srcset?.split(", ") ?? [];
    expect(entries).toHaveLength(5);
    expect(entries[0]).toBe(
      `${TRANSFORM_PREFIX}320${DEFAULT_OPTIONS}/assets/news/a.jpg 320w`,
    );
    expect(entries[4]).toBe(
      `${TRANSFORM_PREFIX}1920${DEFAULT_OPTIONS}/assets/news/a.jpg 1920w`,
    );
  });

  it("accepts a custom allowlisted width list", () => {
    expect(imageSrcSet(R2_IMAGE, [320, 960])).toBe(
      `${TRANSFORM_PREFIX}320${DEFAULT_OPTIONS}/assets/news/a.jpg 320w, ${TRANSFORM_PREFIX}960${DEFAULT_OPTIONS}/assets/news/a.jpg 960w`,
    );
  });

  it("rejects non-allowlisted widths in a custom list", () => {
    expect(() => imageSrcSet(R2_IMAGE, [320, 500])).toThrow(
      "Unsupported image width",
    );
  });

  it("returns null for local and non-R2 URLs", () => {
    expect(imageSrcSet("/images/hero-bg.jpeg")).toBeNull();
    expect(imageSrcSet("https://example.com/assets/news/a.jpg")).toBeNull();
  });

  it("returns null when no widths are provided", () => {
    expect(imageSrcSet(R2_IMAGE, [])).toBeNull();
  });
});
