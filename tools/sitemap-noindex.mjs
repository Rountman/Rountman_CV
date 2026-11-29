// Filtr pro @astrojs/sitemap (astro.config.mjs): do sitemap jen stránky bez <meta name="robots" content="noindex…">.
// Integrace volá filtr v astro:build:done, kdy jsou stránky v dist/ už zapsané: URL stránky se převede na
// dist/<cesta>/index.html a přečte se meta robots. Jeden zdroj pravdy = prop `noindex` v Base.astro (žádný
// ručně psaný seznam stránek). Stránka, kterou nejde přečíst, zůstane v sitemap (a vypíše varování).
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const NOINDEX = /<meta\s+name=["']robots["']\s+content=["'][^"']*noindex/i;

/** cesta k HTML stránky v dist/ pro absolutní URL stránky (site + base se odříznou) */
export function htmlFor(url, { dist = join(process.cwd(), 'dist'), base = process.env.BASE_PATH || '/' } = {}) {
  let path = new URL(url).pathname;
  const b = base.endsWith('/') ? base : base + '/';
  if (b !== '/' && path.startsWith(b)) path = '/' + path.slice(b.length);
  const rel = decodeURIComponent(path).replace(/^\/+/, '');
  return rel.endsWith('.html') ? join(dist, rel) : join(dist, rel, 'index.html');
}

/** true = stránka patří do sitemap */
export function indexable(url) {
  const file = htmlFor(url);
  if (!existsSync(file)) {
    console.warn(`[sitemap] ${url}: ${file} nenalezen, nechávám v sitemap`);
    return true;
  }
  return !NOINDEX.test(readFileSync(file, 'utf8'));
}
