// Ověření registru efektů (src/scripts/motion/registry.ts + index.ts).
//
//   node tools/probe-registry.mjs [--pages playground,playground-pin,playground-rest] [--base http://localhost:4321]
//
// Pro každou stránku (desktop 1440×900, ?probe):
//   - pořadí inicializace = pořadí v DOM: efekty bez needsFonts jdou podle pozice prvku v dokumentu (absolutní
//     top prvku před inicializací neklesá), efekty s needsFonts (SplitText) až po fonts.ready
//   - všechny inicializace OK (žádná izolovaná chyba), 0 chyb v konzoli
//   - fonts.ready: začátky ScrollTriggerů před fonty, po fontech (po jednom společném refresh) a po dalším
//     ScrollTrigger.refresh() → rozdíl po fontech vs. další refresh = 0 px
//   - WebKit (bez scheduler.yield → setTimeout 0): inicializace doběhne celá (stejný počet jako Chromium, OK)
//   - přepnutí breakpointu 1440 → 390 → 1440 px: počet ScrollTriggerů a pin-spacerů na 1440 před i po stejný
//     (žádné duplicitní triggery), na 390 mobilní větev
// Výstup: screens/localhost/probe-registry.json; exit 1, když něco neprojde.
import { chromium, webkit } from 'playwright';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const BASE = opt('base', 'http://localhost:4321');
const PAGES = opt('pages', 'playground,playground-pin,playground-rest').split(',').map((x) => x.replace(/^\//, '')); // '/' i 'playground' → cesta bez úvodního lomítka ('' = /)
const OUT = join(import.meta.dirname, '..', 'screens', 'localhost');

const state = (page) => page.evaluate(() => {
  const m = window.__motion;
  const sts = m.ScrollTrigger.getAll();
  return {
    triggers: sts.length,
    pinSpacers: document.querySelectorAll('.pin-spacer').length,
    pins: sts.filter((t) => t.pin).length,
    inits: m.inits.map((x) => ({ ...x })),
    starts: JSON.parse(JSON.stringify(m.starts)),
    vw: innerWidth,
  };
});

const browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11'] });
const result = { date: new Date().toISOString(), pages: {} };
const fails = [];
for (const name of PAGES) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text().slice(0, 160)); });
  await page.goto(`${BASE}/${name}?probe`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1500);
  const s0 = await state(page);
  const r = {};

  // pořadí inicializace: absolutní top prvků (v pořadí inicializace) mimo needsFonts neklesá
  const order = await page.evaluate(() => {
    const m = window.__motion;
    return m.inits.map((x) => x.name);
  });
  const tops = await page.evaluate(() => {
    // pozice prvků podle registru: projít stejné selektory jako index.ts a vzít absolutní top v pořadí DOM
    const all = [...document.querySelectorAll('[data-intro],[data-hero-zoom],[data-depth-scenes],[data-tunnel],[data-assemble],[data-scrub-words],[data-horizontal],[data-stages],[data-rule],[data-speed],[data-speed-inner],[data-frames],[data-reveal],[data-blur-in],[data-marquee],[data-stack]')];
    return all.map((el) => [...el.attributes].map((a) => a.name).find((n) => /^data-(intro|hero-zoom|depth-scenes|tunnel|assemble|scrub-words|horizontal|stages|rule|speed|speed-inner|frames|reveal|blur-in|marquee|stack)$/.test(n)));
  });
  r.initOrder = order;
  r.domOrder = tops.map((t) => t.replace(/^data-/, ''));
  // inicializace bez needsFonts musí jít v pořadí DOM; needsFonts (intro, scrub-words) až po nich
  const fontsEffects = ['intro', 'scrub-words'];
  const expected = [...r.domOrder.filter((n) => !fontsEffects.includes(n)), ...r.domOrder.filter((n) => fontsEffects.includes(n))];
  r.orderOk = JSON.stringify(order) === JSON.stringify(expected);
  if (!r.orderOk) fails.push(`${name}: pořadí inicializace ${order.join(',')} ≠ DOM ${expected.join(',')}`);
  r.failedInits = s0.inits.filter((x) => !x.ok).map((x) => x.name);
  if (r.failedInits.length) fails.push(`${name}: selhané inicializace ${r.failedInits}`);

  // fonts.ready a refresh
  const again = await page.evaluate(() => { window.__motion.ScrollTrigger.refresh(); return window.__motion.ScrollTrigger.getAll().map((t) => Math.round(t.start)); });
  const bf = s0.starts.beforeFonts ?? [], af = s0.starts.afterFonts ?? [];
  const maxDiff = (a, b) => (a.length !== b.length ? Infinity : Math.max(0, ...a.map((v, i) => Math.abs(v - b[i]))));
  // triggery efektů s needsFonts přibydou až po fontech (na konec) → před / po se porovnají jen ty, co byly před
  r.fonts = { triggersBeforeFonts: bf.length, triggersAfterFonts: af.length, beforeVsAfterFontsMaxPx: maxDiff(bf, af.slice(0, bf.length)), afterFontsVsRefreshMaxPx: maxDiff(af, again) };
  if (r.fonts.afterFontsVsRefreshMaxPx !== 0) fails.push(`${name}: po fonts.ready + refresh se začátky triggerů ještě mění o ${r.fonts.afterFontsVsRefreshMaxPx} px`);

  // přepnutí breakpointu
  const seq = [{ vw: 1440, ...pick(s0) }];
  for (const w of [390, 1440]) {
    await page.setViewportSize({ width: w, height: w === 390 ? 844 : 900 });
    await page.waitForTimeout(1500);
    seq.push({ vw: w, ...pick(await state(page)) });
  }
  r.breakpoint = seq;
  if (seq[0].triggers !== seq[2].triggers || seq[0].pinSpacers !== seq[2].pinSpacers) fails.push(`${name}: 1440 → 390 → 1440 px: triggerů ${seq[0].triggers} → ${seq[2].triggers}, pin-spacerů ${seq[0].pinSpacers} → ${seq[2].pinSpacers}`);
  r.errors = errors;
  if (errors.length) fails.push(`${name}: chyby ${errors.join(' | ')}`);
  result.pages[name] = r;
  await page.close();
}
function pick(s) { return { triggers: s.triggers, pinSpacers: s.pinSpacers, pins: s.pins, inits: s.inits.length }; }
await browser.close();

