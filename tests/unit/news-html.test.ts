import { describe, expect, it } from "bun:test";

import { newsToHtml, newsToLedeHtml } from "../../src/lib/news-html";

describe("news HTML sanitization", () => {
  it("strips scripts, javascript links, and unsafe iframes", () => {
    const raw = JSON.stringify({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              marks: [
                {
                  type: "link",
                  attrs: { href: "javascript:alert(1)", target: "_blank" },
                },
              ],
              text: "Klik",
            },
          ],
        },
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              marks: [
                {
                  type: "link",
                  attrs: { href: "https://intikepri.com", target: "_blank" },
                },
              ],
              text: "Situs",
            },
          ],
        },
      ],
    });
    const html = newsToHtml(raw);
    expect(html).not.toMatch(/javascript:/i);
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('href="https://intikepri.com"');
  });

  it("sanitizes raw HTML fallback and preserves text alignment only", () => {
    const raw =
      '<p style="text-align: center; position: fixed">Halo</p><script>alert(1)</script><img src="x" onerror="alert(1)"><iframe src="https://evil.example/embed/x"></iframe>';
    const html = newsToHtml(raw);
    expect(html).not.toContain("<script");
    expect(html).not.toContain("onerror");
    expect(html).not.toContain("position");
    expect(html).not.toContain("evil.example");
    expect(html).toContain("text-align: center");
  });

  it("splits the first paragraph into lede and keeps a sanitized body", () => {
    const raw = JSON.stringify({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Paragraf pembuka." }],
        },
        {
          type: "paragraph",
          content: [{ type: "text", text: "Paragraf kedua." }],
        },
      ],
    });
    const content = newsToLedeHtml(raw);
    expect(content.lede).toContain("Paragraf pembuka.");
    expect(content.body).toContain("Paragraf kedua.");
    expect(content.body).not.toContain("Paragraf pembuka.");
  });
});
