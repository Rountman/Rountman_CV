// Ověření sticky scén tunnel a assemble na fixture /playground-rest.
//
//   node tools/probe-rest.mjs [url] [--modes desktop,mobile] [--only tunnel,assemble]
//
// tunnel (sticky s dojezdem):
//   - .tunnel-on, výška rodiče = (length + 100) svh, ScrollTrigger 'top top' → 'bottom top', 0 pin-spacerů
//   - kamera na 0 / 50 / 100 % efektu = p × ((n − 1) × krok + gone + 200) (z viditelné položky: rel + i × krok)
//   - mobil: žádná viditelná položka blíž než gone-mobile (scale ≤ 900 / (900 − z) ≤ 1,8)
//   - ½ obrazovky po konci efektu: tunel pryč, ve středu okna obsah další sekce
// assemble (sticky bez dojezdu):
//   - .assemble-on, výška rodiče = (length + 100) svh, ScrollTrigger 'top top' → 'bottom bottom', 0 pin-spacerů
//   - ve středu držení i v okamžiku konce sticky: všechny položky celé v okně, opacity 1, bez transformace, blur 0
//   - mobil: bez .assemble-on, položky po revealu opacity 1
// Výstup: screens/localhost/probe-rest.json + snímky; exit 1, když něco neprojde.
import { chromium, devices } from 'playwright';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const url = args.find((a) => /^https?:\/\//.test(a)) || 'http://localhost:4321/playground-rest';
const MODES = opt('modes', 'desktop,mobile').split(',');
const ONLY = opt('only', 'tunnel,assemble').split(',');
const OUT = join(import.meta.dirname, '..', 'screens', new URL(url).hostname);
const ctxFor = (mode) => {
  if (mode === 'mobile') {
    const d = { ...devices['iPhone 13'] };
    delete d.defaultBrowserType;
    return { ...d, viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, deviceScaleFactor: 2 };
  }
  return { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
};
const scrollTo = async (page, y, ms = 1400) => { await page.evaluate((y) => window.scrollTo(0, y), y); await page.waitForTimeout(ms); };
const param = (page, sel, name, d) => page.evaluate(([sel, name, d]) => {
  const v = Number(document.querySelector(sel)?.getAttribute(name));
  return Number.isFinite(v) && document.querySelector(sel)?.getAttribute(name) ? v : d;
}, [sel, name, d]);

const browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11'] });
const result = { url, date: new Date().toISOString(), modes: {} };
const fails = [];
for (const mode of MODES) {
  const desktop = mode === 'desktop';
  const ctx = await browser.newContext(ctxFor(mode));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
  await page.goto(url + (url.includes('?') ? '&' : '?') + 'probe', { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1500);
  const vh = desktop ? 900 : 844;
  const r = {};

  if (ONLY.includes('tunnel')) {
    const g = await page.evaluate(() => {
      const s = document.querySelector('[data-tunnel]');
      const st = window.__motion.ScrollTrigger.getAll().find((t) => t.trigger === s);
      return { on: s.classList.contains('tunnel-on'), height: Math.round(s.getBoundingClientRect().height), top: Math.round(s.getBoundingClientRect().top + scrollY), st: st && { start: Math.round(st.start), end: Math.round(st.end) }, pinSpacer: !!s.closest('.pin-spacer'), n: s.querySelectorAll('[data-tunnel-z]').length };
    });
    const length = await param(page, '[data-tunnel]', 'data-tunnel-length', 220);
    const step = desktop ? await param(page, '[data-tunnel]', 'data-tunnel-step', 350) : await param(page, '[data-tunnel]', 'data-tunnel-step-mobile', 300);
    const gone = desktop ? await param(page, '[data-tunnel]', 'data-tunnel-gone', 700) : await param(page, '[data-tunnel]', 'data-tunnel-gone-mobile', 400);
    const expectH = ((length + 100) * vh) / 100;
    const t = { ...g, expectHeight: Math.round(expectH), points: [] };
    if (!g.on || !g.st) fails.push(`${mode} tunnel: chybí .tunnel-on / ScrollTrigger`);
    if (Math.abs(g.height - expectH) > 2) fails.push(`${mode} tunnel: výška ${g.height}, čekám ${expectH}`);
    if (g.st && (Math.abs(g.st.start - g.top) > 2 || Math.abs(g.st.end - (g.top + g.height)) > 2)) fails.push(`${mode} tunnel: ScrollTrigger ${JSON.stringify(g.st)} ≠ top top → bottom top`);
    if (g.pinSpacer) fails.push(`${mode} tunnel: sekce v pin-spaceru`);
    const camTotal = (g.n - 1) * step + gone + 200;
    for (const pct of [0, 50, 100]) {
      await scrollTo(page, g.st.start + ((g.st.end - g.st.start) * pct) / 100);
      const v = await page.evaluate(() => [...document.querySelectorAll('[data-tunnel] [data-tunnel-z]')].map((el, i) => {
        const cs = getComputedStyle(el);
        const m = new DOMMatrixReadOnly(cs.transform === 'none' ? undefined : cs.transform);
        return { i, visible: cs.visibility === 'visible', z: +m.m43.toFixed(1), opacity: +(+cs.opacity).toFixed(3) };
      }));
      const vis = v.filter((x) => x.visible);
      const cam = vis.length ? +(vis[0].z + vis[0].i * step).toFixed(1) : null;
      const expect = +((camTotal * pct) / 100).toFixed(1);
      const maxZ = vis.length ? Math.max(...vis.map((x) => x.z)) : null;
      t.points.push({ pct, cam, expect, visible: vis.length, maxZ, maxScale: maxZ === null ? null : +(900 / (900 - maxZ)).toFixed(2) });
      await page.screenshot({ path: join(OUT, `probe-rest-tunnel-${mode}-${pct}.jpg`), type: 'jpeg', quality: 70 });
      if (pct < 100 && (cam === null || Math.abs(cam - expect) > 2)) fails.push(`${mode} tunnel ${pct} %: kamera ${cam}, čekám ${expect}`);
      if (maxZ !== null && maxZ > gone + 0.5) fails.push(`${mode} tunnel ${pct} %: položka na z ${maxZ} > ${gone}`);
    }
    await scrollTo(page, g.st.end + vh / 2, 900);
    t.after = await page.evaluate(() => {
      const s = document.querySelector('[data-tunnel]');
      const mid = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
      return { bottom: Math.round(s.getBoundingClientRect().bottom), midInContent: !!(mid && !s.contains(mid) && !['MAIN', 'BODY', 'HTML'].includes(mid.tagName)), midTag: mid?.tagName, pageEnd: scrollY >= document.documentElement.scrollHeight - innerHeight - 1 };
    });
    // u konce stránky prohlížeč scroll omezí: pak stačí, že střed okna patří obsahu za tunelem
    if ((t.after.bottom > 0 && !t.after.pageEnd) || !t.after.midInContent) fails.push(`${mode} tunnel: ½ obrazovky po konci ${JSON.stringify(t.after)}`);
    if (!desktop) t.mobileMaxScale = Math.max(...t.points.map((x) => x.maxScale ?? 0));
    if (!desktop && t.mobileMaxScale > 1.8 + 1e-6) fails.push(`mobil tunnel: scale ${t.mobileMaxScale} > 1,8`);
    r.tunnel = t;
  }

  if (ONLY.includes('assemble')) {
    const g = await page.evaluate(() => {
      const s = document.querySelector('[data-assemble]');
      const st = window.__motion.ScrollTrigger.getAll().find((t) => t.trigger === s && !t.vars.once);
      return { on: s.classList.contains('assemble-on'), height: Math.round(s.getBoundingClientRect().height), top: Math.round(s.getBoundingClientRect().top + scrollY), st: st && { start: Math.round(st.start), end: Math.round(st.end) }, pinSpacer: !!s.closest('.pin-spacer') };
    });
    const items = () => page.evaluate(() => [...document.querySelectorAll('[data-assemble] [data-assemble-item]')].map((el) => {
      const cs = getComputedStyle(el), r = el.getBoundingClientRect();
      const m = new DOMMatrixReadOnly(cs.transform === 'none' ? undefined : cs.transform);
      const blur = /blur\(([\d.]+)px\)/.exec(cs.filter);
      return { opacity: +(+cs.opacity).toFixed(3), identity: m.isIdentity || [m.m41, m.m42, m.m43].every((x) => Math.abs(x) < 0.5) && Math.abs(m.a - 1) < 0.001, blur: blur ? +blur[1] : 0, inView: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth };
    }));
    const a = { ...g };
    if (desktop) {
      const length = await param(page, '[data-assemble]', 'data-assemble-length', 120);
      const hold = await param(page, '[data-assemble]', 'data-assemble-hold', 0.25);
      const expectH = ((length + 100) * vh) / 100;
      a.expectHeight = Math.round(expectH);
      if (!g.on || !g.st) fails.push('desktop assemble: chybí .assemble-on / ScrollTrigger');
      if (Math.abs(g.height - expectH) > 2) fails.push(`desktop assemble: výška ${g.height}, čekám ${expectH}`);
      if (g.st && (Math.abs(g.st.start - g.top) > 2 || Math.abs(g.st.end - (g.top + g.height - vh)) > 2)) fails.push(`desktop assemble: ScrollTrigger ${JSON.stringify(g.st)} ≠ top top → bottom bottom`);
      if (g.pinSpacer) fails.push('desktop assemble: sekce v pin-spaceru');
      for (const [lbl, p] of [['střed držení', 1 - hold / 2], ['konec sticky', 1]]) {
        await scrollTo(page, g.st.start + (g.st.end - g.st.start) * p, 1600);
        const v = await items();
        const ok = v.every((x) => x.opacity >= 0.999 && x.identity && x.blur === 0 && x.inView);
        a[lbl] = { ok, bad: v.filter((x) => !(x.opacity >= 0.999 && x.identity && x.blur === 0 && x.inView)).length, n: v.length };
        await page.screenshot({ path: join(OUT, `probe-rest-assemble-${lbl === 'konec sticky' ? 'end' : 'hold'}.jpg`), type: 'jpeg', quality: 70 });
        if (!ok) fails.push(`desktop assemble ${lbl}: ${a[lbl].bad} z ${v.length} položek není celých v okně / ostrých`);
      }
    } else {
      if (g.on) fails.push('mobil assemble: .assemble-on nemá být');
      await page.evaluate(() => document.querySelector('[data-assemble]').scrollIntoView({ block: 'center' }));
      await page.waitForTimeout(1800);
      const v = await items();
      a.mobileOpacity = v.map((x) => x.opacity);
      if (v.some((x) => x.opacity < 0.999)) fails.push('mobil assemble: položky po revealu nejsou vidět');
    }
    r.assemble = a;
  }
  r.errors = errors;
  if (errors.length) fails.push(`${mode}: chyby ${errors.join(' | ')}`);
  result.modes[mode] = r;
  await ctx.close();
}
await browser.close();
result.ok = !fails.length;
result.fails = fails;
writeFileSync(join(OUT, 'probe-rest.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify({ ok: result.ok, fails, ...result.modes }, null, 1));
process.exit(result.ok ? 0 : 1);
