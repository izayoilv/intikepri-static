import type { APIRoute } from "astro";

import { SITE_URL } from "@/lib/site";

export const GET: APIRoute = () => {
  const body = `User-Agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`;
  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
};
