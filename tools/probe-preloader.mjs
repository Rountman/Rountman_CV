// Brána 18e – preloader (jen stránky typu web v gate.config.json).
//
//   node tools/probe-preloader.mjs <url>
//
// Zdržené assety: route zdrží obrázky a skripty o 5 s. Po 3 s od načtení dokumentu musí být vidět obsah hera:
// první nadpis v <main> (h1, jinak první text) má opacity > 0.1, je v okně a ve středu jeho obdélníku není nic
// jiného (žádný překryv / preloader nad ním). Preloader = prvek [data-preloader] (konvence knihovny).
// Bez JS: žádný [data-preloader] viditelný, obsah hera vidět.
// Výstup: JSON na stdout; exit 1, když něco neprojde.
import { chromium } from 'playwright';

const url = process.argv.slice(2).find((a) => a.startsWith('http'));
if (!url) { console.error('chybí URL'); process.exit(2); }
const fails = [];
const browser = await chromium.launch();
const heroState = (page) => page.evaluate(() => {
  const el = document.querySelector('main h1') || [...document.querySelectorAll('main *')].find((e) => e.children.length === 0 && e.textContent.trim());
  if (!el) return { found: false };
  let o = 1;
  for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none') o = 0; o *= Number(cs.opacity); }
  const b = el.getBoundingClientRect();
  const hit = document.elementFromPoint(b.left + b.width / 2, b.top + Math.min(b.height / 2, 20));
  const pre = [...document.querySelectorAll('[data-preloader]')].filter((p) => { const cs = getComputedStyle(p); return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05; });
  return { found: true, text: el.textContent.trim().slice(0, 40), opacity: +o.toFixed(2), inView: b.bottom > 0 && b.top < innerHeight, covered: !!hit && !el.contains(hit) && !hit.contains(el), preloaders: pre.length, hasPreloader: !!document.querySelector('[data-preloader]') };
});

// se zdrženými assety
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
await ctx.route('**/*', async (route) => {
  const t = route.request().resourceType();
  if (t === 'image' || t === 'script') await new Promise((r) => setTimeout(r, 5000));
  await route.continue().catch(() => {});
});
const page = await ctx.newPage();
await page.goto(url, { waitUntil: 'commit' });
await page.waitForTimeout(3000);
const delayed = await heroState(page);
if (!delayed.found) fails.push('po 3 s: v <main> není nadpis ani text hera');
else if (delayed.opacity <= 0.1 || !delayed.inView || delayed.covered) fails.push(`po 3 s se zdrženými assety obsah hera není vidět (opacity ${delayed.opacity}, v okně ${delayed.inView}, zakrytý ${delayed.covered}, preloaderů ${delayed.preloaders})`);
await ctx.close();

// bez JS
const nctx = await browser.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false });
const np = await nctx.newPage();
await np.goto(url, { waitUntil: 'load' });
const nojs = await heroState(np);
if (nojs.preloaders) fails.push(`bez JS je vidět preloader ([data-preloader] ×${nojs.preloaders})`);
if (!nojs.found || nojs.opacity <= 0.1 || nojs.covered) fails.push('bez JS obsah hera není vidět');
await nctx.close();
await browser.close();
console.log(JSON.stringify({ url, delayed, nojs, fails }, null, 1));
process.exit(fails.length ? 1 : 0);
