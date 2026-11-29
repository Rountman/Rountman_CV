// Písmo na pomalé síti: soubory písma (*.woff2) zdržené o --delay ms, ostatní bez zdržení.
//
//   node tools/probe-fonts.mjs [--pages playground,playground-rest] [--modes desktop,mobile] [--delay 3000]
//                              [--label bez-fallbacku] [--base http://localhost:4321]
//
// Pro každou stránku a režim dva běhy: bez zdržení (reference) a se zdržením písma.
//   - začátky všech ScrollTriggerů před fonts.ready (init s fallbackem) a po fonts.ready + společném refresh;
//     po refreshi musí odpovídat běhu bez zdržení (rozdíl 0 px)
//   - clsLoad = součet layout shiftů bez vstupu od načtení do 1,2 s po fonts.ready (výměna písma) + zdroje
// Výstup: screens/localhost/probe-fonts[-<label>].json; exit 1, když se začátky po refreshi liší.
import { chromium, devices } from 'playwright';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const BASE = opt('base', 'http://localhost:4321');
const PAGES = opt('pages', 'playground,playground-rest').split(',').map((x) => x.replace(/^\//, '')); // '/' i 'playground' → cesta bez úvodního lomítka ('' = /)
const MODES = opt('modes', 'desktop,mobile').split(',');
const DELAY = Number(opt('delay', 3000));
const LABEL = opt('label', '');
const ctxFor = (mode) => {
  if (mode === 'mobile') {
    const d = { ...devices['iPhone 13'] };
    delete d.defaultBrowserType;
    return { ...d, viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, deviceScaleFactor: 2 };
  }
  return { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
};

async function run(browser, name, mode, delay) {
  const ctx = await browser.newContext(ctxFor(mode));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
  let fontReqs = 0;
  if (delay) {
    await page.route(/\.woff2(\?.*)?$/, async (route) => { fontReqs++; await new Promise((r) => setTimeout(r, delay)); await route.continue(); });
  }
  const t0 = Date.now();
  await page.goto(`${BASE}/${name}?probe`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  const fontsMs = Date.now() - t0;
  await page.waitForTimeout(1200);
  const r = await page.evaluate(() => new Promise((res) => {
    const shifts = [];
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) if (!e.hadRecentInput) shifts.push({ v: e.value, t: Math.round(e.startTime), src: (e.sources || []).slice(0, 2).map((s) => (s.node?.nodeName || '?') + (s.node?.className && typeof s.node.className === 'string' ? '.' + s.node.className.split(' ')[0] : '')) });
    }).observe({ type: 'layout-shift', buffered: true });
    setTimeout(() => res({
      clsLoad: +shifts.reduce((a, s) => a + s.v, 0).toFixed(4),
      shifts: shifts.sort((a, b) => b.v - a.v).slice(0, 5).map((s) => ({ ...s, v: +s.v.toFixed(4) })),
      starts: JSON.parse(JSON.stringify(window.__motion?.starts ?? {})),
      fontsLoaded: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family).filter((v, i, a) => a.indexOf(v) === i),
    }), 200);
  }));
  await ctx.close();
  return { ...r, fontsMs, fontReqs, errors };
}

const maxDiff = (a = [], b = []) => (a.length !== b.length ? Infinity : Math.max(0, ...a.map((v, i) => Math.abs(v - b[i]))));
const browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11'] });
const result = { date: new Date().toISOString(), delayMs: DELAY, label: LABEL, runs: {} };
const fails = [];
for (const name of PAGES) {
  for (const mode of MODES) {
    const ref = await run(browser, name, mode, 0);
    const slow = await run(browser, name, mode, DELAY);
    const key = `${name} ${mode}`;
    const bf = slow.starts.beforeFonts ?? [], af = slow.starts.afterFonts ?? [];
    const row = {
      clsLoadReference: ref.clsLoad,
      clsLoadSlowFont: slow.clsLoad,
      slowShifts: slow.shifts,
      fontsReadyMs: { reference: ref.fontsMs, slow: slow.fontsMs },
      fontRequestsDelayed: slow.fontReqs,
      triggers: af.length,
      startsBeforeVsAfterFontsMaxPx: maxDiff(bf, af.slice(0, bf.length)),
      afterFontsSlowVsReferenceMaxPx: maxDiff(af, ref.starts.afterFonts),
      errors: [...ref.errors, ...slow.errors],
    };
    if (row.afterFontsSlowVsReferenceMaxPx !== 0) fails.push(`${key}: začátky triggerů po fonts.ready + refresh se liší od běhu bez zdržení o ${row.afterFontsSlowVsReferenceMaxPx} px`);
    if (row.fontRequestsDelayed === 0) fails.push(`${key}: žádný požadavek na písmo nebyl zdržen`);
    if (row.errors.length) fails.push(`${key}: chyby ${row.errors.join(' | ')}`);
    result.runs[key] = row;
  }
}
await browser.close();
result.ok = !fails.length;
result.fails = fails;
writeFileSync(join(import.meta.dirname, '..', 'screens', 'localhost', `probe-fonts${LABEL ? '-' + LABEL : ''}.json`), JSON.stringify(result, null, 2));
console.log(JSON.stringify({ ok: result.ok, fails, ...Object.fromEntries(Object.entries(result.runs).map(([k, v]) => [k, { clsLoad: `${v.clsLoadReference} → ${v.clsLoadSlowFont}`, fontsReadyMs: v.fontsReadyMs, triggers: v.triggers, beforeVsAfter: v.startsBeforeVsAfterFontsMaxPx, afterSlowVsRef: v.afterFontsSlowVsReferenceMaxPx, top: v.slowShifts.slice(0, 2) }])) }, null, 1));
process.exit(result.ok ? 0 : 1);
