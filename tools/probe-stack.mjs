// Ověření data-stack (sticky stoh karet) na /playground.
//
//   node tools/probe-stack.mjs [url]
//
// Desktop 1440×900, mobil 390×844 a 360×740 (?probe):
//   - v každém kroku (scroll, při kterém karta k dosedne na svůj sticky top, + 1 s na scrub 0.5):
//       aktivní karta k celá v okně, scale 1 a bez překryvu, nic ji nekryje (další karty ani hlavička) > 5 % plochy,
//       předchozí karta scale 0.92 ± 0.005 a překryv (::after opacity) = dim ± 0.01
//   - obsah každé karty se vejde (scrollHeight ≤ clientHeight), jinak by efekt vypsal console.warn
//   - ½ obrazovky po konci sekce je ve středu okna obsah další sekce (žádná prázdná obrazovka)
//   - CLS při průjezdu sekcí 0, 0 pin-spacerů, horní hrana stohu ≥ --header-h + 8 px
// Reduced motion, klidný režim a bez JS: karty bez sticky (pod sebou).
// Výstup: screens/localhost/probe-stack.json, snímky probe-stack-*.jpg; exit 1, když něco neprojde.
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const URL_ = process.argv.slice(2).find((a) => a.startsWith('http')) ?? 'http://localhost:4321/playground';
const OUT = join(import.meta.dirname, '..', 'screens', 'localhost');
const VIEWS = [
  ['desktop', { viewport: { width: 1440, height: 900 } }, { scale: 0.92, dim: 0.4, offset: 16 }],
  ['mobil 390×844', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, { scale: 0.92, dim: 0.4, offset: 10 }],
  ['mobil 360×740', { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, { scale: 0.92, dim: 0.4, offset: 10 }],
];
const fails = [];
const fail = (m) => { fails.push(m); console.log('  FAIL', m); };
const result = { date: new Date().toISOString(), url: URL_, runs: {} };
const browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11'] });

for (const [name, vopts, want] of VIEWS) {
  console.log(`\n${name}`);
  const ctx = await browser.newContext(vopts);
  await ctx.addInitScript(() => {
    window.__cls = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
  });
  const page = await ctx.newPage();
  const errors = [], warns = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); if (m.type() === 'warning' && m.text().includes('stack')) warns.push(m.text()); });
  await page.goto(`${URL_}?probe`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1500);
  const info = await page.evaluate(() => {
    const sec = document.querySelector('[data-stack]');
    const cards = [...sec.querySelectorAll('[data-stack-card]')];
    const headerH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h'));
    return {
      on: sec.classList.contains('stack-on'),
      n: cards.length,
      // přirozená pozice karty v toku (bez sticky) = scroll, kdy dosedne: absTop − sticky top
      // (karty pod oknem při načtení ještě nedrží, rect.top + scrollY je jejich pozice v toku)
      cards: cards.map((c) => ({ abs: c.getBoundingClientRect().top + scrollY, top: parseFloat(getComputedStyle(c).top), fit: c.scrollHeight <= c.clientHeight + 1, sh: c.scrollHeight, ch: c.clientHeight })),
      secBottom: sec.getBoundingClientRect().bottom + scrollY,
      headerH,
      vh: innerHeight,
    };
  });
  const r = { n: info.n, steps: [] };
  if (!info.on) { fail(`${name}: chybí .stack-on`); await ctx.close(); continue; }
  const minTop = info.headerH + 8;
  if (info.cards[0].top < minTop - 0.5) fail(`${name}: horní hrana stohu ${info.cards[0].top} px < --header-h + 8 = ${minTop}`);
  info.cards.forEach((c, i) => { if (!c.fit) fail(`${name}: obsah karty ${i} se nevejde (${c.sh} > ${c.ch} px)`); });
  const cls0 = await page.evaluate(() => window.__cls);
  for (let k = 0; k < info.n; k++) {
    const y = Math.round(info.cards[k].abs - info.cards[k].top);
    await page.evaluate((y) => window.scrollTo(0, y), y);
    await page.waitForTimeout(1100);
    const st = await page.evaluate((k) => {
      const cards = [...document.querySelectorAll('[data-stack] [data-stack-card]')];
      const a = cards[k].getBoundingClientRect();
      const area = a.width * a.height;
      let covered = 0;
      const others = [...cards.slice(k + 1), document.querySelector('.site-header')];
      for (const o of others) {
        const b = o.getBoundingClientRect();
        covered += Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      }
      const ma = new DOMMatrixReadOnly(getComputedStyle(cards[k]).transform);
      const prev = k > 0 ? cards[k - 1] : null;
      const m = prev ? new DOMMatrixReadOnly(getComputedStyle(prev).transform) : null;
      return {
        top: Math.round(a.top), bottom: Math.round(a.bottom), vh: innerHeight,
        covered: covered / area,
        scale: +ma.a.toFixed(4),
        shade: +Number(getComputedStyle(cards[k], '::after').opacity).toFixed(3),
        prevScale: m ? +m.a.toFixed(4) : null,
        prevShade: prev ? +Number(getComputedStyle(prev, '::after').opacity).toFixed(3) : null,
        pinSpacers: document.querySelectorAll('.pin-spacer').length,
      };
    }, k);
    r.steps.push({ k, y, ...st, covered: +(st.covered * 100).toFixed(1) });
    if (name !== 'mobil 360×740') await page.screenshot({ path: join(OUT, `probe-stack-${name.split(' ')[0]}-${k}.jpg`), type: 'jpeg', quality: 60 });
    console.log(`  karta ${k}: ${st.top}–${st.bottom} px (okno ${st.vh}) | kryto ${(st.covered * 100).toFixed(1)} % | scale ${st.scale} překryv ${st.shade} | předchozí scale ${st.prevScale ?? '–'} překryv ${st.prevShade ?? '–'}`);
    if (Math.abs(st.scale - 1) > 0.005 || st.shade > 0.01) fail(`${name} karta ${k}: aktivní karta není plně čitelná (scale ${st.scale}, překryv ${st.shade})`);
    if (st.top < 0 || st.bottom > st.vh) fail(`${name} karta ${k}: není celá v okně (${st.top}–${st.bottom}, okno ${st.vh})`);
    if (st.covered > 0.05) fail(`${name} karta ${k}: kryto ${(st.covered * 100).toFixed(1)} % (> 5 %)`);
    if (k > 0 && Math.abs(st.prevScale - want.scale) > 0.005) fail(`${name} karta ${k}: předchozí scale ${st.prevScale} (čeká se ${want.scale} ± 0.005)`);
    if (k > 0 && Math.abs(st.prevShade - want.dim) > 0.01) fail(`${name} karta ${k}: překryv předchozí ${st.prevShade} (čeká se ${want.dim})`);
    if (st.pinSpacers) fail(`${name}: ${st.pinSpacers} pin-spacerů`);
  }
  // offset mezi kartami
  const offs = info.cards.slice(1).map((c, i) => +(c.top - info.cards[i].top).toFixed(1));
  r.offsets = offs;
  if (offs.some((o) => Math.abs(o - want.offset) > 0.5)) fail(`${name}: posun karet ${offs.join(', ')} px (čeká se ${want.offset})`);
  // ½ obrazovky po konci sekce
  await page.evaluate((y) => window.scrollTo(0, y), Math.round(info.secBottom - info.vh / 2));
  await page.waitForTimeout(900);
  r.after = await page.evaluate(() => {
    const sec = document.querySelector('[data-stack]');
    const hit = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
    const s = hit?.closest('main > *');
    return { inStack: !!hit && sec.contains(hit), section: s ? (s.id || s.className.split(' ')[0]) : null, tag: hit?.tagName };
  });
  r.cls = +((await page.evaluate(() => window.__cls)) - cls0).toFixed(4);
  console.log(`  posun karet ${offs.join(', ')} px | ½ obr. po konci: ${r.after.section} (${r.after.tag}) | CLS ${r.cls} | warn ${warns.length}`);
  if (r.after.inStack || !r.after.section) fail(`${name}: ½ obrazovky po konci sekce není obsah další sekce`);
  if (r.cls > 0) fail(`${name}: CLS ${r.cls}`);
  if (warns.length) fail(`${name}: console.warn stohu: ${warns.join(' | ')}`);
  if (errors.length) fail(`${name}: chyby v konzoli: ${errors.join(' | ')}`);
  result.runs[name] = r;
  await ctx.close();
}

