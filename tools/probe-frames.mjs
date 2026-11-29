// Ověření data-frames: síťový záznam podle pozice scrollu, sada podle zařízení, snímky v průběhu, váha.
//
//   node tools/probe-frames.mjs [url] [--modes desktop,mobile,mobile-4g,reduced,nojs,nojs-mobile]
//   výchozí url http://localhost:4321/playground (stránka musí běžet: npm run preview)
//
// Desktop / mobil:
//   - scroll od 0 do konce efektu po ¼ obrazovky každých 250 ms (= 1 obrazovka/s, uživatel, který scrolluje
//     plynule): první požadavek na snímek sekvence (frame-NNN) nejdřív 1 obrazovku před sekcí (vzdálenost
//     horní hrany sekce od spodní hrany okna ≤ 1 obrazovka)
//   - časová osa načítání (1. snímek, všechny „každý 8.“, celá sada; rozlišení ¼ obrazovky) ve dvou referenčních
//     bodech, obojí v obrazovkách, záporné = dřív:
//       vsEntry       vůči vjezdu sekce do okna (horní hrana sekce na SPODNÍ hraně okna)
//       vsEffectStart vůči začátku efektu ('top top': horní hrana sekce na HORNÍ hraně okna) = vsEntry − 1
//     1. snímek po začátku efektu = poznámka (poster drží obraz), ne chyba
//   - mobile-4g: mobil s omezením sítě „Fast 4G“ (preset Chrome DevTools: 9 Mb/s dolů, 1,5 Mb/s nahoru,
//     latence 60 ms × 2,75, propustnost × 0,9), jen síť a časová osa
//   - desktop stahuje jen desktopovou sadu, mobil jen mobilní (poster se počítá zvlášť, není snímek sekvence)
//   - snímky na 0 / 50 / 100 % efektu: canvas ukazuje round(p × (n − 1)) a snímky se liší (md5)
//   - ½ obrazovky po konci efektu: dolní čtvrtina okna patří obsahu (žádná prázdná obrazovka)
//   - mobil: váha po celém scrollu zvlášť sada a zbytek, celkem ≤ 6 MB
// Reduced motion a bez JS: po celém scrollu 0 požadavků na snímky sekvence, canvas nevznikne, poster vidět.
// Výstup: screens/<host>/probe-frames.json + snímky; exit 1, když něco neprojde.
import { chromium, devices } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const url = args.find((a) => /^https?:\/\//.test(a)) || 'http://localhost:4321/playground';
const MODES = opt('modes', 'desktop,mobile,mobile-4g,reduced,nojs,nojs-mobile').split(',');
// Chrome DevTools „Fast 4G“ (front_end/core/sdk/NetworkManager.ts): B/s a ms
const FAST_4G = { offline: false, downloadThroughput: (9e6 / 8) * 0.9, uploadThroughput: (1.5e6 / 8) * 0.9, latency: 60 * 2.75 };
const OUT = join(import.meta.dirname, '..', 'screens', new URL(url).hostname);
mkdirSync(OUT, { recursive: true });
const SEQ = /\/frame-\d+\.(webp|avif|jpe?g)/;
const MAX_MOBILE_MB = 6;

const probeUrl = url + (url.includes('?') ? '&' : '?') + 'probe';
const mobileCtx = () => {
  const d = { ...devices['iPhone 13'] };
  delete d.defaultBrowserType;
  return { ...d, viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, deviceScaleFactor: 2 };
};
const ctxFor = (mode) => ({
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  mobile: mobileCtx(),
  'mobile-4g': mobileCtx(),
  reduced: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' },
  nojs: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, javaScriptEnabled: false },
  'nojs-mobile': { ...mobileCtx(), javaScriptEnabled: false },
}[mode]);
// bez JS v page.evaluate neběží časovače → čekání jen na straně Playwrightu
const scrollTo = async (page, y, ms) => { await page.evaluate((y) => window.scrollTo(0, y), y); await page.waitForTimeout(ms); };
const geo = (page) => page.evaluate(() => {
  const s = document.querySelector('[data-frames]');
  const r = s.getBoundingClientRect();
  const c = s.querySelector('canvas');
  const img = s.querySelector('[data-frames-poster] img');
  const st = window.__motion?.ScrollTrigger.getAll().find((t) => t.trigger === s);
  const low = document.elementFromPoint(innerWidth / 2, innerHeight * 0.85);
  return {
    top: Math.round(r.top + scrollY), bottom: Math.round(r.bottom), vh: innerHeight, max: document.documentElement.scrollHeight - innerHeight,
    on: s.classList.contains('frames-on'), canvas: !!c, ready: !!c?.classList.contains('is-ready'), frame: c?.dataset.frame ?? null,
    count: Number((matchMedia('(max-width: 899.98px)').matches && s.getAttribute('data-frames-src-mobile') && s.getAttribute('data-frames-count-mobile')) || s.getAttribute('data-frames-count') || 60),
    poster: img ? { src: (img.currentSrc || img.src).split('/').slice(-2).join('/'), loaded: img.complete && img.naturalWidth > 0, w: Math.round(img.getBoundingClientRect().width) } : null,
    st: st ? { start: Math.round(st.start), end: Math.round(st.end) } : null,
    lowIsContent: !!(low && !s.contains(low) && !['MAIN', 'BODY', 'HTML'].includes(low.tagName)), lowTag: low?.tagName,
  };
});

const browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11'] });
const result = { url, date: new Date().toISOString(), modes: {} };
const fails = [];
for (const mode of MODES) {
  const ctx = await browser.newContext(ctxFor(mode));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  if (mode === 'mobile-4g') {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', FAST_4G);
  }
  const reqs = []; // { u, step }
  let step = 'load';
  let stepY = 0; // scrollY aktuálního kroku (pro časovou osu načítání)
  const loadedAt = new Map(); // index snímku → scrollY, kdy byl načtený
  page.on('request', (r) => { if (/\/frames\//.test(r.url())) reqs.push({ u: r.url().split('/frames/')[1], step }); });
  page.on('requestfinished', (r) => {
    const m = /\/frame-(\d+)\./.exec(r.url());
    if (m && !loadedAt.has(+m[1] - 1)) loadedAt.set(+m[1] - 1, stepY);
  });
  const sizes = { seq: 0, poster: 0, rest: 0 };
  page.on('requestfinished', async (r) => {
    try {
      const s = await r.sizes();
      const n = s.responseBodySize + s.responseHeadersSize;
      if (SEQ.test(r.url())) sizes.seq += n; else if (/\/frames\/.*poster\./.test(r.url())) sizes.poster += n; else sizes.rest += n;
    } catch {}
  });
  const nojs = mode.startsWith('nojs');
  await page.goto(nojs ? url : probeUrl, { waitUntil: 'load' });
  await page.waitForTimeout(800);
  const g0 = await geo(page);
  const r = { set: null, errors };
  const isMobile = /mobile/.test(mode);
  const seq = () => reqs.filter((x) => SEQ.test(x.u));

  if (mode === 'desktop' || mode === 'mobile' || mode === 'mobile-4g') {
    // scroll po ¼ obrazovky každých 250 ms od 0 do konce efektu: první požadavek a časová osa načítání
    const vh = g0.vh;
    let first = null;
    for (let y = 0; y <= g0.st.end; y += vh / 4) {
      step = Math.round(y);
      stepY = y;
      await scrollTo(page, y, 250);
      if (!first && seq().length) {
        const before = +((g0.top - (y + vh)) / vh).toFixed(2); // obrazovky před vjezdem sekce
        first = { scrollY: Math.round(y), screensBefore: before, vsEntry: +(-before).toFixed(2), vsEffectStart: +(-before - 1).toFixed(2) };
      }
    }
    r.firstRequest = first;
    // časová osa: obrazovky vůči začátku efektu (top top) a vůči vjezdu sekce (= +1); null = až po konci efektu
    const n = g0.count;
    const rel = (y) => (y === undefined ? null : +((y - g0.top) / vh).toFixed(2));
    const both = (v) => (v === null ? { vsEntry: null, vsEffectStart: null } : { vsEntry: +(v + 1).toFixed(2), vsEffectStart: v });
    const keys = Array.from({ length: Math.ceil(n / 8) }, (_, i) => i * 8);
    const allKeys = keys.every((i) => loadedAt.has(i));
    const all = Array.from({ length: n }, (_, i) => i).every((i) => loadedAt.has(i));
    const firstV = rel(loadedAt.get(0));
    const keysV = allKeys ? rel(Math.max(...keys.map((i) => loadedAt.get(i)))) : null;
    const allV = all ? rel(Math.max(...[...loadedAt.values()])) : null;
    r.loadTimeline = {
      pace: '¼ obrazovky / 250 ms (1 obrazovka/s)',
      reference: 'vsEntry = vůči vjezdu sekce do okna (top sekce na spodní hraně okna); vsEffectStart = vůči začátku efektu (top top); obrazovky, záporné = dřív',
      effectEnd: both(rel(g0.st.end)),
      firstFrame: both(firstV),
      every8th: both(keysV),
      wholeSet: both(allV),
      loadedByEffectEnd: `${loadedAt.size} / ${n}`,
    };
    r.notes = [];
    if (firstV === null || firstV > 0) r.notes.push(`1. snímek není načtený na začátku efektu (${firstV ?? 'až po konci efektu'} obr. vůči začátku efektu) → do té doby poster`);
    if (allV === null) r.notes.push(`celá sada není načtená ani na konci efektu (${r.loadTimeline.loadedByEffectEnd})`);
    else if (allV > 0) r.notes.push(`celá sada načtená až ${allV} obr. po začátku efektu (${+(allV + 1).toFixed(2)} po vjezdu sekce); do té doby nejbližší načtený snímek`);
    if (!first) fails.push(`${mode}: žádný požadavek na snímky ani u sekce`);
    else if (first.screensBefore > 1.01) fails.push(`${mode}: snímky se stahují ${first.screensBefore} obrazovky před sekcí (max. 1)`);
    // sada podle zařízení
    const wrong = seq().filter((x) => (isMobile ? /\/desktop\//.test(x.u) : /\/mobile\//.test(x.u)));
    r.set = { requested: seq().length, wrongSet: wrong.length, sample: seq().slice(0, 3).map((x) => x.u) };
    if (wrong.length) fails.push(`${mode}: stahuje i druhou sadu (${wrong.length}×)`);
    if (mode === 'mobile-4g') { if (errors.length) fails.push(`${mode}: chyby ${errors.join(' | ')}`); result.modes[mode] = r; await ctx.close(); continue; } // jen síť a časová osa
    // počkat na načtení sady, pak snímky na 0 / 50 / 100 % efektu
    await page.waitForLoadState('networkidle').catch(() => {});
    const g = await geo(page);
    r.st = g.st; r.count = g.count;
    const hashes = [];
    r.points = [];
    for (const p of [0, 0.5, 1]) {
      await scrollTo(page, g.st.start + (g.st.end - g.st.start) * p, 1300);
      const v = await geo(page);
      const expect = Math.round(p * (g.count - 1));
      const shot = `probe-frames-${mode}-${p * 100}.jpg`;
      const buf = await page.screenshot({ path: join(OUT, shot), type: 'jpeg', quality: 70 });
      hashes.push(createHash('md5').update(buf).digest('hex'));
      r.points.push({ pct: p * 100, frame: v.frame, expect: String(expect), ready: v.ready, shot });
      if (v.frame !== String(expect) || !v.ready) fails.push(`${mode} ${p * 100} %: canvas snímek ${v.frame}, čekám ${expect} (ready ${v.ready})`);
    }
    r.distinctShots = new Set(hashes).size;
    if (r.distinctShots < 3) fails.push(`${mode}: snímky na 0/50/100 % nejsou různé`);
    await scrollTo(page, g.st.end + g.vh / 2, 900);
    const after = await geo(page);
    r.halfPast = { lowIsContent: after.lowIsContent, lowTag: after.lowTag };
    if (!after.lowIsContent) fails.push(`${mode}: ½ obrazovky po konci efektu prázdno (${after.lowTag})`);
    if (mode === 'mobile') {
      // váha po celém scrollu
      for (let y = after.max * 0.5; y <= after.max + 1; y += g.vh) { step = Math.round(y); await scrollTo(page, y, 200); }
      await page.waitForLoadState('networkidle').catch(() => {});
      await page.waitForTimeout(500);
      const kb = (n) => Math.round(n / 1024);
      r.weightKB = { total: kb(sizes.seq + sizes.poster + sizes.rest), sequence: kb(sizes.seq), poster: kb(sizes.poster), rest: kb(sizes.rest) };
      if (sizes.seq + sizes.poster + sizes.rest > MAX_MOBILE_MB * 1024 * 1024) fails.push(`mobil: váha po scrollu ${r.weightKB.total} KB > ${MAX_MOBILE_MB} MB`);
    }
  } else {
    // reduced / bez JS: projet celou stránku, 0 požadavků na sekvenci, canvas nevznikne, poster vidět
    for (let y = 0; y <= g0.max + 1; y += g0.vh / 2) { step = Math.round(y); await scrollTo(page, y, 150); }
    await scrollTo(page, g0.top - g0.vh / 4, 600);
    const v = await geo(page);
    r.sequenceRequests = seq().length; r.canvas = v.canvas; r.on = v.on; r.poster = v.poster;
    if (seq().length) fails.push(`${mode}: ${seq().length} požadavků na snímky sekvence (má být 0)`);
    if (v.canvas || v.on) fails.push(`${mode}: canvas / .frames-on nemá vzniknout`);
    if (!v.poster?.loaded) fails.push(`${mode}: poster není načtený / vidět`);
    if (isMobile && v.poster && !/mobile/.test(v.poster.src)) fails.push(`${mode}: poster není mobilní (${v.poster.src})`);
    await page.screenshot({ path: join(OUT, `probe-frames-${mode}-poster.jpg`), type: 'jpeg', quality: 70 });
  }
  if (errors.length) fails.push(`${mode}: chyby ${errors.join(' | ')}`);
  result.modes[mode] = r;
  await ctx.close();
}
await browser.close();
result.ok = !fails.length;
result.fails = fails;
writeFileSync(join(OUT, 'probe-frames.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify({ ok: result.ok, fails, ...result.modes }, null, 1));
process.exit(result.ok ? 0 : 1);
