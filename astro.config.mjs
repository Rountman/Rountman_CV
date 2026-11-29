import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { indexable } from './tools/sitemap-noindex.mjs';

// SITE_URL = produkční adresa webu (canonical, og:url, sitemap, robots.txt); lokálně localhost.
// GitHub Pages:
// - vlastní doména nebo repo <user>.github.io → BASE_PATH nenastavuj ("/")
// - projektová stránka <user>.github.io/<repo> → BASE_PATH=/<repo>/ (nastavuje workflow)
export default defineConfig({
  site: process.env.SITE_URL || 'http://localhost:4321',
  base: process.env.BASE_PATH || '/',
  build: { inlineStylesheets: 'auto', assets: 'assets' },
  // sitemap-index.xml + sitemap-0.xml; stránky s noindex (prop v Base.astro) vynechá filtr podle HTML v dist/
  integrations: [sitemap({ filter: indexable })],
  // worker 3D jádra (core/worker.ts) jako ES modul: three.js v něm je dynamický import (vlastní chunk)
  vite: { worker: { format: 'es' } },
});
