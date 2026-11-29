// Ověření paralaxy (data-speed, data-speed-inner) čísly a snímky. Podklad pro souhrn brány (úkol d2).
//
//   node tools/probe-parallax.mjs [url] [--modes desktop,mobile,reduced] [--points 20,40,60]
//   výchozí url http://localhost:4321/playground (stránka musí běžet: npm run preview)
//
// Desktop:
//   - data-speed: posun y na bodech scrollu stránky (--points, % délky, jen informativně); posun proti rodiči
//     v 25 / 50 / 75 % průjezdu prvku (o d/4 mezi body);
//     ve středu průjezdu (střed prvku v layoutu = střed okna) musí být y ≈ 0, na začátku/konci průjezdu ∓d/2,
//     d = (1 − k) × výška okna
//   - data-speed-inner: na 0 % a 100 % průjezdu rámečku (skutečný scroll) rezerva obrázku na horní/dolní hraně
//     rámečku ≥ 0 px (jinak je vidět mezera); snímky rámečku s průběhem animace 0 a 1 → screens/<host>/probe-inner-*.jpg
// Mobil a reduced motion: všechny prvky stojí (y 0, obrázek bez transformace).
// Výstup: screens/<host>/probe-parallax.json; exit 1, když něco neprojde.
import { chromium, devices } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const url = args.find((a) => /^https?:\/\//.test(a)) || 'http://localhost:4321/playground';
const MODES = opt('modes', 'desktop,mobile,reduced').split(',');
const POINTS = opt('points', '20,40,60').split(',').map(Number);
const host = new URL(url).hostname;
const OUT = join(import.meta.dirname, '..', 'screens', host);
mkdirSync(OUT, { recursive: true });
const TOL = 1; // px

const probeUrl = url + (url.includes('?') ? '&' : '?') + 'probe';
const ctxFor = (mode) => {
  if (mode === 'mobile') {
    const d = { ...devices['iPhone 13'] };
    delete d.defaultBrowserType;
    return { ...d, viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, deviceScaleFactor: 2 };
  }
  return { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, ...(mode === 'reduced' ? { reducedMotion: 'reduce' } : {}) };
};

const settle = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 250)))));
const scrollTo = async (page, y) => { await page.evaluate((y) => window.scrollTo(0, y), y); await settle(page); };

