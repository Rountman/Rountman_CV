// Ověření vodorovného pásu (data-horizontal, sticky i pin varianta data-horizontal="pin") čísly a snímky.
//
//   node tools/probe-horizontal.mjs [url] [--modes desktop,mobile,reduced] [--sizes 1440x900,1280x800,1680x1050]
//   výchozí url http://localhost:4321/playground (stránka musí běžet: npm run preview)
//
// Desktop (pro každou velikost okna z --sizes; první = výchozí, další = resize za běhu):
//   - délka scény = dráha / (1 − hold) (sticky: výška sekce − výška okna, pin: délka pinu), hold z data-horizontal-hold, výchozí 0.2
//   - konec posunu (1 − hold scény): levá hrana poslední karty ve fokusu (|Δ| ≤ 2 px),
//     počítadlo = rok poslední karty, aktivní poslední karta, progress 1; snímek okna
//   - konec scény a +½ obrazovky: mezi spodkem obsahu sekce a další sekcí žádná mezera (prázdná obrazovka)
//   - dráha se nezmění po načtení všech obrázků (eager + refresh)
// Mobil a reduced motion: bez .h-on, bez výšky z JS, track bez transformace, karty pod sebou.
// Výstup: screens/<host>/probe-horizontal[-<label>].json + snímky; exit 1, když něco neprojde.
import { chromium, devices } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const url = args.find((a) => /^https?:\/\//.test(a)) || 'http://localhost:4321/playground';
const MODES = opt('modes', 'desktop,mobile,reduced').split(',');
const SIZES = opt('sizes', '1440x900,1280x800,1680x1050').split(',').map((s) => s.split('x').map(Number));
const u = new URL(url);
const label = opt('label', u.pathname.replace(/\//g, '') || 'root');
const OUT = join(import.meta.dirname, '..', 'screens', u.hostname);
mkdirSync(OUT, { recursive: true });
const TOL = 2; // px

const probeUrl = url + (url.includes('?') ? '&' : '?') + 'probe';
const ctxFor = (mode) => {
  if (mode === 'mobile') {
    const d = { ...devices['iPhone 13'] };
    delete d.defaultBrowserType;
    return { ...d, viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, deviceScaleFactor: 2 };
  }
  const [w, h] = SIZES[0];
  return { viewport: { width: w, height: h }, deviceScaleFactor: 1, ...(mode === 'reduced' ? { reducedMotion: 'reduce' } : {}) };
};
const wait = (page, ms) => page.evaluate((ms) => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, ms)))), ms);
const scrollTo = async (page, y, ms = 1500) => { await page.evaluate((y) => window.scrollTo(0, y), y); await wait(page, ms); };

