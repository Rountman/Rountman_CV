// Ověření data-depth-scenes (sticky) čísly a snímky.
//
//   node tools/probe-scenes.mjs [url] [--modes desktop,mobile,reduced]
//   výchozí url http://localhost:4321/playground (stránka musí běžet: npm run preview)
//
// Desktop:
//   - výška rodiče = 0,7 × n × 80svh + 100svh, ScrollTrigger 'top top' → 'bottom bottom' (délka 0,7 × n × 80svh)
//   - ve středu držení každé scény (0,7 L × i + 0,5 L): scéna ostrá (blur 0, opacity 1, scale 1), celá v okně,
//     ostatní scény neviditelné, počítadlo „0i / 0n“; snímky → screens/<host>/probe-scenes-*.jpg
//   - při vjezdu sekce (horní hrana na ½ okna a na 0) je vidět první scéna (žádná prázdná sticky obrazovka)
//   - konec efektu: poslední scéna opacity 1; ½ obrazovky po konci: poslední scéna ještě vidět nahoře
//     a dolní polovina okna patří další sekci (žádná prázdná obrazovka)
// Mobil: bez .depth-on, scény pod sebou; po doscrollování ke scéně opacity 1, y 0, bez bluru.
// Reduced motion: bez .depth-on, scény pod sebou, opacity 1.
// Výstup: screens/<host>/probe-scenes.json; exit 1, když něco neprojde.
import { chromium, devices } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const url = args.find((a) => /^https?:\/\//.test(a)) || 'http://localhost:4321/playground';
const MODES = opt('modes', 'desktop,mobile,reduced').split(',');
const OUT = join(import.meta.dirname, '..', 'screens', new URL(url).hostname);
mkdirSync(OUT, { recursive: true });
const L = 80; // svh, dráha jedné scény (SCENES.length v effects.ts)

const probeUrl = url + (url.includes('?') ? '&' : '?') + 'probe';
const ctxFor = (mode) => {
  if (mode === 'mobile') {
    const d = { ...devices['iPhone 13'] };
    delete d.defaultBrowserType;
    return { ...d, viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, deviceScaleFactor: 2 };
  }
  return { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, ...(mode === 'reduced' ? { reducedMotion: 'reduce' } : {}) };
};
const wait = (page, ms) => page.evaluate((ms) => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, ms)))), ms);
const scrollTo = async (page, y, ms = 1500) => { await page.evaluate((y) => window.scrollTo(0, y), y); await wait(page, ms); };

