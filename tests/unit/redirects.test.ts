import { describe, expect, it } from "bun:test";

import { toRedirectLines } from "../../src/lib/redirects";

describe("toRedirectLines", () => {
  it("emits news and agenda redirects with trailing slashes and 301 status", () => {
    expect(
      toRedirectLines([
        {
          resource_type: "news",
          old_slug: "judul-lama",
          new_slug: "judul-baru",
        },
        {
          resource_type: "agenda",
          old_slug: "acara-lama",
          new_slug: "acara-baru",
        },
      ]),
    ).toEqual([
      "/agenda/acara-lama/ /agenda/acara-baru/ 301",
      "/berita/judul-lama/ /berita/judul-baru/ 301",
    ]);
  });

  it("returns an empty list for empty or non-array input", () => {
    expect(toRedirectLines([])).toEqual([]);
    expect(toRedirectLines(null)).toEqual([]);
    expect(toRedirectLines(undefined)).toEqual([]);
    expect(toRedirectLines({})).toEqual([]);
    expect(toRedirectLines("redirects")).toEqual([]);
    expect(toRedirectLines(42)).toEqual([]);
  });

  it("sorts lines deterministically", () => {
    const lines = toRedirectLines([
      {
        resource_type: "news",
        old_slug: "z-lama",
        new_slug: "z-baru",
      },
      {
        resource_type: "agenda",
        old_slug: "b-lama",
        new_slug: "b-baru",
      },
      {
        resource_type: "news",
        old_slug: "a-lama",
        new_slug: "a-baru",
      },
      {
        resource_type: "agenda",
        old_slug: "a-lama",
        new_slug: "a-baru",
      },
    ]);

    expect(lines).toEqual([
      "/agenda/a-lama/ /agenda/a-baru/ 301",
      "/agenda/b-lama/ /agenda/b-baru/ 301",
      "/berita/a-lama/ /berita/a-baru/ 301",
      "/berita/z-lama/ /berita/z-baru/ 301",
    ]);
    expect(
      toRedirectLines([
        {
          resource_type: "agenda",
          old_slug: "a-lama",
          new_slug: "a-baru",
        },
        {
          resource_type: "news",
          old_slug: "a-lama",
          new_slug: "a-baru",
        },
      ]),
    ).toEqual([
      "/agenda/a-lama/ /agenda/a-baru/ 301",
      "/berita/a-lama/ /berita/a-baru/ 301",
    ]);
  });

  it("dedupes by resource type and old slug keeping the first valid target", () => {
    expect(
      toRedirectLines([
        {
          resource_type: "news",
          old_slug: "lama",
          new_slug: "pertama",
        },
        {
          resource_type: "news",
          old_slug: "lama",
          new_slug: "kedua",
        },
        {
          resource_type: "news",
          old_slug: "lama",
          new_slug: "pertama",
        },
        {
          resource_type: "agenda",
          old_slug: "lama",
          new_slug: "agenda-baru",
        },
      ]),
    ).toEqual([
      "/agenda/lama/ /agenda/agenda-baru/ 301",
      "/berita/lama/ /berita/pertama/ 301",
    ]);
  });

  it("skips self redirects, including rename-back rows", () => {
    expect(
      toRedirectLines([
        {
          resource_type: "news",
          old_slug: "sama",
          new_slug: "sama",
        },
        {
          resource_type: "news",
          old_slug: "b",
          new_slug: "a",
        },
        {
          resource_type: "news",
          old_slug: "a",
          new_slug: "a",
        },
        {
          resource_type: "agenda",
          old_slug: "acara",
          new_slug: "acara",
        },
      ]),
    ).toEqual(["/berita/b/ /berita/a/ 301"]);
  });

  it("skips invalid rows before deduping so the next valid row wins", () => {
    expect(
      toRedirectLines([
        {
          resource_type: "news",
          old_slug: "sama",
          new_slug: "sama",
        },
        {
          resource_type: "news",
          old_slug: "lama",
          new_slug: "Valid-Target",
        },
        {
          resource_type: "news",
          old_slug: "lama",
          new_slug: "valid-target",
        },
        null,
        "not-an-object",
        42,
      ]),
    ).toEqual(["/berita/lama/ /berita/valid-target/ 301"]);
  });

  it("skips unknown resource types and malformed fields", () => {
    expect(
      toRedirectLines([
        {
          resource_type: "gallery",
          old_slug: "lama",
          new_slug: "baru",
        },
        {
          resource_type: "NEWS",
          old_slug: "lama",
          new_slug: "baru",
        },
        {
          resource_type: 1,
          old_slug: "lama",
          new_slug: "baru",
        },
        {
          resource_type: "news",
          old_slug: "lama",
          new_slug: null,
        },
        {
          resource_type: "agenda",
          old_slug: "lama",
        },
        {
          resource_type: "news",
          old_slug: 123,
          new_slug: "baru",
        },
      ]),
    ).toEqual([]);
  });

  it("skips slugs that are unsafe for _redirects lines", () => {
    const unsafeSlugs = [
      "",
      " ",
      "-awal",
      "akhir-",
      "ganda--strip",
      "Huruf-Besar",
      "dengan spasi",
      "dengan_garis",
      "dengan/tarit",
      "dengan.titik",
      "dengan?query",
      "../keluar",
      "a".repeat(101),
    ];

    const items = unsafeSlugs.flatMap((slug, index) => [
      {
        resource_type: "news",
        old_slug: slug,
        new_slug: `tujuan-${index}`,
      },
      {
        resource_type: "agenda",
        old_slug: `sumber-${index}`,
        new_slug: slug,
      },
    ]);

    expect(toRedirectLines(items)).toEqual([]);
  });

  it("accepts valid slug edge cases", () => {
    expect(
      toRedirectLines([
        {
          resource_type: "news",
          old_slug: "a",
          new_slug: "0",
        },
        {
          resource_type: "agenda",
          old_slug: "a".repeat(100),
          new_slug: "acara-2026-12-28",
        },
      ]),
    ).toEqual([
      `/agenda/${"a".repeat(100)}/ /agenda/acara-2026-12-28/ 301`,
      "/berita/a/ /berita/0/ 301",
    ]);
  });

  it("ignores extra fields on valid items", () => {
    expect(
      toRedirectLines([
        {
          resource_type: "news",
          old_slug: "lama",
          new_slug: "baru",
          resource_id: 7,
          created_at: 123,
        },
      ]),
    ).toEqual(["/berita/lama/ /berita/baru/ 301"]);
  });
});