/** stav všech paralax prvků na aktuálním scrollu */
const state = (page) => page.evaluate(() => {
  const ty = (el) => new DOMMatrixReadOnly(getComputedStyle(el).transform === 'none' ? undefined : getComputedStyle(el).transform);
  const speed = [...document.querySelectorAll('[data-speed]')].map((el) => {
    const m = ty(el), r = el.getBoundingClientRect(), p = el.parentElement.getBoundingClientRect();
    return { k: el.dataset.speed, y: +m.m42.toFixed(2), vsParent: +(r.top - p.top).toFixed(2), layoutTop: r.top - m.m42 + scrollY, h: r.height };
  });
  const inner = [...document.querySelectorAll('[data-speed-inner]')].map((f) => {
    const img = f.querySelector('img'), m = ty(img), fr = f.getBoundingClientRect(), ir = img.getBoundingClientRect();
    return { scale: +m.a.toFixed(4), ty: +m.m42.toFixed(2), marginTop: +(fr.top - ir.top).toFixed(2), marginBottom: +(ir.bottom - fr.bottom).toFixed(2), frameTop: fr.top + scrollY, frameH: fr.height };
  });
  return { scrollY, vh: innerHeight, max: document.documentElement.scrollHeight - innerHeight, speed, inner };
});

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
  await settle(page);
  const s0 = await state(page);
  const r = { points: [], mid: [], ends: [], inner: [], errors };

  // body scrollu stránky
  for (const pct of POINTS) {
    await scrollTo(page, (s0.max * pct) / 100);
    const s = await state(page);
    r.points.push({ pct, speed: s.speed.map(({ k, y, vsParent }) => ({ k, y, vsParent })), inner: s.inner.map(({ ty, scale }) => ({ ty, scale })) });
  }

  if (mode === 'desktop') {
    for (const [i, el] of s0.speed.entries()) {
      const k = Math.min(1.3, Math.max(0.7, parseFloat(el.k) || 0.85));
      const d = (1 - k) * s0.vh;
      // střed průjezdu: střed prvku v layoutu na středu okna
      await scrollTo(page, el.layoutTop + el.h / 2 - s0.vh / 2);
      const mid = (await state(page)).speed[i].y;
      // začátek / konec průjezdu (top prvku na spodní hraně okna, bottom na horní)
      await scrollTo(page, el.layoutTop - s0.vh);
      const start = (await state(page)).speed[i].y;
      await scrollTo(page, el.layoutTop + el.h);
      const end = (await state(page)).speed[i].y;
      const ok = Math.abs(mid) <= TOL && Math.abs(start + d / 2) <= TOL && Math.abs(end - d / 2) <= TOL;
      r.mid.push({ k, d: +d.toFixed(1), start, mid, end, ok });
      if (!ok) fails.push(`${mode} data-speed k ${k}: start ${start} / mid ${mid} / end ${end}, čekám ${-d / 2} / 0 / ${d / 2}`);
    }
    for (const [i, f] of s0.inner.entries()) {
      // 0 % průjezdu: horní hrana rámečku na spodní hraně okna; 100 %: spodní hrana na horní
      await scrollTo(page, f.frameTop - s0.vh);
      const a = (await state(page)).inner[i];
      await scrollTo(page, f.frameTop + f.frameH);
      const b = (await state(page)).inner[i];
      // snímky: rámeček uprostřed okna, průběh animace nastavený přímo (0 a 1)
      await scrollTo(page, f.frameTop + f.frameH / 2 - s0.vh / 2);
      const shots = {};
      for (const p of [0, 1]) {
        await page.evaluate(([i, p]) => {
          const frame = document.querySelectorAll('[data-speed-inner]')[i];
          const st = window.__motion.ScrollTrigger.getAll().find((t) => t.trigger === frame);
          st.animation.progress(p);
        }, [i, p]);
        await settle(page);
        const s = (await state(page)).inner[i];
        const box = await page.locator('[data-speed-inner]').nth(i).boundingBox();
        const file = `probe-inner-${i + 1}-${p * 100}.jpg`;
        await page.screenshot({ path: join(OUT, file), type: 'jpeg', quality: 80, clip: { x: box.x - 12, y: box.y - 12, width: box.width + 24, height: box.height + 24 } });
        shots[p * 100] = { file, marginTop: s.marginTop, marginBottom: s.marginBottom };
      }
      const min = Math.min(a.marginTop, a.marginBottom, b.marginTop, b.marginBottom, shots[0].marginTop, shots[0].marginBottom, shots[100].marginTop, shots[100].marginBottom);
      const ok = min >= 0 && a.scale > 1;
      r.inner.push({ frameH: +f.frameH.toFixed(1), scale: a.scale, at0: { marginTop: a.marginTop, marginBottom: a.marginBottom }, at100: { marginTop: b.marginTop, marginBottom: b.marginBottom }, shots, minMarginPx: min, minMarginPct: +((min / f.frameH) * 100).toFixed(2), ok });
      if (!ok) fails.push(`${mode} data-speed-inner #${i + 1}: mezera na hraně (rezerva ${min} px)`);
    }
    // posun proti okolí: v bodech 25 / 50 / 75 % průjezdu každého prvku (nezávisí na délce stránky) se poloha
    // proti rodiči mění monotónně a o d / 4 mezi body
    r.movement = [];
    for (const [i, el] of s0.speed.entries()) {
      const d = r.mid[i].d;
      const vs = [];
      for (const f of [0.25, 0.5, 0.75]) {
        await scrollTo(page, el.layoutTop - s0.vh + (s0.vh + el.h) * f);
        vs.push((await state(page)).speed[i].vsParent);
      }
      const steps = [vs[1] - vs[0], vs[2] - vs[1]];
      const ok = steps.every((x) => Math.abs(x - d / 4) <= 2 * TOL);
      r.movement.push({ k: r.mid[i].k, vsParent: vs, steps: steps.map((x) => +x.toFixed(2)), expectStep: +(d / 4).toFixed(2), ok });
      if (!ok) fails.push(`${mode}: data-speed k ${r.mid[i].k} se při průjezdu 25/50/75 % neposouvá proti rodiči o d/4 (${steps})`);
    }
  } else {
    const all = r.points.flatMap((p) => [...p.speed.map((s) => Math.abs(s.y)), ...p.inner.map((s) => Math.abs(s.ty) + Math.abs(s.scale - 1))]);
    if (all.some((v) => v > 0.01)) fails.push(`${mode}: paralaxa má stát, ale něco se hýbe (${JSON.stringify(r.points)})`);
  }
  if (errors.length) fails.push(`${mode}: chyby na stránce ${errors.join(' | ')}`);
  result.modes[mode] = r;
  await ctx.close();
}
await browser.close();
result.ok = !fails.length;
result.fails = fails;
writeFileSync(join(OUT, 'probe-parallax.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify({ ok: result.ok, fails, desktop: result.modes.desktop && { mid: result.modes.desktop.mid, inner: result.modes.desktop.inner.map(({ minMarginPx, minMarginPct, ok }) => ({ minMarginPx, minMarginPct, ok })) } }, null, 1));
process.exit(result.ok ? 0 : 1);