/** geometrie všech pásů (i-tý data-horizontal) */
const geo = (page) => page.evaluate(() => [...document.querySelectorAll('[data-horizontal]')].map((sec) => {
  const track = sec.querySelector('[data-horizontal-track]'), win = track.parentElement;
  const cards = [...track.querySelectorAll('[data-horizontal-year]')];
  const st = window.__motion?.ScrollTrigger.getAll().find((t) => t.trigger === sec);
  const focus = win.getBoundingClientRect().left + parseFloat(getComputedStyle(track).paddingLeft);
  const last = cards.at(-1);
  const sticky = sec.querySelector('.h-sticky').getBoundingClientRect();
  const next = (sec.parentElement.classList.contains('pin-spacer') ? sec.parentElement : sec).nextElementSibling;
  const bar = sec.querySelector('[data-horizontal-progress]');
  return {
    id: sec.id,
    on: sec.classList.contains('h-on'),
    pinned: sec.classList.contains('h-pinned'),
    hold: sec.getAttribute('data-horizontal-hold') ? Math.min(0.6, Math.max(0, parseFloat(sec.getAttribute('data-horizontal-hold')))) : 0.2,
    inlineHeight: sec.style.height,
    height: Math.round(sec.getBoundingClientRect().height),
    st: st ? { start: Math.round(st.start), end: Math.round(st.end) } : null,
    trackTransform: getComputedStyle(track).transform,
    lastMinusFocus: +(last.getBoundingClientRect().left - focus).toFixed(1),
    // dráha při x 0 (aktuální posun tracku odečtený)
    dist: +(last.getBoundingClientRect().left - new DOMMatrixReadOnly(getComputedStyle(track).transform === 'none' ? undefined : getComputedStyle(track).transform).m41 - focus).toFixed(1),
    lastYear: last.dataset.horizontalYear,
    counter: sec.querySelector('[data-horizontal-counter]')?.textContent,
    activeYear: cards.find((c) => c.classList.contains('is-active'))?.dataset.horizontalYear ?? null,
    bar: bar ? new DOMMatrixReadOnly(getComputedStyle(bar).transform === 'none' ? undefined : getComputedStyle(bar).transform).a : null,
    stickyTop: Math.round(sticky.top), stickyBottom: Math.round(sticky.bottom),
    nextTop: next ? Math.round(next.getBoundingClientRect().top) : null,
    stacked: cards.every((c, i) => i === 0 || c.getBoundingClientRect().top >= cards[i - 1].getBoundingClientRect().bottom - 1),
    vh: innerHeight,
  };
}));

const browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11'] });
const result = { url, date: new Date().toISOString(), modes: {} };
const fails = [];

