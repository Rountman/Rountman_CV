// Poster 3D jádra: statický obrázek 1. kotvy pro každou stránku s <CoreStage> (data-core-canvas).
//
//   node tools/render-core-poster.mjs [--force]        (běží jako postbuild; CORE_POSTER=skip = přeskočit)
//
// 1. V dist/ najde stránky s data-core-canvas, z HTML vezme 1. kotvu (data-core) a materiál stránky.
// 2. Hash ze zdrojů, které ovlivní vzhled 1. kotvy (bez ruční verze): celé soubory core/scene.ts (materiály,
//    světla, kamera, prostředí), core/shapes.ts (tvary) a core/anchors.ts (výchozí mobilní hodnoty), objekt CORE
//    ze schema.ts (výchozí hodnoty, předvolby, tvary), 1. kotva a materiál stránky, barva --core-color z tokens.css.
//    Konce řádků se sjednotí (CRLF / LF z gitu nezmění hash). Jakákoli úprava scene.ts = nový render.
// 3. Hash sedí s public/core/<page>.json a soubory existují → nic (build v CI bez GPU nic nerenderuje).
// 4. Jinak render: vlastní statický server nad dist/, Playwright Chromium s GPU, stránka ?poster (canvas na
//    průhledném pozadí, failIfMajorPerformanceCaveat jen tady vypnuté → vyrenderuje i softwarové WebGL v CI).
//    Varianty: desktop 1440×900 a mobil 390×844 (mobilní hodnoty kotvy), DPR 2. Snímek se ořízne na objekt
//    (alfa > 0) a uloží jako WebP ≤ 60 KB (kvalita se snižuje, dokud se nevejde) do public/core/ (commitovat)
//    + umístění vůči 1. obrazovce (CoreStage.astro). Pak znovu astro build, aby HTML neslo nové umístění.
// 5. Render selže: starý poster zůstane a build vypíše warn „poster zastaralý“; když poster není vůbec,
//    stránka má CSS kouli (CoreStage). Build kvůli posteru nikdy nespadne.
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, mkdirSync, copyFileSync } from 'node:fs';
import { join, relative, extname, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { spawnSync } from 'node:child_process';
import { CORE } from '../src/scripts/motion/schema.ts';

/** zdrojové soubory scény v hashi posteru */
const SOURCES = ['scene.ts', 'shapes.ts', 'anchors.ts'];
const MAX_BYTES = 60 * 1024;
const DPR = 2;
const VARIANTS = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844, isMobile: true, hasTouch: true },
};
const root = join(import.meta.dirname, '..');
const dist = join(root, 'dist');
const out = join(root, 'public', 'core');
const force = process.argv.includes('--force');
const warn = (m) => console.warn(`\x1b[33m[poster] ${m}\x1b[0m`);
const log = (m) => console.log(`[poster] ${m}`);

if (process.env.CORE_POSTER === 'skip') { log('CORE_POSTER=skip → přeskočeno'); process.exit(0); }
if (!existsSync(dist)) { warn('dist/ chybí, spusť nejdřív astro build'); process.exit(0); }

const decode = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : f.endsWith('.html') ? [p] : []; });

/** --core-color z :root v tokens.css, var() dosazené */
function coreColor() {
  const css = readFileSync(join(root, 'src', 'styles', 'tokens.css'), 'utf8');
  const vars = {};
  for (const m of css.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) if (!(m[1] in vars)) vars[m[1]] = m[2].trim();
  const resolve = (v, n = 0) => (n > 10 ? v : v.replace(/var\(--([\w-]+)\)/g, (_, k) => resolve(vars[k] ?? '', n + 1)));
  return resolve(vars['core-color'] ?? '#ffffff');
}

/** obsah zdrojů scény (LF) */
const sources = () => Object.fromEntries(SOURCES.map((f) => [f, readFileSync(join(root, 'src', 'scripts', 'core', f), 'utf8').replace(/\r\n/g, '\n')]));

const pages = [];
for (const file of walk(dist)) {
  const html = readFileSync(file, 'utf8');
  const canvas = html.match(/<canvas[^>]*data-core-canvas[^>]*>/);
  if (!canvas) continue;
  const page = canvas[0].match(/data-core-page="([^"]+)"/)?.[1];
  const material = canvas[0].match(/data-core-material="([^"]+)"/)?.[1] ?? 'glass';
  const first = html.match(/data-core="([^"]*)"/)?.[1];
  if (!page || !first) { warn(`${relative(dist, file)}: chybí data-core-page nebo data-core`); continue; }
  let anchor;
  try { anchor = JSON.parse(decode(first)); } catch { warn(`${page}: neplatný JSON 1. kotvy → bez posteru`); continue; }
  if (Array.isArray(anchor)) anchor = anchor[0];
  const mat = anchor.material || material;
  const input = { sources: sources(), core: CORE, anchor, material: mat, color: coreColor() };
  const hash = createHash('sha256').update(JSON.stringify(input)).digest('hex').slice(0, 16);
  const path = '/' + relative(dist, file).split(sep).join('/').replace(/index\.html$/, '');
  pages.push({ page, path, hash });
}
if (!pages.length) { log('žádná stránka s data-core-canvas'); process.exit(0); }

const metaOf = (page) => {
  const f = join(out, `${page}.json`);
  if (!existsSync(f)) return null;
  const m = JSON.parse(readFileSync(f, 'utf8'));
  return existsSync(join(out, m.desktop.file)) && existsSync(join(out, m.mobile.file)) ? m : null;
};
const todo = pages.filter((p) => force || metaOf(p.page)?.hash !== p.hash);
for (const p of pages) if (!todo.includes(p)) log(`${p.page}: aktuální (${p.hash})`);
if (!todo.length) process.exit(0);