// reduced, klidný režim, bez JS: karty bez sticky
for (const [label, ctxOpts, init] of [
  ['reduced', { reducedMotion: 'reduce' }, null],
  ['klidný režim', {}, () => { try { localStorage.setItem('motion', 'calm'); } catch {} }],
  ['bez JS', { javaScriptEnabled: false }, null],
]) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...ctxOpts });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  await page.goto(URL_, { waitUntil: 'load' });
  await page.waitForTimeout(ctxOpts.javaScriptEnabled === false ? 300 : 1200);
  const st = await page.evaluate(() => {
    const sec = document.querySelector('[data-stack]');
    return { on: sec.classList.contains('stack-on'), pos: [...sec.querySelectorAll('[data-stack-card]')].map((c) => getComputedStyle(c).position) };
  });
  result.runs[label] = st;
  console.log(`\n${label}: .stack-on ${st.on}, position ${[...new Set(st.pos)].join(', ')}`);
  if (st.on || st.pos.some((p) => p === 'sticky')) fail(`${label}: karty mají být pod sebou bez sticky`);
  await ctx.close();
}

await browser.close();
result.fails = fails;
writeFileSync(join(OUT, 'probe-stack.json'), JSON.stringify(result, null, 2));
console.log(fails.length ? `\nFAIL (${fails.length})` : '\nOK');
process.exit(fails.length ? 1 : 0);
