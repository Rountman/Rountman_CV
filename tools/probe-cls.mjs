// CLS při plynulém scrollu po sekcích (ne jeden součet za stránku).
//
//   node tools/probe-cls.mjs [--pages playground,playground-pin,playground-rest] [--modes desktop,mobile]
//                            [--step 40] [--base http://localhost:4321]
//
// Scroll od 0 do konce po `step` px s pauzou 16 ms (plynulý uživatel, ne skoky). Každý layout shift bez
// nedávného vstupu se přiřadí sekci podle zdroje (closest section / header / footer → #id, jinak třída).
// Práh ≤ 0,01 platí pro sekce se sticky scénou tunelu a assemble ([data-tunnel], [data-assemble]);
// ostatní sekce se jen vypíšou (hero-zoom má známou daň za animaci wdth). Zapisuje i počet pin-spacerů.
// Výstup: screens/localhost/probe-cls.json; exit 1, když něco neprojde.
import { chromium, devices } from 'playwright';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const BASE = opt('base', 'http://localhost:4321');
const PAGES = opt('pages', 'playground,playground-pin,playground-rest').split(',').map((x) => x.replace(/^\//, '')); // '/' i 'playground' → cesta bez úvodního lomítka ('' = /)
const MODES = opt('modes', 'desktop,mobile').split(',');
const STEP = Number(opt('step', 40));
const LIMIT = 0.01;
const ctxFor = (mode) => {
  if (mode === 'mobile') {
    const d = { ...devices['iPhone 13'] };
    delete d.defaultBrowserType;
    return { ...d, viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, deviceScaleFactor: 2 };
  }
  return { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
};

const browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11'] });
const result = { date: new Date().toISOString(), step: STEP, limit: LIMIT, pages: {} };
const fails = [];
for (const name of PAGES) {
  for (const mode of MODES) {
    const ctx = await browser.newContext(ctxFor(mode));
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
    await page.goto(`${BASE}/${name}`, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1500);
    await page.evaluate(() => {
      const key = (n) => {
        const el = n?.nodeType === 1 ? n : n?.parentElement;
        const sec = el?.closest('section, header, footer');
        if (!sec) return el ? el.tagName.toLowerCase() : '?';
        const eff = ['data-tunnel', 'data-assemble', 'data-hero-zoom', 'data-depth-scenes', 'data-horizontal', 'data-frames', 'data-stages'].find((a) => sec.hasAttribute(a));
        return (sec.id ? '#' + sec.id : sec.tagName.toLowerCase() + '.' + (sec.classList[0] ?? '')) + (eff ? ` [${eff}]` : '');
      };
      window.__cls = {};
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) {
          if (e.hadRecentInput) continue;
          const k = e.sources?.length ? key(e.sources[0].node) : '?';
          window.__cls[k] = (window.__cls[k] || 0) + e.value;
        }
      }).observe({ type: 'layout-shift' });
    });
    const max = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    for (let y = 0; y <= max + STEP; y += STEP) {
      await page.evaluate((y) => window.scrollTo(0, y), y);
      await page.waitForTimeout(16);
    }
    await page.waitForTimeout(800);
    const bySection = await page.evaluate(() => Object.fromEntries(Object.entries(window.__cls).map(([k, v]) => [k, +v.toFixed(4)])));
    const sections = await page.evaluate(() => [...document.querySelectorAll('[data-tunnel], [data-assemble]')].map((s) => ({
      key: (s.id ? '#' + s.id : s.tagName.toLowerCase() + '.' + (s.classList[0] ?? '')) + (s.hasAttribute('data-tunnel') ? ' [data-tunnel]' : ' [data-assemble]'),
      pinSpacer: !!s.closest('.pin-spacer'),
    })));
    const pinSpacers = await page.evaluate(() => document.querySelectorAll('.pin-spacer').length);
    const total = +Object.values(bySection).reduce((a, v) => a + v, 0).toFixed(4);
    const r = { total, bySection, pinSpacers, checked: [], errors };
    for (const s of sections) {
      const v = bySection[s.key] ?? 0;
      r.checked.push({ section: s.key, cls: v, pinSpacer: s.pinSpacer, ok: v <= LIMIT && !s.pinSpacer });
      if (v > LIMIT) fails.push(`${name} ${mode} ${s.key}: CLS ${v} > ${LIMIT}`);
      if (s.pinSpacer) fails.push(`${name} ${mode} ${s.key}: sekce je v pin-spaceru`);
    }
    if (errors.length) fails.push(`${name} ${mode}: chyby ${errors.join(' | ')}`);
    result.pages[`${name} ${mode}`] = r;
    await ctx.close();
  }
}
await browser.close();
result.ok = !fails.length;
result.fails = fails;
writeFileSync(join(import.meta.dirname, '..', 'screens', 'localhost', 'probe-cls.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify({ ok: result.ok, fails, ...Object.fromEntries(Object.entries(result.pages).map(([k, v]) => [k, { total: v.total, pinSpacers: v.pinSpacers, bySection: v.bySection }])) }, null, 1));
process.exit(result.ok ? 0 : 1);