// statický server nad dist/ (BASE_PATH se odřízne)
const base = (process.env.BASE_PATH || '/').replace(/\/?$/, '/');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.avif': 'image/avif', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.xml': 'application/xml' };
const server = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.startsWith(base)) p = '/' + p.slice(base.length);
  let f = join(dist, p);
  if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
  if (!existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' });
  res.end(readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;

let browser = null;
let sharp = null;
try {
  ({ default: sharp } = await import('sharp'));
  const { chromium } = await import('playwright');
  browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
} catch (e) {
  browser = null;
  for (const p of todo) failed(p, `Chromium / sharp nejde spustit: ${e.message.split('\n')[0]}`);
}

function failed(p, why) {
  const old = metaOf(p.page);
  if (old) warn(`${p.page}: poster zastaralý (hash ${old.hash} ≠ ${p.hash}), render selhal: ${why}`);
  else warn(`${p.page}: poster chybí a render selhal (${why}) → stránka má CSS kouli`);
}

/** snímek okna → oříznutí na objekt (alfa > 0) → WebP ≤ 60 KB + umístění vůči 1. obrazovce */
async function variant(p, name) {
  const v = VARIANTS[name];
  const ctx = await browser.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: DPR, isMobile: v.isMobile, hasTouch: v.hasTouch });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  try {
    await page.goto(`${origin}${base}${p.path.slice(1)}?poster&probe`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__core?.posterReady || window.__core?.state?.posterOnly, null, { timeout: 30000 });
    const st = await page.evaluate(() => ({ ready: !!window.__core.posterReady, why: window.__core.state.posterOnly, pose: window.__core.pose }));
    if (!st.ready) throw new Error(`stránka nechala jen poster (${st.why})`);
    // ustálený stav: lerp stojí a obdélník objektu se mezi dvěma dotazy nezměnil (první stav může přijít dřív,
    // než mobilní emulace usadí velikost okna)
    let prev = '';
    for (let k = 0; k < 50; k++) {
      await page.waitForTimeout(200);
      const i = await page.evaluate(() => window.__core.info());
      const key = JSON.stringify(i.rect) + i.size;
      if (!i.moving && key === prev) break;
      prev = key;
    }
    await page.waitForTimeout(200);
    if (errors.length) throw new Error(`chyby v konzoli: ${errors.join(' | ')}`);
    const png = await page.screenshot({ omitBackground: true, type: 'png' });
    const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let x0 = info.width, y0 = info.height, x1 = -1, y1 = -1;
    for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
      if (data[(y * info.width + x) * 4 + 3] > 3) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 < 0) throw new Error('prázdný snímek (objekt se nevykreslil)');
    const pad = 4;
    x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
    x1 = Math.min(info.width - 1, x1 + pad); y1 = Math.min(info.height - 1, y1 + pad);
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    const crop = sharp(png).extract({ left: x0, top: y0, width: bw, height: bh });
    let webp, quality;
    for (quality of [82, 75, 68, 60, 52, 45, 38]) {
      webp = await crop.clone().webp({ quality, alphaQuality: 90, effort: 6 }).toBuffer();
      if (webp.length <= MAX_BYTES) break;
    }
    if (webp.length > MAX_BYTES) warn(`${p.page} ${name}: ${Math.round(webp.length / 1024)} KB i při kvalitě ${quality} (limit 60 KB)`);
    const file = `${p.page}-${name}.webp`;
    writeFileSync(join(out, file), webp);
    // umístění: střed objektu (1 + x) / 2 šířky, (1 − y) / 2 výšky; posun a šířka ve svh (CSS px / výška okna)
    const H = v.height;
    const cx = ((1 + st.pose.x) / 2) * v.width, cy = ((1 - st.pose.y) / 2) * H;
    const r = (n) => Math.round(n * 1e4) / 1e4;
    return {
      file, w: Math.round(bw / DPR), h: Math.round(bh / DPR),
      x: r((1 + st.pose.x) / 2), y: r((1 - st.pose.y) / 2),
      dx: r(((x0 / DPR - cx) / H) * 100), dy: r(((y0 / DPR - cy) / H) * 100), sw: r(((bw / DPR) / H) * 100),
      bytes: webp.length, quality,
    };
  } finally {
    await ctx.close();
  }
}

let changed = false;
if (browser) {
  mkdirSync(out, { recursive: true });
  for (const p of todo) {
    try {
      const desktop = await variant(p, 'desktop');
      const mobile = await variant(p, 'mobile');
      writeFileSync(join(out, `${p.page}.json`), JSON.stringify({ hash: p.hash, rendered: new Date().toISOString(), desktop, mobile }, null, 2) + '\n');
      mkdirSync(join(dist, 'core'), { recursive: true });
      for (const f of [desktop.file, mobile.file, `${p.page}.json`]) copyFileSync(join(out, f), join(dist, 'core', f));
      log(`${p.page}: vyrenderováno (${p.hash}) – desktop ${desktop.w}×${desktop.h} ${Math.round(desktop.bytes / 1024)} KB q${desktop.quality}, mobil ${mobile.w}×${mobile.h} ${Math.round(mobile.bytes / 1024)} KB q${mobile.quality}`);
      changed = true;
    } catch (e) {
      failed(p, e.message.split('\n')[0]);
    }
  }
  await browser.close();
}
server.close();

if (changed) {
  log('nový poster → astro build znovu (HTML s novým umístěním)');
  const r = spawnSync(process.execPath, [join(root, 'node_modules', 'astro', 'bin', 'astro.mjs'), 'build'], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
  if (r.status !== 0) { warn('opakovaný astro build selhal'); process.exit(1); }
}
