// Ověření data-* parametrů (schema.ts + params.ts) na sekci „Nevýchozí parametry“ playgroundu.
//
//   node tools/probe-params.mjs [url]     (výchozí http://localhost:4321/playground, desktop 1440×900)
//
//   - data-speed="1.25": posun −d/2 → +d/2 s d = (1 − 1.25) × výška okna (start / střed / konec průjezdu)
//   - data-speed="2": mimo rozsah → ořez na 1.3 (d = −0.3 × výška okna) a PRÁVĚ 1 console.warn s názvem
//     efektu, atributem a novou hodnotou; efekt běží
//   - data-speed-inner-scale="1.2" + data-speed-inner-y="8": scale obrázku 1.2, yPercent ±8 na koncích průjezdu,
//     rezerva na hraně ≥ 0 (= 2 % výšky)
//   - data-horizontal-hold="0.3": délka scény = dráha / 0.7; data-horizontal-focus="6vw": --focus na sekci,
//     padding-left tracku = 6 % šířky okna
//   - na stránce žádné další varování a 0 chyb (výchozí sekce warn nevypisují)
// Výstup: screens/localhost/probe-params.json; exit 1, když něco neprojde.
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const url = process.argv.slice(2).find((a) => /^https?:\/\//.test(a)) || 'http://localhost:4321/playground';
const OUT = join(import.meta.dirname, '..', 'screens', new URL(url).hostname);
const TOL = 1;
const browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const warns = [], errors = [];
page.on('console', (m) => { if (m.type() === 'warning') warns.push(m.text()); if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(url + (url.includes('?') ? '&' : '?') + 'probe', { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(1500);
const scrollTo = async (y, ms = 400) => { await page.evaluate((y) => window.scrollTo(0, y), y); await page.waitForTimeout(ms); };
const vh = 900, vw = 1440;
const fails = [];
const result = { url, date: new Date().toISOString() };

// paralaxa v sekci #parametry
const speeds = await page.evaluate(() => [...document.querySelectorAll('#parametry [data-speed]')].map((el, i) => {
  const m = new DOMMatrixReadOnly(getComputedStyle(el).transform === 'none' ? undefined : getComputedStyle(el).transform);
  const r = el.getBoundingClientRect();
  return { i, attr: el.getAttribute('data-speed'), layoutTop: r.top + scrollY - m.m42, h: r.height };
}));
const yOf = (i) => page.evaluate((i) => {
  const el = document.querySelectorAll('#parametry [data-speed]')[i];
  const t = getComputedStyle(el).transform;
  return +new DOMMatrixReadOnly(t === 'none' ? undefined : t).m42.toFixed(2);
}, i);
result.speed = [];
for (const s of speeds) {
  const k = Math.min(1.3, Math.max(0.7, parseFloat(s.attr)));
  const d = (1 - k) * vh;
  await scrollTo(s.layoutTop - vh); const start = await yOf(s.i);
  await scrollTo(s.layoutTop + s.h / 2 - vh / 2); const mid = await yOf(s.i);
  await scrollTo(s.layoutTop + s.h); const end = await yOf(s.i);
  const ok = Math.abs(start + d / 2) <= TOL && Math.abs(mid) <= TOL && Math.abs(end - d / 2) <= TOL;
  result.speed.push({ attr: s.attr, kEffective: k, d, start, mid, end, ok });
  if (!ok) fails.push(`data-speed="${s.attr}": ${start}/${mid}/${end}, čekám ${-d / 2}/0/${d / 2}`);
}
const speedWarns = warns.filter((w) => w.includes('speed:') && w.includes('data-speed="2"'));
result.warns = warns;
if (speedWarns.length !== 1 || !/→ 1\.3/.test(speedWarns[0] ?? '')) fails.push(`čekám právě 1 warn pro data-speed="2" s ořezem na 1.3, mám ${speedWarns.length}: ${warns.join(' | ')}`);
if (warns.length !== 1) fails.push(`na stránce má být právě 1 varování, je jich ${warns.length}`);

// paralaxa uvnitř masky
const frame = await page.evaluate(() => {
  const f = document.querySelector('#parametry [data-speed-inner]');
  const r = f.getBoundingClientRect();
  return { top: r.top + scrollY, h: r.height };
});
const inner = async () => page.evaluate(() => {
  const f = document.querySelector('#parametry [data-speed-inner]'), img = f.querySelector('img');
  const m = new DOMMatrixReadOnly(getComputedStyle(img).transform);
  const fr = f.getBoundingClientRect(), ir = img.getBoundingClientRect();
  return { scale: +m.a.toFixed(3), yPct: +((m.m42 / img.offsetHeight) * 100).toFixed(2), marginTop: +(fr.top - ir.top).toFixed(1), marginBottom: +(ir.bottom - fr.bottom).toFixed(1) };
});
await scrollTo(frame.top - vh); const i0 = await inner();
await scrollTo(frame.top + frame.h); const i1 = await inner();
result.speedInner = { at0: i0, at100: i1 };
const innerOk = Math.abs(i0.scale - 1.2) < 0.005 && Math.abs(i0.yPct + 8) <= 0.2 && Math.abs(i1.yPct - 8) <= 0.2 && Math.min(i0.marginTop, i0.marginBottom, i1.marginTop, i1.marginBottom) >= 0;
if (!innerOk) fails.push(`data-speed-inner scale 1.2 / y 8: ${JSON.stringify(result.speedInner)}`);

// pás s hold 0.3 a focus 6vw
const h = await page.evaluate(() => {
  const sec = document.getElementById('pas-parametry');
  const track = sec.querySelector('[data-horizontal-track]'), win = track.parentElement;
  const cards = [...track.querySelectorAll('[data-horizontal-year]')];
  const x = new DOMMatrixReadOnly(getComputedStyle(track).transform === 'none' ? undefined : getComputedStyle(track).transform).m41;
  const focus = win.getBoundingClientRect().left + parseFloat(getComputedStyle(track).paddingLeft);
  return {
    height: sec.getBoundingClientRect().height, focusVar: sec.style.getPropertyValue('--focus'),
    paddingLeft: parseFloat(getComputedStyle(track).paddingLeft),
    dist: cards.at(-1).getBoundingClientRect().left - x - focus,
  };
});
const sceneLen = h.height - vh, expectLen = h.dist / 0.7;
result.horizontal = { ...h, sceneLen: +sceneLen.toFixed(1), expectLen: +expectLen.toFixed(1), expectPaddingLeft: 0.06 * vw };
if (Math.abs(sceneLen - expectLen) > 2) fails.push(`hold 0.3: délka scény ${sceneLen} px, čekám dráha / 0.7 = ${expectLen.toFixed(1)}`);
if (h.focusVar !== '6vw' || Math.abs(h.paddingLeft - 0.06 * vw) > 0.5) fails.push(`focus 6vw: --focus ${h.focusVar}, padding-left ${h.paddingLeft} (čekám ${0.06 * vw})`);
await page.locator('#parametry').scrollIntoViewIfNeeded();
await page.waitForTimeout(800);
await page.screenshot({ path: join(OUT, 'probe-params-desktop.jpg'), type: 'jpeg', quality: 70 });

result.errors = errors;
if (errors.length) fails.push(`chyby: ${errors.join(' | ')}`);
await browser.close();
result.ok = !fails.length;
result.fails = fails;
writeFileSync(join(OUT, 'probe-params.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 1));
process.exit(result.ok ? 0 : 1);
