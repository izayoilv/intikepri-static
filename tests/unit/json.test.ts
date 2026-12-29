import { describe, expect, it } from "bun:test";

import { safeJsonScript } from "../../src/lib/json";

describe("safeJsonScript", () => {
  it("escapes < so CMS text cannot close the script tag early", () => {
    const value = { title: "</script><script>alert(1)</script>" };
    const raw = safeJsonScript(value);

    expect(raw).not.toContain("<");
    expect(raw).toContain("\\u003c/script>");
    expect(JSON.parse(raw)).toEqual(value);
  });

  it("escapes every less-than character including comments", () => {
    const raw = safeJsonScript({ text: "a < b <!-- c -->" });

    expect(raw).not.toContain("<");
    expect(JSON.parse(raw)).toEqual({ text: "a < b <!-- c -->" });
  });

  it("serializes objects, arrays, and undefined", () => {
    expect(JSON.parse(safeJsonScript({ a: 1, b: [true, null, "x"] }))).toEqual({
      a: 1,
      b: [true, null, "x"],
    });
    expect(safeJsonScript(undefined)).toBe("null");
  });
});
