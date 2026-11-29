// Ověření data-marquee (nekonečný pás) na /playground.
//
//   node tools/probe-marquee.mjs [url]
//
// Desktop 1440×900 a mobil 390×844 (?probe: data-marquee-period, data-marquee-v), pro každý pás:
//   - pohyb: posun ve 3 časech (t, +0.4 s, +0.8 s) ≠ 0, směr podle data-marquee, rychlost ≈ základ (40 / mobil 28 px/s)
//   - smyčka bez skoku: poloha těsně před konec periody (?probe hook), snímky 1,5 s (rAF), aspoň 1 přetočení,
//     rozdíl pozic mezi snímky (modulo perioda) ≤ |v| × dt + 1 px; sady klonů přesně po k × perioda (± 0,5 px)
//   - klony: aria-hidden="true", inert; pás pokryje ≥ 2× šířku okna
//   - scroll: po rychlém scrollu rychlost vzroste (> 1,5× základ) a do 1,5 s se vrátí k základu (± 15 %)
//   - pauza: hover, fokus uvnitř, skrytý tab (document.hidden + visibilitychange), mimo okno → 0 pohybu
//   - CLS 0
// Reduced motion, klidný režim, bez JS: pás stojí, položky zalomené (flex-wrap: wrap), žádné klony.
// Výstup: screens/localhost/probe-marquee.json; exit 1, když něco neprojde.
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const URL_ = process.argv.slice(2).find((a) => a.startsWith('http')) ?? 'http://localhost:4321/playground';
const OUT = join(import.meta.dirname, '..', 'screens', 'localhost');
const VIEWS = [
  ['desktop', { viewport: { width: 1440, height: 900 } }],
  ['mobil', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
];
const fails = [];
const fail = (m) => { fails.push(m); console.log('  FAIL', m); };
const result = { date: new Date().toISOString(), url: URL_, runs: {} };
const browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11'] });

/** posun pásu (translateX) v px */
const xOf = (page, i) => page.evaluate((i) => new DOMMatrixReadOnly(getComputedStyle(document.querySelectorAll('[data-marquee] [data-marquee-track]')[i]).transform).m41, i);
/** změřená rychlost (px/s, kladná = doleva) za ms, s rozbalením přes periodu */
const speed = (page, i, ms = 500) => page.evaluate(async ({ i, ms }) => {
  const el = document.querySelectorAll('[data-marquee]')[i];
  const track = el.querySelector('[data-marquee-track]');
  const P = Number(el.dataset.marqueePeriod);
  const x = () => new DOMMatrixReadOnly(getComputedStyle(track).transform).m41;
  const t0 = performance.now(), x0 = x();
  await new Promise((r) => setTimeout(r, ms));
  let d = x0 - x();
  d = ((d % P) + P) % P; if (d > P / 2) d -= P;
  return d / ((performance.now() - t0) / 1000);
}, { i, ms });

for (const [name, vopts] of VIEWS) {
  console.log(`\n${name}`);
  const ctx = await browser.newContext(vopts);
  await ctx.addInitScript(() => {
    window.__cls = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
  await page.goto(`${URL_}?probe`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1200);
  const marquees = await page.evaluate(() => [...document.querySelectorAll('[data-marquee]')].map((el) => {
    const track = el.querySelector('[data-marquee-track]');
    const kids = [...track.children];
    const clones = kids.filter((c) => c.getAttribute('aria-hidden') === 'true');
    return {
      dir: el.getAttribute('data-marquee') || 'left',
      speedAttr: Number(el.getAttribute('data-marquee-speed') || 40),
      on: el.classList.contains('marquee-on'),
      period: Number(el.dataset.marqueePeriod),
      originals: kids.length - clones.length,
      clones: clones.length,
      clonesOk: clones.every((c) => c.inert),
      cover: +(track.scrollWidth / innerWidth).toFixed(2),
      top: el.getBoundingClientRect().top + scrollY,
    };
  }));
  const r = { marquees: [] };
  for (let i = 0; i < marquees.length; i++) {
    const m = marquees[i];
    // na mobilu základ = data-marquee-speed-mobile (výchozí 28), na desktopu data-marquee-speed (výchozí 40)
    const base = name === 'mobil' ? 28 * (m.dir === 'right' ? -1 : 1) : m.speedAttr * (m.dir === 'right' ? -1 : 1);
    await page.evaluate((y) => window.scrollTo(0, y), Math.max(0, Math.round(m.top - 300)));
    await page.waitForTimeout(1500);
    const xs = [];
    for (let t = 0; t < 3; t++) { xs.push(await xOf(page, i)); await page.waitForTimeout(400); }
    const moved = xs[0] !== xs[1] && xs[1] !== xs[2];
    const v0 = await speed(page, i, 800);
    // smyčka bez skoku: rAF snímky 1,5 s
    const loop = await page.evaluate(async (i) => {
      const el = document.querySelectorAll('[data-marquee]')[i];
      const track = el.querySelector('[data-marquee-track]');
      const P = Number(el.dataset.marqueePeriod);
      const x = () => new DOMMatrixReadOnly(getComputedStyle(track).transform).m41;
      // těsně před konec periody, aby se smyčka během měření přetočila
      const v0 = Math.abs(Number(el.dataset.marqueeV)) || 30;
      el.__marqueeSetPos?.(Number(el.getAttribute('data-marquee') === 'right' ? v0 * 0.4 : P - v0 * 0.4));
      await new Promise((r) => requestAnimationFrame(r));
      // sady klonů po k × perioda (podmínka smyčky bez skoku)
      const kids = [...track.children], n = kids.filter((c) => c.getAttribute('aria-hidden') !== 'true').length;
      const spacing = [];
      const L = (e) => e.getBoundingClientRect().left;
      for (let k = 1; k * n < kids.length; k++) spacing.push(Math.abs(L(kids[k * n]) - L(kids[0]) - k * P));
      const out = [];
      let lt = performance.now(), lx = x();
      await new Promise((done) => {
        const end = lt + 1500;
        const f = (t) => {
          const cx = x();
          let d = lx - cx; d = ((d % P) + P) % P; if (d > P / 2) d -= P;
          const v = Math.abs(Number(el.dataset.marqueeV));
          out.push({ d: Math.abs(d), allow: v * (t - lt) / 1000 + 1, raw: Math.abs(lx - cx) });
          lt = t; lx = cx;
          if (t < end) requestAnimationFrame(f); else done();
        };
        requestAnimationFrame(f);
      });
      return { frames: out.length, worst: Math.max(...out.map((o) => o.d - o.allow)), wraps: out.filter((o) => o.raw > P / 2).length, spacingMax: +Math.max(0, ...spacing).toFixed(2) };
    }, i);
    // scroll: rychlý posun o 1200 px a zpět na pozici pásu
    await page.evaluate((y) => window.scrollTo(0, y), Math.max(0, Math.round(m.top - 300)) + 600);
    await page.waitForTimeout(30);
    await page.evaluate((y) => window.scrollTo(0, y), Math.max(0, Math.round(m.top - 300)));
    const vBoost = await speed(page, i, 150);
    await page.waitForTimeout(1500);
    const vBack = await speed(page, i, 500);
    // pauzy
    const box = await page.locator('[data-marquee]').nth(i).boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(200);
    const vHover = await speed(page, i, 500);
    await page.mouse.move(5, 5);
    await page.evaluate((i) => { const li = document.querySelectorAll('[data-marquee] [data-marquee-track]')[i].children[0]; li.tabIndex = 0; li.focus(); }, i);
    await page.waitForTimeout(150);
    const vFocus = await speed(page, i, 500);
    await page.evaluate(() => document.activeElement?.blur());
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    const vHidden = await speed(page, i, 500);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
    await page.evaluate((y) => window.scrollTo(0, y), Math.round(m.top + 3000));
    await page.waitForTimeout(800);
    const vOff = await speed(page, i, 500);
    const row = { ...m, base, moved, v0: +v0.toFixed(1), loop, vBoost: +vBoost.toFixed(1), vBack: +vBack.toFixed(1), vHover: +vHover.toFixed(2), vFocus: +vFocus.toFixed(2), vHidden: +vHidden.toFixed(2), vOff: +vOff.toFixed(2) };
    r.marquees.push(row);
    console.log(`  pás ${i} (${m.dir}): ${m.originals} položek + ${m.clones} klonů, pokrytí ${m.cover}× okna, perioda ${m.period} px | v ${row.v0} px/s (základ ${base}) | smyčka ${loop.frames} snímků, ${loop.wraps}× přetočení, sady ± ${loop.spacingMax} px, max. přes limit ${loop.worst.toFixed(2)} px | scroll ${row.vBoost} → ${row.vBack} | hover ${row.vHover}, fokus ${row.vFocus}, skrytý ${row.vHidden}, mimo okno ${row.vOff}`);
    if (!m.on) fail(`${name} pás ${i}: chybí .marquee-on`);
    if (!m.clonesOk || !m.clones) fail(`${name} pás ${i}: klony chybí nebo nejsou inert`);
    if (m.cover < 2) fail(`${name} pás ${i}: pás pokrývá jen ${m.cover}× šířku okna`);
    if (!moved) fail(`${name} pás ${i}: pás se nehýbe (${xs.join(', ')})`);
    if (Math.sign(v0) !== Math.sign(base) || Math.abs(v0 - base) > Math.abs(base) * 0.15) fail(`${name} pás ${i}: rychlost ${row.v0} px/s (základ ${base} ± 15 %)`);
    if (loop.worst > 0) fail(`${name} pás ${i}: skok ve smyčce (o ${loop.worst.toFixed(2)} px víc než v × dt + 1)`);
    if (loop.wraps < 1) fail(`${name} pás ${i}: smyčka se během měření nepřetočila (test přechodu neproběhl)`);
    if (loop.spacingMax > 0.5) fail(`${name} pás ${i}: sady klonů nejsou po k × perioda (odchylka ${loop.spacingMax} px)`);
    if (!(Math.abs(vBoost) > Math.abs(base) * 1.5)) fail(`${name} pás ${i}: po scrollu rychlost ${row.vBoost} (čeká se > 1,5× základ ${base})`);
    if (Math.abs(vBack - base) > Math.abs(base) * 0.15) fail(`${name} pás ${i}: po 1,5 s rychlost ${row.vBack} (čeká se základ ${base} ± 15 %)`);
    for (const [lbl, v] of [['hover', vHover], ['fokus', vFocus], ['skrytý tab', vHidden], ['mimo okno', vOff]]) if (Math.abs(v) > 0.5) fail(`${name} pás ${i}: ${lbl} rychlost ${v.toFixed(2)} (čeká se 0)`);
  }
  r.cls = +(await page.evaluate(() => window.__cls)).toFixed(4);
  console.log(`  CLS ${r.cls}`);
  if (r.cls > 0) fail(`${name}: CLS ${r.cls}`);
  r.errors = errors;
  if (errors.length) fail(`${name}: chyby v konzoli: ${errors.join(' | ')}`);
  result.runs[name] = r;
  await ctx.close();
}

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
  const st = await page.evaluate(() => [...document.querySelectorAll('[data-marquee]')].map((el) => {
    const track = el.querySelector('[data-marquee-track]');
    const kids = [...track.children];
    const vis = kids.every((c) => { const b = c.getBoundingClientRect(); return b.width > 0 && b.right <= innerWidth + 1 && b.left >= -1; });
    return { on: el.classList.contains('marquee-on'), wrap: getComputedStyle(track).flexWrap, clones: kids.filter((c) => c.getAttribute('aria-hidden') === 'true').length, allVisible: vis, transform: getComputedStyle(track).transform };
  }));
  result.runs[label] = st;
  console.log(`\n${label}: ${st.map((s) => `on ${s.on}, ${s.wrap}, klonů ${s.clones}, všechny vidět ${s.allVisible}, transform ${s.transform}`).join(' | ')}`);
  for (const s of st) if (s.on || s.wrap !== 'wrap' || s.clones || !s.allVisible || s.transform !== 'none') fail(`${label}: pás má stát zalomený se všemi položkami vidět`);
  await ctx.close();
}

await browser.close();
result.fails = fails;
writeFileSync(join(OUT, 'probe-marquee.json'), JSON.stringify(result, null, 2));
console.log(fails.length ? `\nFAIL (${fails.length})` : '\nOK');
process.exit(fails.length ? 1 : 0);
