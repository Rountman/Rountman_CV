// robots.txt generovaný při buildu: adresa sitemap z SITE_URL a BASE_PATH (astro.config.mjs), žádná ručně psaná
// doména. Stránky s noindex vynechává sitemap (tools/sitemap-noindex.mjs) a mají meta robots v Base.astro.
import type { APIRoute } from 'astro';

export const GET: APIRoute = ({ site }) => {
  const base = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}/`;
  const sitemap = new URL(`${base}sitemap-index.xml`, site);
  return new Response(`User-agent: *\nAllow: /\n\nSitemap: ${sitemap.href}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
