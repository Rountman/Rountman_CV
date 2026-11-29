// Invarianty efektů na libovolné stránce (web i fixture): najde efekty podle atributů / tříd po inicializaci
// a ověří jen to, co musí platit vždy, žádná čísla konkrétní fixture.
//
//   node tools/probe-invariants.mjs [--base http://localhost:4321] [--pages /,/playground,/playground-rest]
//                                   [--calib 4,8,16,24,32]   (kalibrace prahu kontrastu, jen výpis)
//
// Desktop 1440×900 a mobil 390×844 (?probe), pro každou stránku:
//   - **pokrytí okna obsahem** v každém kroku ½ obrazovky od začátku do konce stránky + na poslední obrazovce
//     a ½ obrazovky po konci každé sticky sekce: snímek okna se skrytou hlavičkou, okno pod --header-h rozdělené
//     na vodorovné pruhy 16 px; pruh je obsah, když aspoň 0,5 % jeho pixelů má místní kontrast (rozdíl jasu
//     se sousedním pixelem vpravo nebo dole) > CONTRAST. Jednolitá barva i hladký přechod = prázdno, bez ohledu
//     na barvu. Pokrytí = podíl výšky okna v pruzích s obsahem: < 30 % chyba, 30–50 % varování se snímkem,
//     ≥ 50 % OK (kalibrace prahu: HANDOFF E0, README)
//   - horizontal: na konci scény poslední karta ve fokusu (≤ 2 px) a počítadlo na poslední hodnotě
//   - depth-scenes: každá scéna je někde v držení celá v okně, opacity 1, blur 0 (vzorky po scéně)
//   - assemble: v držení na konci všechny položky celé v okně, opacity 1, blur 0
//   - stack: každá karta po dosednutí celá v okně, opacity 1, bez filtru
//   - frames: na 0 / 50 / 100 % průběhu tři různé snímky; reduced motion = poster, bez canvasu
//   - 0 chyb v konzoli
// Výstup: screens/localhost/probe-invariants.json (pokrytí po krocích, varování), snímky varování a chyb
// screens/localhost/probe-invariants-*.jpg; exit 1, když něco neprojde.
import { chromium } from 'playwright';
import sharp from 'sharp';
import { writeFileSync, readdirSync, rmSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const BASE = opt('base', 'http://localhost:4321').replace(/\/$/, '');
const PAGES = opt('pages', '/,/playground,/playground-pin,/playground-rest,/playground-core').split(',');
const OUT = join(import.meta.dirname, '..', 'screens', 'localhost');
mkdirSync(OUT, { recursive: true });
const CALIB = opt('calib', '') ? opt('calib', '').split(',').map(Number) : null;
/** práh místního kontrastu (rozdíl jasu 0–255 se sousedním pixelem); kalibrace v HANDOFF E0 */
const CONTRAST = 16;
const BAND = 16, EDGE_SHARE = 0.005, FAIL_BELOW = 30, WARN_BELOW = 50;
for (const f of readdirSync(OUT)) if (/^probe-invariants-.*\.jpg$/.test(f)) rmSync(join(OUT, f));
const VIEWS = {
  desktop: { viewport: { width: 1440, height: 900 } },
  mobil: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
};
const STICKY = ['zoom-on', 'depth-on', 'tunnel-on', 'assemble-on', 'frames-on', 'h-on', 'stages-on', 'stack-on'];
const fails = [];
const fail = (m) => { fails.push(m); console.log('  FAIL', m); };
const result = { date: new Date().toISOString(), base: BASE, pages: {} };
const browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11'] });
const go = async (page, y, ms = 1200) => { await page.evaluate((y) => window.scrollTo(0, y), Math.max(0, Math.round(y))); await page.waitForTimeout(ms); };

/**
 * pokrytí okna obsahem (viz hlavička): vrátí % výšky okna pod hlavičkou v pruzích s hranami pro každý práh
 * kontrastu z `thr` a PNG snímek (se skrytou hlavičkou)
 */
async function coverage(page, thr = [CONTRAST]) {
  const hh = await page.evaluate(() => {
    const h = document.querySelector('.site-header'); if (h) h.style.visibility = 'hidden';
    return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || 0;
  });
  const png = await page.screenshot({ scale: 'css' });
  await page.evaluate(() => { const h = document.querySelector('.site-header'); if (h) h.style.visibility = ''; });
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, top = Math.min(H - 1, Math.ceil(hh));
  const Y = new Float32Array(W * H);
  for (let i = 0, j = 0; i < W * H; i++, j += 3) Y[i] = 0.2126 * data[j] + 0.7152 * data[j + 1] + 0.0722 * data[j + 2];
  const covered = thr.map(() => 0);
  for (let y0 = top; y0 < H; y0 += BAND) {
    const y1 = Math.min(H, y0 + BAND);
    const counts = thr.map(() => 0);
    for (let y = y0; y < y1; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const e = Math.max(x + 1 < W ? Math.abs(Y[i] - Y[i + 1]) : 0, y + 1 < H ? Math.abs(Y[i] - Y[i + W]) : 0);
      for (let k = 0; k < thr.length; k++) if (e > thr[k]) counts[k]++;
    }
    const need = (y1 - y0) * W * EDGE_SHARE;
    counts.forEach((c, k) => { if (c >= need) covered[k] += y1 - y0; });
  }
  return { pct: covered.map((c) => Math.round((c / (H - top)) * 1000) / 10), png };
}
const blur0 = (f) => f === 'none' || /^blur\(0(px)?\)$/.test(f);

for (const path of PAGES) {
  for (const [vname, vopts] of Object.entries(VIEWS)) {
    const key = `${path} ${vname}`;
    const ctx = await browser.newContext(vopts);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
    await page.goto(`${BASE}${path}${path.includes('?') ? '&' : '?'}probe`, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1500);
    const vh = await page.evaluate(() => innerHeight);
    const r = { checks: [] };
    const note = (what, ok, detail) => { r.checks.push({ what, ok, detail }); if (!ok) fail(`${key}: ${what} – ${detail}`); };

    // sticky sekce a jejich ScrollTriggery (pozice z layoutu po inicializaci)
    const secs = await page.evaluate((STICKY) => {
      const st = window.__motion?.ScrollTrigger.getAll() ?? [];
      return [...document.querySelectorAll(STICKY.map((c) => '.' + c).join(','))].map((el, i) => {
        el.setAttribute('data-probe-inv', String(i));
        const box = el.parentElement?.classList.contains('pin-spacer') ? el.parentElement : el;
        const b = box.getBoundingClientRect();
        const t = st.find((x) => x.trigger === el);
        return { i, cls: STICKY.find((c) => el.classList.contains(c)), id: el.id || el.className.split(' ')[0], top: b.top + scrollY, bottom: b.bottom + scrollY, st: t ? { start: t.start, end: t.end } : null };
      });
    }, STICKY);
    r.sections = secs.map((s) => `${s.cls} #${s.id}`);

    // pokrytí okna: kroky po ½ obrazovky + poslední obrazovka a ½ obrazovky po konci každé sticky sekce
    const max = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    const pos = new Map();
    for (let y = 0; y < max + vh / 2; y += vh / 2) pos.set(Math.min(Math.round(y), max), `${(Math.min(y, max) / vh).toFixed(1)} obr.`);
    for (const s of secs) for (const [y, w] of [[s.bottom - vh, 'poslední obrazovka'], [s.bottom - vh / 2, '½ obr. po konci']]) {
      pos.set(Math.max(0, Math.min(Math.round(y), max)), `${s.cls} #${s.id} ${w}`);
    }
    r.coverage = [];
    r.warnings = [];
    const thr = CALIB ?? [CONTRAST];
    for (const [y, label] of [...pos.entries()].sort((a, b) => a[0] - b[0])) {
      await go(page, y, 900);
      const c = await coverage(page, thr);
      const pct = c.pct[0];
      r.coverage.push({ y, at: label, pct: CALIB ? Object.fromEntries(thr.map((t, k) => [t, c.pct[k]])) : pct });
      if (CALIB) continue;
      if (pct < WARN_BELOW) {
        const shot = `probe-invariants-${path.replace(/\W+/g, '_') || 'root'}-${vname}-${Math.round(y)}.jpg`;
        await sharp(c.png).jpeg({ quality: 60 }).toFile(join(OUT, shot));
        if (pct < FAIL_BELOW) note(`pokrytí okna ${label} (y ${y})`, false, `${pct} % < ${FAIL_BELOW} % (${shot})`);
        else { r.warnings.push(`${label} (y ${y}): ${pct} % (${shot})`); console.log(`  WARN ${key}: pokrytí ${label} ${pct} % (${shot})`); }
      }
    }
    if (!CALIB) {
      const min = r.coverage.reduce((a, c) => (c.pct < a.pct ? c : a), r.coverage[0]);
      r.checks.push({ what: `pokrytí okna v ${r.coverage.length} krocích`, ok: min.pct >= FAIL_BELOW, detail: `min ${min.pct} % (${min.at}), varování ${r.warnings.length}` });
    } else {
      console.log(`${key} kalibrace (práh kontrastu: % pokrytí po krocích):`);
      for (const c of r.coverage) console.log(`  ${c.at.padEnd(46)} ${thr.map((t) => `${t}:${String(c.pct[t]).padStart(5)}`).join(' ')}`);
    }

    for (const s of secs) {
      const name = `${s.cls} #${s.id}`;
      if (s.cls === 'h-on' && s.st) {
        await go(page, s.st.end - 1, 1500);
        const h = await page.evaluate((i) => {
          const sec = document.querySelector(`[data-probe-inv="${i}"]`);
          const track = sec.querySelector('[data-horizontal-track]');
          const cards = [...track.children];
          const focus = track.parentElement.getBoundingClientRect().left + parseFloat(getComputedStyle(track).paddingLeft);
          const last = cards.at(-1);
          return { delta: +(last.getBoundingClientRect().left - focus).toFixed(1), counter: sec.querySelector('[data-horizontal-counter]')?.textContent ?? null, lastYear: last.dataset.horizontalYear ?? null };
        }, s.i);
        note(`${name}: poslední karta ve fokusu, počítadlo na konci`, Math.abs(h.delta) <= 2 && (h.counter === null || h.counter === h.lastYear), `Δ ${h.delta} px, počítadlo ${h.counter} / ${h.lastYear}`);
      }

      if (s.cls === 'depth-on' && s.st) {
        const n = await page.evaluate((i) => document.querySelector(`[data-probe-inv="${i}"]`).querySelectorAll('[data-depth-scenes-item]').length, s.i);
        const seen = new Array(n).fill(false);
        const samples = 3 * n + 1;
        for (let k = 0; k < samples; k++) {
          await go(page, s.st.start + ((s.st.end - s.st.start) * k) / (samples - 1), 1300);
          const vis = await page.evaluate((i) => [...document.querySelector(`[data-probe-inv="${i}"]`).querySelectorAll('[data-depth-scenes-item]')].map((el) => {
            const cs = getComputedStyle(el); const b = el.firstElementChild ? [...el.children].reduce((a, c) => { const r = c.getBoundingClientRect(); return { top: Math.min(a.top, r.top), bottom: Math.max(a.bottom, r.bottom) }; }, { top: Infinity, bottom: -Infinity }) : el.getBoundingClientRect();
            return Number(cs.opacity) >= 0.99 && (cs.filter === 'none' || /^blur\(0(px)?\)$/.test(cs.filter)) && b.top >= 0 && b.bottom <= innerHeight;
          }), s.i);
          vis.forEach((v, j) => { if (v) seen[j] = true; });
        }
        note(`${name}: každá scéna v držení celá, opacity 1, blur 0`, seen.every(Boolean), `scény ${seen.map((v, j) => `${j + 1}:${v ? '✔' : '✗'}`).join(' ')}`);
      }

      if (s.cls === 'assemble-on' && s.st) {
        await go(page, s.st.start + (s.st.end - s.st.start) * 0.97, 1500);
        const a = await page.evaluate((i) => [...document.querySelector(`[data-probe-inv="${i}"]`).querySelectorAll('[data-assemble-item]')].map((el) => {
          const cs = getComputedStyle(el); const b = el.getBoundingClientRect();
          return Number(cs.opacity) >= 0.99 && (cs.filter === 'none' || /^blur\(0(px)?\)$/.test(cs.filter)) && b.top >= 0 && b.bottom <= innerHeight;
        }), s.i);
        note(`${name}: v držení všechny položky celé, opacity 1, blur 0`, a.length > 0 && a.every(Boolean), `${a.filter(Boolean).length} / ${a.length} položek`);
      }

      if (s.cls === 'stack-on') {
        const cards = await page.evaluate((i) => {
          const sec = document.querySelector(`[data-probe-inv="${i}"]`);
          sec.classList.add('stack-measure');
          const out = [...sec.querySelectorAll('[data-stack-card]')].map((c) => ({ abs: c.getBoundingClientRect().top + scrollY }));
          sec.classList.remove('stack-measure');
          [...sec.querySelectorAll('[data-stack-card]')].forEach((c, k) => { out[k].top = parseFloat(getComputedStyle(c).top) || 0; });
          return out;
        }, s.i);
        const bad = [];
        for (let k = 0; k < cards.length; k++) {
          await go(page, cards[k].abs - cards[k].top, 1100);
          const ok = await page.evaluate(({ i, k }) => {
            const c = document.querySelector(`[data-probe-inv="${i}"]`).querySelectorAll('[data-stack-card]')[k];
            const b = c.getBoundingClientRect(); const cs = getComputedStyle(c);
            return Number(cs.opacity) >= 0.99 && cs.filter === 'none' && b.top >= 0 && b.bottom <= innerHeight;
          }, { i: s.i, k });
          if (!ok) bad.push(k);
        }
        note(`${name}: každá karta po dosednutí celá, opacity 1, bez filtru`, !bad.length, bad.length ? `karty ${bad.join(', ')}` : `${cards.length} karet`);
      }

      if (s.cls === 'frames-on' && s.st) {
        const frames = [];
        for (const p of [0, 0.5, 1]) {
          await go(page, s.st.start + (s.st.end - s.st.start) * p + (p === 0 ? 1 : p === 1 ? -1 : 0), 1500);
          frames.push(await page.evaluate((i) => document.querySelector(`[data-probe-inv="${i}"] canvas`)?.dataset.frame ?? null, s.i));
        }
        note(`${name}: 0 / 50 / 100 % různé snímky`, new Set(frames).size === 3 && !frames.includes(null), `snímky ${frames.join(' / ')}`);
      }
    }

    // frames v reduced motion: poster, bez canvasu
    if (await page.evaluate(() => !!document.querySelector('[data-frames]'))) {
      const rctx = await browser.newContext({ ...vopts, reducedMotion: 'reduce' });
      const rp = await rctx.newPage();
      await rp.goto(`${BASE}${path}`, { waitUntil: 'load' });
      await rp.waitForTimeout(1200);
      const fr = await rp.evaluate(() => [...document.querySelectorAll('[data-frames]')].map((s) => {
        const img = s.querySelector('[data-frames-poster] img');
        return { canvas: !!s.querySelector('canvas'), poster: !!img && getComputedStyle(img).visibility !== 'hidden' };
      }));
      note('frames: reduced motion = poster', fr.every((f) => !f.canvas && f.poster), JSON.stringify(fr));
      await rctx.close();
    }

    r.errors = errors;
    if (errors.length) fail(`${key}: chyby v konzoli: ${errors.join(' | ')}`);
    const okN = r.checks.filter((c) => c.ok).length;
    console.log(`${key.padEnd(28)} sticky ${secs.length} | kontrol ${okN} / ${r.checks.length} OK | pokrytí min ${Math.min(...r.coverage.map((c) => (typeof c.pct === 'number' ? c.pct : 100)))} %, varování ${r.warnings.length}`);
    result.pages[key] = r;
    await ctx.close();
  }
}
await browser.close();
result.fails = fails;
result.contrast = CONTRAST;
const warnN = Object.values(result.pages).reduce((a, p) => a + (p.warnings?.length ?? 0), 0);
writeFileSync(join(OUT, 'probe-invariants.json'), JSON.stringify(result, null, 2));
console.log(fails.length ? `\nFAIL (${fails.length})` : `\nOK${warnN ? ` (varování pokrytí ${warnN})` : ''}`);
process.exit(fails.length ? 1 : 0);
