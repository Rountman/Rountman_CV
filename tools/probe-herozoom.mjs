// Ověření data-hero-zoom čísly a snímky.
//
//   node tools/probe-herozoom.mjs [url] [--modes desktop,mobile,reduced] [--points 0,25,50,75,100]
//   výchozí url http://localhost:4321/playground (stránka musí běžet: npm run preview)
//
// Desktop / mobil: na bodech efektu (% z ScrollTriggeru 'top top' → 'bottom top') scale, wdth, opacity, blur
//   nadpisu proti timeline (desktop: scale 1 → 3.2 power2.in v 0–0.75, wdth min → max v 0–0.5, opacity a blur
//   v 0.75–1; mobil: scale 1 → 1.8, wdth beze změny, bez bluru); snímky → screens/<host>/probe-herozoom-*.jpg.
//   Na 0 % opacity 1 (LCP). ½ obrazovky po konci efektu: hero je pryč a střed okna patří obsahu dalších sekcí.
//   CLS při průjezdu efektem (layout-shift bez vstupu) ≤ 0,1.
// Reduced motion: bez .zoom-on, výška hera = 1 obrazovka, scale 1, opacity 1.
// Výstup: screens/<host>/probe-herozoom.json; exit 1, když něco neprojde.
import { chromium, devices } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const url = args.find((a) => /^https?:\/\//.test(a)) || 'http://localhost:4321/playground';
const MODES = opt('modes', 'desktop,mobile,reduced').split(',');
const POINTS = opt('points', '0,25,50,75,100').split(',').map(Number);
const OUT = join(import.meta.dirname, '..', 'screens', new URL(url).hostname);
mkdirSync(OUT, { recursive: true });

const probeUrl = url + (url.includes('?') ? '&' : '?') + 'probe';
const ctxFor = (mode) => {
  if (mode === 'mobile') {
    const d = { ...devices['iPhone 13'] };
    delete d.defaultBrowserType;
    return { ...d, viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, deviceScaleFactor: 2 };
  }
  return { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, ...(mode === 'reduced' ? { reducedMotion: 'reduce' } : {}) };
};
const wait = (page, ms) => page.evaluate((ms) => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, ms)))), ms);
const scrollTo = async (page, y, ms = 1400) => { await page.evaluate((y) => window.scrollTo(0, y), y); await wait(page, ms); };

