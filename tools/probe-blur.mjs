// Ověření data-blur-in (zaostření nadpisu, čisté CSS scroll-driven animace) na /playground.
//
//   node tools/probe-blur.mjs [url]
//
// Pro každý [data-blur-in] v Chromiu a WebKitu (Playwright), desktop 1440×900 a mobil 390×844:
//   - 3 body rozsahu z view timeline (entry start % → cover end %): začátek (rect.top = vh − start × h),
//     střed, konec (rect.top = vh − end × (vh + h)): 3 různé stavy (opacity, filter, translate)
//   - konec: opacity 1, blur 0 (filter none / blur(0px)), translate 0
//   - mobil: filter nikdy (none ve všech bodech)
//   - CLS během průjezdu 0
// Reduced motion a bez JS (Chromium): animation-name none, opacity 1, filter none.
// Výstup: screens/localhost/probe-blur.json; exit 1, když něco neprojde.
import { chromium, webkit } from 'playwright';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const URL_ = process.argv.slice(2).find((a) => a.startsWith('http')) ?? 'http://localhost:4321/playground';
const OUT = join(import.meta.dirname, '..', 'screens', 'localhost');
const VIEW = {
  desktop: { viewport: { width: 1440, height: 900 } },
  mobile: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
};
const fails = [];
const fail = (m) => { fails.push(m); console.log('  FAIL', m); };
const result = { date: new Date().toISOString(), url: URL_, runs: {} };
const settle = (page, ms = 600, js = true) => page.waitForTimeout(ms).then(() => (js ? page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))) : null));
const zero = (f) => f === 'none' || /^blur\(0(px)?\)$/.test(f);

async function run(engine, launcher, mode, extra = {}) {
  const key = `${engine} ${mode}${extra.label ? ' ' + extra.label : ''}`;
  console.log(`\n${key}`);
  const browser = await launcher.launch(engine === 'chromium' ? { args: ['--enable-gpu', '--use-angle=d3d11'] } : {});
  const ctx = await browser.newContext({ ...VIEW[mode], ...(extra.ctx ?? {}) });
  const js = extra.ctx?.javaScriptEnabled !== false;
  if (js) await ctx.addInitScript(() => {
    window.__cls = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
  await page.goto(URL_, { waitUntil: 'load' });
  if (js) await page.evaluate(() => document.fonts.ready);
  await settle(page, 800, js);
  const r = { supports: await page.evaluate(() => CSS.supports('animation-timeline: view()')), items: [] };
  const els = await page.evaluate(() => [...document.querySelectorAll('[data-blur-in]')].map((el, i) => {
    el.setAttribute('data-probe-blur', String(i));
    const b = el.getBoundingClientRect();
    return { i, text: el.textContent.trim().slice(0, 24), top: b.top + scrollY, h: b.height, start: Number(el.getAttribute('data-blur-in-start') || 0), end: Number(el.getAttribute('data-blur-in-end') || 30) };
  }));
  if (!els.length) fail(`${key}: žádný [data-blur-in]`);
  const read = (i) => page.evaluate((i) => { const cs = getComputedStyle(document.querySelector(`[data-probe-blur="${i}"]`)); return { opacity: +Number(cs.opacity).toFixed(3), filter: cs.filter, translate: cs.translate, anim: cs.animationName }; }, i);
  if (extra.static) {
    for (const e of els) {
      const st = await read(e.i);
      r.items.push({ ...e, ...st });
      console.log(`  „${e.text}“ opacity ${st.opacity} | filter ${st.filter} | animation ${st.anim}`);
      if (st.anim !== 'none' || st.opacity !== 1 || st.filter !== 'none') fail(`${key} „${e.text}“: čeká se bez animace a plně vidět`);
    }
  } else {
    console.log(`  animation-timeline: view() podpora: ${r.supports}`);
    const vh = await page.evaluate(() => innerHeight);
    const cls0 = await page.evaluate(() => window.__cls);
    for (const e of els) {
      const pts = { začátek: e.top - (vh - (e.start / 100) * e.h), konec: e.top - (vh - (e.end / 100) * (vh + e.h)) };
      pts['střed'] = (pts['začátek'] + pts.konec) / 2;
      const it = { ...e, points: {} };
      for (const name of ['začátek', 'střed', 'konec']) {
        await page.evaluate((y) => window.scrollTo(0, y), Math.round(pts[name]));
        await settle(page);
        it.points[name] = await read(e.i);
      }
      const states = Object.values(it.points).map((p) => `${p.opacity}|${p.filter}|${p.translate}`);
      const distinct = new Set(states).size;
      const end = it.points.konec;
      console.log(`  „${e.text}“ ${Object.values(it.points).map((p) => `op ${p.opacity} ${p.filter} ${p.translate}`).join(' → ')} | různé ${distinct}/3`);
      if (r.supports && distinct !== 3) fail(`${key} „${e.text}“: ${distinct} různé stavy (čeká se 3)`);
      if (end.opacity !== 1 || !zero(end.filter) || !(end.translate === 'none' || /^0px( 0px)?$/.test(end.translate))) fail(`${key} „${e.text}“: konec není opacity 1 / blur 0 / translate 0 (${end.opacity}, ${end.filter}, ${end.translate})`);
      if (mode === 'mobile' && Object.values(it.points).some((p) => p.filter !== 'none')) fail(`${key} „${e.text}“: na mobilu filter (${Object.values(it.points).map((p) => p.filter).join(', ')})`);
      r.items.push(it);
    }
    r.cls = +((await page.evaluate(() => window.__cls)) - cls0).toFixed(4);
    console.log(`  CLS během průjezdu: ${r.cls}`);
    if (r.cls > 0) fail(`${key}: CLS ${r.cls}`);
  }
  r.errors = errors;
  if (errors.length) fail(`${key}: chyby v konzoli: ${errors.join(' | ')}`);
  result.runs[key] = r;
  await browser.close();
}

await run('chromium', chromium, 'desktop');
await run('chromium', chromium, 'mobile');
await run('webkit', webkit, 'desktop');
await run('webkit', webkit, 'mobile');
await run('chromium', chromium, 'desktop', { label: 'reduced', ctx: { reducedMotion: 'reduce' }, static: true });
await run('chromium', chromium, 'mobile', { label: 'bez JS', ctx: { javaScriptEnabled: false }, static: true });

result.fails = fails;
writeFileSync(join(OUT, 'probe-blur.json'), JSON.stringify(result, null, 2));
console.log(fails.length ? `\nFAIL (${fails.length})` : '\nOK');
process.exit(fails.length ? 1 : 0);
