import type { APIRoute } from "astro";

import { SITE_URL } from "@/lib/site";

const ROUTES = [
  "/",
  "/tentang-kami/",
  "/berita/",
  "/agenda/",
  "/galeri/",
  "/direktori/",
  "/pustaka/",
  "/bergabung/",
];

export const GET: APIRoute = () => {
  const urls = ROUTES.map(
    (route) => `  <url>\n    <loc>${SITE_URL}${route}</loc>\n  </url>`,
  ).join("\n");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  return new Response(xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
};