// WebKit (Playwright): bez scheduler.yield → inicializace přes setTimeout(0); musí doběhnout celá (stejný počet
// inicializací jako Chromium, všechny OK, refresh po fonts.ready proběhl), 0 chyb
const wk = await webkit.launch();
result.webkit = {};
for (const name of PAGES) {
  const page = await wk.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text().slice(0, 160)); });
  await page.goto(`${BASE}/${name}?probe`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(2000);
  const w = await page.evaluate(() => ({
    yield: typeof globalThis.scheduler?.yield === 'function',
    inits: window.__motion.inits.length,
    ok: window.__motion.inits.every((i) => i.ok),
    afterFonts: Array.isArray(window.__motion.starts.afterFonts),
    triggers: window.__motion.ScrollTrigger.getAll().length,
  }));
  const chromiumInits = result.pages[name]?.breakpoint?.[0]?.inits;
  result.webkit[name] = { ...w, chromiumInits, errors };
  console.log(`webkit /${name}: scheduler.yield ${w.yield} | inicializací ${w.inits} (Chromium ${chromiumInits}), všechny OK ${w.ok}, refresh po fontech ${w.afterFonts}, triggerů ${w.triggers}`);
  if (w.inits !== chromiumInits || !w.ok || !w.afterFonts) fails.push(`webkit ${name}: inicializace nedoběhla (inits ${w.inits} vs ${chromiumInits}, ok ${w.ok}, afterFonts ${w.afterFonts})`);
  if (errors.length) fails.push(`webkit ${name}: chyby ${errors.join(' | ')}`);
  await page.close();
}
await wk.close();
result.ok = !fails.length;
result.fails = fails;
writeFileSync(join(OUT, 'probe-registry.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify({ ok: result.ok, fails, ...Object.fromEntries(Object.entries(result.pages).map(([k, v]) => [k, { initOrder: v.initOrder.join(' → '), orderOk: v.orderOk, fonts: v.fonts, breakpoint: v.breakpoint.map((b) => `${b.vw}: ${b.triggers} trig / ${b.pinSpacers} spacer / ${b.inits} init`).join(' | ') }])) }, null, 1));
process.exit(result.ok ? 0 : 1);
