// Ověření data-reveal (odkrytí ořezem, čisté CSS scroll-driven animace) na /playground.
//
//   node tools/probe-reveal.mjs [url]
//
// Pro každý [data-reveal] v Chromiu (desktop 1440×900, mobil 390×844) a WebKitu (Playwright, desktop + mobil):
//   - podpora: CSS.supports('animation-timeline: view()')
//   - 3 body rozsahu z view timeline (entry start % → cover end %): začátek (rect.top = vh − start × h),
//     střed, konec (rect.top = vh − end × (vh + h)): 3 různé hodnoty clip-path, snímky prvku
//   - konec rozsahu = celý prvek vidět: všechny 4 rohy (3 px dovnitř) zasáhne elementFromPoint prvek
//     (ořez hit-testing respektuje); na začátku aspoň jeden roh ořezaný
//   - CLS během průjezdu všemi prvky = 0
// Reduced motion a bez JS (Chromium): clip-path none, animation-name none.
// Výstup: screens/localhost/probe-reveal.json, snímky probe-reveal-*.jpg; exit 1, když něco neprojde.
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

// bez JS neběží v evaluate rAF ani časovače → jen čekání
const settle = (page, ms = 700, js = true) => page.waitForTimeout(ms).then(() => (js ? page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))) : null));

async function run(engine, launcher, mode, extra = {}) {
  const key = `${engine} ${mode}${extra.label ? ' ' + extra.label : ''}`;
  console.log(`\n${key}`);
  const browser = await launcher.launch(engine === 'chromium' ? { args: ['--enable-gpu', '--use-angle=d3d11'] } : {});
  const ctx = await browser.newContext({ ...VIEW[mode], ...(extra.ctx ?? {}) });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
  if (extra.ctx?.javaScriptEnabled !== false) {
    await page.addInitScript(() => {
      window.__cls = 0;
      new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
    });
  }
  await page.goto(URL_, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  const js = extra.ctx?.javaScriptEnabled !== false;
  await settle(page, 800, js);
  const r = { supports: await page.evaluate(() => CSS.supports('animation-timeline: view()')), items: [] };
  console.log(`  animation-timeline: view() podpora: ${r.supports}`);
  const els = await page.evaluate(() => [...document.querySelectorAll('[data-reveal]')].map((el, i) => {
    el.setAttribute('data-probe-reveal', String(i));
    const b = el.getBoundingClientRect();
    return { i, variant: el.getAttribute('data-reveal') || 'inset', top: b.top + scrollY, h: b.height };
  }));
  if (!els.length) fail(`${key}: žádný [data-reveal]`);

  if (extra.static) {
    // reduced / bez JS: ořez ani animace
    for (const e of els) {
      await page.evaluate((y) => window.scrollTo(0, y), Math.max(0, e.top - 400));
      await settle(page, 300, js);
      const st = await page.evaluate((i) => { const el = document.querySelector(`[data-probe-reveal="${i}"]`); const cs = getComputedStyle(el); return { clip: cs.clipPath, anim: cs.animationName }; }, e.i);
      r.items.push({ ...e, ...st });
      console.log(`  ${e.variant.padEnd(7)} clip-path ${st.clip} | animation ${st.anim}`);
      if (st.clip !== 'none' || st.anim !== 'none') fail(`${key} ${e.variant}: čeká se clip-path none a animation none (je ${st.clip} / ${st.anim})`);
    }
  } else {
    const vh = await page.evaluate(() => innerHeight);
    const cls0 = await page.evaluate(() => window.__cls);
    for (const e of els) {
      const start = e.top - (vh - 0.1 * e.h);
      const end = e.top - (vh - 0.4 * (vh + e.h));
      const pts = { začátek: start, střed: (start + end) / 2, konec: end };
      const it = { ...e, points: {} };
      for (const [name, y] of Object.entries(pts)) {
        await page.evaluate((y) => window.scrollTo(0, y), Math.round(y));
        await settle(page);
        const st = await page.evaluate((i) => {
          const el = document.querySelector(`[data-probe-reveal="${i}"]`);
          const b = el.getBoundingClientRect();
          const corners = [[b.left + 3, b.top + 3], [b.right - 3, b.top + 3], [b.left + 3, b.bottom - 3], [b.right - 3, b.bottom - 3]]
            .map(([x, y]) => { const hit = document.elementFromPoint(x, y); return !!hit && el.contains(hit); });
          return { clip: getComputedStyle(el).clipPath, corners, top: Math.round(b.top), bottom: Math.round(b.bottom) };
        }, e.i);
        it.points[name] = st;
        if (mode === 'desktop' || name === 'konec') {
          const shot = `probe-reveal-${engine}-${mode}-${e.variant}-${name === 'začátek' ? 0 : name === 'střed' ? 50 : 100}.jpg`;
          // snímek okna oříznutý na viditelnou část prvku (locator.screenshot by prvek odscrolloval = jiný stav)
          const b = await page.evaluate((i) => { const r = document.querySelector(`[data-probe-reveal="${i}"]`).getBoundingClientRect(); return { x: r.left, y: Math.max(0, r.top), w: r.width, h: Math.min(innerHeight, r.bottom) - Math.max(0, r.top) }; }, e.i);
          if (b.h > 4) await page.screenshot({ path: join(OUT, shot), type: 'jpeg', quality: 60, clip: { x: b.x, y: b.y, width: b.w, height: b.h } });
          st.shot = shot;
        }
      }
      const clips = Object.values(it.points).map((p) => p.clip);
      const distinct = new Set(clips).size;
      const endAll = it.points.konec.corners.every(Boolean);
      const startCut = it.points['začátek'].corners.some((c) => !c);
      it.distinct = distinct; it.endFull = endAll; it.startCut = startCut;
      console.log(`  ${e.variant.padEnd(7)} ${clips.join(' → ')} | různé ${distinct}/3 | konec rohy ${it.points.konec.corners.map((c) => (c ? '✔' : '✗')).join('')} | začátek ořez ${startCut}`);
      if (r.supports) {
        if (distinct !== 3) fail(`${key} ${e.variant}: ${distinct} různé stavy clip-path ve 3 bodech (čeká se 3)`);
        if (!startCut) fail(`${key} ${e.variant}: na začátku rozsahu není nic ořezané`);
      }
      if (!endAll) fail(`${key} ${e.variant}: na konci rozsahu není celý prvek vidět (rohy ${it.points.konec.corners})`);
      r.items.push(it);
    }
    r.cls = +((await page.evaluate(() => window.__cls)) - cls0).toFixed(4);
    console.log(`  CLS během průjezdu: ${r.cls}`);
    if (r.cls > 0) fail(`${key}: CLS ${r.cls} při průjezdu (čeká se 0)`);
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
writeFileSync(join(OUT, 'probe-reveal.json'), JSON.stringify(result, null, 2));
console.log(fails.length ? `\nFAIL (${fails.length})` : '\nOK');
process.exit(fails.length ? 1 : 0);
