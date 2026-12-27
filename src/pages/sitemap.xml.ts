import type { APIRoute } from "astro";

import { getAgenda, getNews } from "@/lib/content";
import { buildSitemapXml } from "@/lib/sitemap";

export const GET: APIRoute = () => {
  const xml = buildSitemapXml(getNews(), getAgenda());
  return new Response(xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
};