const read = (page) => page.evaluate(() => {
  const sec = document.querySelector('[data-depth-scenes]');
  const st = window.__motion?.ScrollTrigger.getAll().find((t) => t.trigger === sec && !t.vars.once);
  const scenes = [...sec.querySelectorAll('[data-depth-scenes-item]')].map((s) => {
    const cs = getComputedStyle(s);
    const m = new DOMMatrixReadOnly(cs.transform === 'none' ? undefined : cs.transform);
    const r = s.getBoundingClientRect();
    const blur = /blur\(([\d.]+)px\)/.exec(cs.filter);
    // text scény (nadpis + odstavec): opravdový obsah, ne celá absolutní plocha
    const inner = [...s.children].map((c) => c.getBoundingClientRect());
    const top = Math.min(...inner.map((x) => x.top)), bottom = Math.max(...inner.map((x) => x.bottom));
    return { opacity: +(+cs.opacity).toFixed(3), visibility: cs.visibility, scale: +Math.hypot(m.a, m.b).toFixed(3), y: +m.m42.toFixed(1), blur: blur ? +(+blur[1]).toFixed(2) : 0, textTop: Math.round(top), textBottom: Math.round(bottom), top: Math.round(r.top) };
  });
  // plocha pod sekcí (když už odjíždí): musí patřit obsahu, ne prázdné stránce
  const sb = sec.getBoundingClientRect().bottom;
  const after = sb < innerHeight - 4 ? document.elementFromPoint(innerWidth / 2, (sb + innerHeight) / 2) : null;
  return {
    on: sec.classList.contains('depth-on'), height: Math.round(sec.getBoundingClientRect().height), secTop: Math.round(sec.getBoundingClientRect().top + scrollY),
    secBottom: Math.round(sec.getBoundingClientRect().bottom), vh: innerHeight,
    st: st ? { start: Math.round(st.start), end: Math.round(st.end) } : null,
    counter: sec.querySelector('[data-depth-scenes-counter]')?.textContent, scenes,
    lowerInNext: after === null ? null : !!(!sec.contains(after) && !['MAIN', 'BODY', 'HTML'].includes(after.tagName)), lowerTag: after?.tagName,
    maxScroll: document.documentElement.scrollHeight - innerHeight, scrollY: Math.round(scrollY),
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
  await page.goto(probeUrl, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await wait(page, 600);
  const r0 = await read(page);
  const n = r0.scenes.length;
  const pad = (x) => String(x).padStart(2, '0');
  const r = { n };
  if (mode === 'desktop') {
    const vh = r0.vh;
    const expectH = ((0.7 * n * L + 100) * vh) / 100;
    r.height = r0.height; r.expectHeight = Math.round(expectH); r.st = r0.st;
    if (!r0.on || !r0.st) fails.push('desktop: chybí .depth-on / ScrollTrigger');
    if (Math.abs(r0.height - expectH) > 2) fails.push(`desktop: výška rodiče ${r0.height} px, čekám ${expectH} px`);
    if (r0.st && Math.abs(r0.st.end - r0.st.start - (0.7 * n * L * vh) / 100) > 2) fails.push(`desktop: délka ScrollTriggeru ${r0.st.end - r0.st.start}`);
    // vjezd sekce
    r.entry = [];
    for (const [lbl, y] of [['top na ½ okna', r0.secTop - vh / 2], ['top na 0', r0.secTop]]) {
      await scrollTo(page, y, 900);
      const v = await read(page);
      r.entry.push({ at: lbl, first: v.scenes[0] });
      if (v.scenes[0].opacity < 0.99) fails.push(`desktop vjezd (${lbl}): první scéna není vidět (opacity ${v.scenes[0].opacity})`);
    }
    // střed držení každé scény
    r.holds = [];
    for (let i = 0; i < n; i++) {
      const t = 0.7 * L * i + 0.5 * L; // svh
      await scrollTo(page, r0.st.start + (t * vh) / 100);
      const v = await read(page);
      const s = v.scenes[i];
      const others = v.scenes.filter((_, k) => k !== i).map((x) => x.opacity);
      const shot = `probe-scenes-desktop-${i + 1}.jpg`;
      await page.screenshot({ path: join(OUT, shot), type: 'jpeg', quality: 70 });
      const ok = s.opacity >= 0.99 && s.blur <= 0.05 && Math.abs(s.scale - 1) <= 0.01 && s.textTop >= 0 && s.textBottom <= vh
        && others.every((o) => o <= 0.01) && v.counter === `${pad(i + 1)} / ${pad(n)}`;
      r.holds.push({ scene: i + 1, ...s, others, counter: v.counter, ok, shot });
      if (!ok) fails.push(`desktop scéna ${i + 1} v držení: ${JSON.stringify(s)}, ostatní ${others}, počítadlo ${v.counter}`);
    }
    // konec efektu a ½ obrazovky po něm
    await scrollTo(page, r0.st.end);
    const atEnd = await read(page);
    await scrollTo(page, r0.st.end + vh / 2, 900); // u konce stránky prohlížeč scroll omezí (maxScroll)
    const past = await read(page);
    await page.screenshot({ path: join(OUT, 'probe-scenes-desktop-after.jpg'), type: 'jpeg', quality: 70 });
    const last = past.scenes[n - 1];
    const lastVisible = last.opacity >= 0.99 && last.textBottom > 0 && last.textTop < vh;
    r.end = { lastAtEnd: atEnd.scenes[n - 1].opacity, counterAtEnd: atEnd.counter, halfPast: { scrolled: past.scrollY - r0.st.end, pageEnd: past.scrollY >= past.maxScroll - 1, lastOpacity: last.opacity, lastTextTop: last.textTop, lastTextBottom: last.textBottom, secBottom: past.secBottom, belowSection: past.lowerTag ?? null, belowIsContent: past.lowerInNext } };
    if (atEnd.scenes[n - 1].opacity < 0.99) fails.push('desktop: poslední scéna na konci efektu není vidět');
    if (!lastVisible || past.lowerInNext === false) fails.push(`desktop: ½ obrazovky po konci: ${JSON.stringify(r.end.halfPast)}`);
  } else {
    r.on = r0.on;
    if (r0.on) fails.push(`${mode}: .depth-on nemá být`);
    r.scenes = [];
    for (let i = 0; i < n; i++) {
      await page.evaluate((i) => document.querySelectorAll('[data-depth-scenes] [data-depth-scenes-item]')[i].scrollIntoView({ block: 'center' }), i);
      await wait(page, 900);
      const s = (await read(page)).scenes[i];
      r.scenes.push(s);
      if (s.opacity < 0.99 || Math.abs(s.y) > 0.5 || s.blur) fails.push(`${mode} scéna ${i + 1}: ${JSON.stringify(s)}`);
    }
    const tops = r.scenes.map((s) => s.top);
    const stacked = (await page.evaluate(() => {
      const ss = [...document.querySelectorAll('[data-depth-scenes] [data-depth-scenes-item]')].map((s) => s.getBoundingClientRect());
      return ss.every((s, i) => i === 0 || s.top >= ss[i - 1].bottom - 1);
    }));
    r.stacked = stacked;
    if (!stacked) fails.push(`${mode}: scény nejsou pod sebou (${tops})`);
    if (mode === 'mobile') await page.screenshot({ path: join(OUT, 'probe-scenes-mobile.jpg'), type: 'jpeg', quality: 70 });
  }
  r.errors = errors;
  if (errors.length) fails.push(`${mode}: chyby ${errors.join(' | ')}`);
  result.modes[mode] = r;
  await ctx.close();
}
await browser.close();
result.ok = !fails.length;
result.fails = fails;
writeFileSync(join(OUT, 'probe-scenes.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify({ ok: result.ok, fails, desktop: result.modes.desktop && { height: result.modes.desktop.height, expectHeight: result.modes.desktop.expectHeight, st: result.modes.desktop.st, entry: result.modes.desktop.entry.map((e) => `${e.at}: opacity ${e.first.opacity}`), holds: result.modes.desktop.holds.map((h) => `${h.scene}: op ${h.opacity} blur ${h.blur} scale ${h.scale} text ${h.textTop}–${h.textBottom} ostatní ${h.others} ${h.counter}`), end: result.modes.desktop.end }, mobile: result.modes.mobile?.scenes?.map((s) => `op ${s.opacity} y ${s.y}`), reduced: result.modes.reduced?.scenes?.map((s) => `op ${s.opacity}`) }, null, 1));
process.exit(result.ok ? 0 : 1);