for (const mode of MODES) {
  const ctx = await browser.newContext(ctxFor(mode));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(probeUrl, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await wait(page, 500);
  const r = { sizes: [], errors };

  if (mode === 'desktop') {
    // dráha před a po načtení všech obrázků (lazy → eager), po refresh
    const before = await geo(page);
    await page.evaluate(async () => {
      const imgs = [...document.querySelectorAll('[data-horizontal] img')];
      imgs.forEach((i) => { i.loading = 'eager'; });
      await Promise.all(imgs.map((i) => (i.complete ? null : new Promise((res) => { i.onload = i.onerror = res; }))));
      window.__motion.ScrollTrigger.refresh();
    });
    await wait(page, 300);
    const after = await geo(page);
    r.images = before.map((b, i) => ({ id: b.id, heightBefore: b.height, heightAfter: after[i].height, stBefore: b.st, stAfter: after[i].st }));
    r.images.forEach((x) => { if (Math.abs(x.heightBefore - x.heightAfter) > 1 || Math.abs((x.stBefore?.end ?? 0) - (x.stAfter?.end ?? 0)) > 1) fails.push(`${mode}: dráha #${x.id} se po načtení obrázků změnila (${x.heightBefore} → ${x.heightAfter})`); });

    for (const [si, [w, h]] of SIZES.entries()) {
      if (si > 0) { await page.setViewportSize({ width: w, height: h }); await wait(page, 1500); }
      const g0 = await geo(page);
      const size = { size: `${w}x${h}`, sections: [] };
      for (const [i, s] of g0.entries()) {
        if (!s.on || !s.st) { fails.push(`${mode} ${w}x${h}: #${s.id} nemá .h-on / ScrollTrigger`); continue; }
        const moveEnd = s.st.start + (s.st.end - s.st.start) * (1 - s.hold);
        // délka scény podle vzorce: dráha / (1 − hold)
        const sceneLen = s.pinned ? s.st.end - s.st.start : s.height - h;
        const expectLen = s.dist / (1 - s.hold);
        const lenOk = Math.abs(sceneLen - expectLen) <= 2;
        if (!lenOk) fails.push(`${mode} ${w}x${h} #${s.id}: délka scény ${sceneLen} px, čekám dráha ${s.dist} / (1 − ${s.hold}) = ${expectLen.toFixed(1)} px`);
        // těsně po konci posunu (+ 2 px), počkat na scrub 0.6
        await scrollTo(page, moveEnd + 2);
        const end = (await geo(page))[i];
        const shot = `probe-horizontal-${label}-${s.id}-${w}x${h}-end.jpg`;
        await page.screenshot({ path: join(OUT, shot), type: 'jpeg', quality: 75 });
        // konec scény a půl obrazovky za ním: žádná mezera mezi obsahem sekce a další sekcí
        await scrollTo(page, s.st.end, 900);
        const atEnd = (await geo(page))[i];
        await scrollTo(page, s.st.end + h / 2, 900);
        const past = (await geo(page))[i];
        const shotPast = `probe-horizontal-${label}-${s.id}-${w}x${h}-after.jpg`;
        await page.screenshot({ path: join(OUT, shotPast), type: 'jpeg', quality: 75 });
        const gap = past.nextTop === null ? 0 : past.nextTop - past.stickyBottom;
        const ok = Math.abs(end.lastMinusFocus) <= TOL && end.counter === end.lastYear && end.activeYear === end.lastYear
          && end.bar > 0.99 && atEnd.stickyTop <= 1 && atEnd.stickyBottom >= h - 1 && gap <= 1;
        size.sections.push({
          id: s.id, pinned: s.pinned, hold: s.hold, dist: s.dist, sceneLen, expectLen: +expectLen.toFixed(1), lenOk, height: s.height, st: s.st, moveEndScroll: Math.round(moveEnd),
          end: { lastMinusFocus: end.lastMinusFocus, counter: end.counter, lastYear: end.lastYear, active: end.activeYear, bar: end.bar, shot },
          atSceneEnd: { stickyTop: atEnd.stickyTop, stickyBottom: atEnd.stickyBottom, vh: h },
          halfScreenPast: { stickyBottom: past.stickyBottom, nextTop: past.nextTop, gap, shot: shotPast },
          ok,
        });
        if (!ok) fails.push(`${mode} ${w}x${h} #${s.id}: konec posunu Δ ${end.lastMinusFocus} px, počítadlo ${end.counter}/${end.lastYear}, aktivní ${end.activeYear}, bar ${end.bar}, konec scény ${atEnd.stickyTop}–${atEnd.stickyBottom}, mezera ${gap}`);
      }
      r.sizes.push(size);
    }
  } else {
    const g = await geo(page);
    r.sections = g.map(({ id, on, inlineHeight, trackTransform, stacked }) => ({ id, on, inlineHeight, trackTransform, stacked }));
    g.forEach((s) => {
      if (s.on || s.inlineHeight || (s.trackTransform !== 'none' && s.trackTransform !== 'matrix(1, 0, 0, 1, 0, 0)') || !s.stacked)
        fails.push(`${mode}: #${s.id} má být pod sebou bez sticky a posunu (${JSON.stringify(s)})`);
    });
  }
  if (errors.length) fails.push(`${mode}: chyby na stránce ${errors.join(' | ')}`);
  result.modes[mode] = r;
  await ctx.close();
}
await browser.close();
result.ok = !fails.length;
result.fails = fails;
writeFileSync(join(OUT, `probe-horizontal-${label}.json`), JSON.stringify(result, null, 2));
console.log(JSON.stringify({
  ok: result.ok, fails,
  images: result.modes.desktop?.images,
  desktop: result.modes.desktop?.sizes.map((s) => ({ size: s.size, sections: s.sections.map((x) => ({ id: x.id, pinned: x.pinned, hold: x.hold, dist: x.dist, sceneLen: x.sceneLen, expectLen: x.expectLen, height: x.height, st: x.st, end: x.end, gap: x.halfScreenPast.gap, sceneEnd: x.atSceneEnd, ok: x.ok })) })),
  mobile: result.modes.mobile?.sections, reduced: result.modes.reduced?.sections,
}, null, 1));
process.exit(result.ok ? 0 : 1);