const read = (page) => page.evaluate(() => {
  const sec = document.querySelector('[data-hero-zoom]');
  const h = sec.querySelector('[data-hero-zoom-name]');
  const cs = getComputedStyle(h);
  const m = new DOMMatrixReadOnly(cs.transform === 'none' ? undefined : cs.transform);
  const st = window.__motion?.ScrollTrigger.getAll().find((t) => t.trigger === sec);
  const wd = /["']wdth["']\s+([\d.]+)/.exec(cs.fontVariationSettings);
  const blur = /blur\(([\d.]+)px\)/.exec(cs.filter);
  const next = sec.nextElementSibling;
  const mid = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
  return {
    on: sec.classList.contains('zoom-on'), height: Math.round(sec.getBoundingClientRect().height), vh: innerHeight,
    st: st ? { start: Math.round(st.start), end: Math.round(st.end) } : null,
    scale: +Math.hypot(m.a, m.b).toFixed(3), wdth: wd ? +(+wd[1]).toFixed(1) : null, opacity: +(+cs.opacity).toFixed(3), blur: blur ? +(+blur[1]).toFixed(2) : 0,
    nextTop: next ? Math.round(next.getBoundingClientRect().top) : null,
    heroBottom: Math.round(sec.getBoundingClientRect().bottom),
    midInContent: !!(mid && !sec.contains(mid) && !['MAIN', 'BODY', 'HTML'].includes(mid.tagName)), midTag: mid ? mid.tagName + (mid.className ? '.' + String(mid.className).split(' ')[0] : '') : null,
  };
});

// očekávání podle timeline (scrub dojede → hodnoty pro progress p)
const p2in = (t) => t * t * t; // GSAP power2.in = kubická (power1 = quad)
const expect = (p, desktop, wdth) => {
  const s = Math.min(1, p / 0.75), o = p < 0.75 ? 0 : (p - 0.75) / 0.25;
  return {
    scale: 1 + ((desktop ? 3.2 : 1.8) - 1) * p2in(s),
    wdth: desktop && wdth ? wdth[0] + (wdth[1] - wdth[0]) * Math.min(1, p / 0.5) : null,
    opacity: 1 - o,
    blur: desktop ? 8 * o : 0,
  };
};

const browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11'] });
const result = { url, date: new Date().toISOString(), modes: {} };
const fails = [];
for (const mode of MODES) {
  const ctx = await browser.newContext(ctxFor(mode));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(probeUrl, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await wait(page, 600);
  const r0 = await read(page);
  const wdth = await page.evaluate(() => {
    const raw = getComputedStyle(document.documentElement).getPropertyValue('--font-wdth').replace(/["']/g, '').trim();
    const [a, b] = raw.split(/[\s,]+/).map(Number);
    return raw && b > a ? [a, b] : null;
  });
  const r = { wdthToken: wdth, points: [], errors };
  if (mode === 'reduced') {
    r.state = r0;
    if (r0.on || Math.abs(r0.height - r0.vh) > 2 || r0.scale !== 1 || r0.opacity !== 1) fails.push(`reduced: hero má být statický (${JSON.stringify(r0)})`);
  } else {
    const desktop = mode === 'desktop';
    if (!r0.on || !r0.st) { fails.push(`${mode}: chybí .zoom-on / ScrollTrigger`); }
    else {
      // CLS během průjezdu efektem
      await page.evaluate(() => {
        window.__cls = 0;
        new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift' });
      });
      for (const pct of POINTS) {
        await scrollTo(page, r0.st.start + ((r0.st.end - r0.st.start) * pct) / 100);
        const v = await read(page);
        const e = expect(pct / 100, desktop, wdth);
        const shot = `probe-herozoom-${mode}-${String(pct).padStart(3, '0')}.jpg`;
        await page.screenshot({ path: join(OUT, shot), type: 'jpeg', quality: 70 });
        const ok = Math.abs(v.scale - e.scale) <= 0.03 * e.scale && Math.abs(v.opacity - e.opacity) <= 0.03
          && (e.wdth === null ? true : Math.abs(v.wdth - e.wdth) <= 1) && Math.abs(v.blur - e.blur) <= 0.3;
        r.points.push({ pct, got: { scale: v.scale, wdth: v.wdth, opacity: v.opacity, blur: v.blur }, expect: { scale: +e.scale.toFixed(3), wdth: e.wdth && +e.wdth.toFixed(1), opacity: +e.opacity.toFixed(3), blur: +e.blur.toFixed(2) }, ok, shot });
        if (!ok) fails.push(`${mode} ${pct} %: ${JSON.stringify(v)} vs ${JSON.stringify(e)}`);
        if (pct === 0 && v.opacity !== 1) fails.push(`${mode}: na 0 % opacity ${v.opacity} (LCP musí být vidět)`);
        if (!desktop && v.blur) fails.push(`${mode}: blur na mobilu`);
      }
      // ½ obrazovky po konci efektu
      await scrollTo(page, r0.st.end + r0.vh / 2, 900);
      const after = await read(page);
      await page.screenshot({ path: join(OUT, `probe-herozoom-${mode}-after.jpg`), type: 'jpeg', quality: 70 });
      r.after = { heroBottom: after.heroBottom, midInContent: after.midInContent, midTag: after.midTag };
      if (after.heroBottom > 0 || !after.midInContent) fails.push(`${mode}: ½ obrazovky po konci efektu: hero ${after.heroBottom} px, střed okna ${after.midTag} (prázdná obrazovka?)`);
      r.clsDuringEffect = +(await page.evaluate(() => window.__cls)).toFixed(4);
      if (r.clsDuringEffect > 0.1) fails.push(`${mode}: CLS při efektu ${r.clsDuringEffect}`);
      r.st = r0.st; r.height = r0.height;
    }
  }
  if (errors.length) fails.push(`${mode}: chyby ${errors.join(' | ')}`);
  result.modes[mode] = r;
  await ctx.close();
}
await browser.close();
result.ok = !fails.length;
result.fails = fails;
writeFileSync(join(OUT, 'probe-herozoom.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify({ ok: result.ok, fails, ...Object.fromEntries(Object.entries(result.modes).map(([k, v]) => [k, { st: v.st, height: v.height, cls: v.clsDuringEffect, after: v.after, points: v.points?.map((p) => `${p.pct}%: scale ${p.got.scale}/${p.expect.scale} wdth ${p.got.wdth}/${p.expect.wdth} op ${p.got.opacity}/${p.expect.opacity} blur ${p.got.blur}/${p.expect.blur}`), state: v.state }])) }, null, 1));
process.exit(result.ok ? 0 : 1);
