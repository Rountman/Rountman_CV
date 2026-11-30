// Ověření klidného režimu = přepínač „Bez animací“ (scripts/calm.ts, volitelný přepínač v hlavičce s <Base calm>,
// registr motion/index.ts, core). Web bez přepínače: přepínač není, uložený stav se ignoruje, systémový reduce funguje.
//
//   node tools/probe-calm.mjs [--base http://localhost:4321] [--pages /,/kontakt]   (bez --pages stránky starteru)
//
// /playground (desktop 1440×900 a mobil 390×844), /playground-rest a /playground-pin (desktop), ?probe:
//   - stránka odscrollovaná na 40 % délky, 3× zapnout / vypnout tlačítkem [data-calm-toggle]
//   - po každém přepnutí: sekce nejblíž horní hraně okna má stejný odstup od horní hrany ± 10 px
//   - klidný režim: <html data-motion="calm">, aria-pressed="true", bez třídy motion, žádný pin-spacer,
//     /playground a /playground-rest kratší (pin: pás pod sebou je delší než pin, jen zapsat);
//     stránka kratší (zapíše délku)
//   - po vypnutí: počet ScrollTriggerů, pin-spacerů a délka stránky = na začátku, začátky triggerů = na začátku
//     (± 1 px), všechny inicializace OK
//   - obnovení stránky v klidném režimu: data-motion="calm" už z inline skriptu, bez třídy motion
// /playground-core: zapnutí = jen poster (posterOnly 'calm', no-gl), vypnutí = 3D znovu (nový canvas, kreslí)
// Systémový reduce: tlačítko aria-pressed="true", disabled, title + aria-describedby s vysvětlením.
// Bez JS: tlačítko skryté (hidden), slot CTA v hlavičce zůstává. Tlačítko ≥ 44×44 px, viditelný fokus (Tab).
// Výstup: screens/localhost/probe-calm.json; exit 1, když něco neprojde. 0 chyb v konzoli všude.
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const BASE = args[args.indexOf('--base') + 1] && args.includes('--base') ? args[args.indexOf('--base') + 1] : 'http://localhost:4321';
const OUT = join(import.meta.dirname, '..', 'screens', 'localhost');
const VIEW = {
  desktop: { viewport: { width: 1440, height: 900 } },
  mobile: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
};
const fails = [];
const fail = (m) => { fails.push(m); console.log('  FAIL', m); };
const result = { date: new Date().toISOString(), pages: {} };
const browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11'] });

async function open(path, mode, ctxOpts = {}) {
  const ctx = await browser.newContext({ ...VIEW[mode], ...ctxOpts });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
  await page.goto(`${BASE}${path}${ctxOpts.javaScriptEnabled === false ? '' : '?probe'}`, { waitUntil: 'load' });
  if (ctxOpts.javaScriptEnabled !== false) await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1500);
  return { ctx, page, errors };
}
const state = (page) => page.evaluate(() => {
  const m = window.__motion;
  return {
    triggers: m.ScrollTrigger.getAll().length,
    pinSpacers: document.querySelectorAll('.pin-spacer').length,
    starts: m.ScrollTrigger.getAll().map((t) => Math.round(t.start)).sort((a, b) => a - b),
    height: document.documentElement.scrollHeight,
    vh: innerHeight,
    calm: document.documentElement.dataset.motion === 'calm',
    motionClass: document.documentElement.classList.contains('motion'),
    pressed: document.querySelector('[data-calm-toggle]')?.getAttribute('aria-pressed'),
    initsOk: m.inits.every((i) => i.ok),
  };
});
// sekce nejblíž horní hraně okna (pin-spacer se při revertu odstraní → měří se sekce uvnitř); označí se atributem
const nearest = (page) => page.evaluate(() => {
  let best = null;
  document.querySelector('[data-probe-near]')?.removeAttribute('data-probe-near');
  for (const child of document.querySelectorAll('main > *')) {
    const el = child.classList.contains('pin-spacer') ? child.firstElementChild : child;
    const top = el.getBoundingClientRect().top;
    if (!best || Math.abs(top) < Math.abs(best.top)) best = { el, top, id: el.id || el.className.split(' ')[0] };
  }
  best.el.setAttribute('data-probe-near', '');
  return { top: best.top, id: best.id };
});
const topOf = (page) => page.evaluate(() => document.querySelector('[data-probe-near]').getBoundingClientRect().top);
/** stránky, kde klidný režim musí zkrátit stránku (pin: pás pod sebou je delší než pin → jen zapsat) */
const MUST_SHORTEN = ['/playground', '/playground-rest'];

// --pages /,/kontakt = web (desktop + mobil na každé stránce); bez něj stránky starteru
const PAGES_ARG = args.includes('--pages') ? args[args.indexOf('--pages') + 1].split(',') : null;
const CYCLE_PAGES = PAGES_ARG ? PAGES_ARG.flatMap((p) => [[p, 'desktop'], [p, 'mobile']]) : [['/playground', 'desktop'], ['/playground', 'mobile'], ['/playground-rest', 'desktop'], ['/playground-pin', 'desktop']];
const FIRST = PAGES_ARG ? PAGES_ARG[0] : '/playground';

// web bez přepínače „Bez animací“ (výchozí, <Base> bez calm): přepínač ve stránce není, uložený stav
// localStorage motion=calm se ignoruje (animace běží), systémové omezení pohybu animace vypne. Pak konec.
if (PAGES_ARG) {
  const probe = await open(PAGES_ARG[0], 'desktop');
  const hasToggle = await probe.page.evaluate(() => !!document.querySelector('[data-calm-toggle]'));
  await probe.ctx.close();
  if (!hasToggle) {
    console.log('\nbez přepínače „Bez animací“ (Base bez calm)');
    for (const path of PAGES_ARG) {
      for (const mode of ['desktop', 'mobile']) {
        const key = `${path} ${mode}`;
        const ctx = await browser.newContext({ ...VIEW[mode] });
        await ctx.addInitScript(() => { try { localStorage.setItem('motion', 'calm'); } catch {} });
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
        await page.goto(`${BASE}${path}?probe`, { waitUntil: 'load' });
        await page.waitForTimeout(1500);
        const s = await page.evaluate(() => ({ toggle: !!document.querySelector('[data-calm-toggle]'), calm: document.documentElement.dataset.motion === 'calm', motion: document.documentElement.classList.contains('motion') }));
        await ctx.close();
        const rctx = await browser.newContext({ ...VIEW[mode], reducedMotion: 'reduce' });
        const rp = await rctx.newPage();
        await rp.goto(`${BASE}${path}`, { waitUntil: 'load' });
        const reduceMotion = await rp.evaluate(() => document.documentElement.classList.contains('motion'));
        await rctx.close();
        result.pages[key] = { ...s, reduceMotion, errors };
        console.log(`  ${key.padEnd(18)} přepínač ${s.toggle} | uložené calm → data-motion ${s.calm}, motion ${s.motion} | systémový reduce → motion ${reduceMotion}`);
        if (s.toggle) fail(`${key}: přepínač je ve stránce, ale první stránka ho neměla`);
        if (s.calm || !s.motion) fail(`${key}: uložený stav calm se použil i bez přepínače (data-motion ${s.calm}, motion ${s.motion})`);
        if (reduceMotion) fail(`${key}: systémové omezení pohybu nevypnulo animace (třída motion)`);
        if (errors.length) fail(`${key}: chyby v konzoli: ${errors.join(' | ')}`);
      }
    }
    result.noToggle = true;
    result.fails = fails;
    writeFileSync(join(OUT, 'probe-calm.json'), JSON.stringify(result, null, 2));
    await browser.close();
    console.log(fails.length ? `\nFAIL (${fails.length})` : '\nOK');
    process.exit(fails.length ? 1 : 0);
  }
}

for (const [path, mode] of CYCLE_PAGES) {
  const key = `${path} ${mode}`;
  console.log(`\n${key}`);
  const { ctx, page, errors } = await open(path, mode);
  const s0 = await state(page);
  const r = { start: { triggers: s0.triggers, pinSpacers: s0.pinSpacers, height: s0.height, screens: +(s0.height / s0.vh).toFixed(2) }, cycles: [] };
  await page.evaluate((y) => window.scrollTo(0, y), Math.round(s0.height * 0.4));
  await page.waitForTimeout(1200);
  for (let k = 1; k <= 3; k++) {
    const cyc = {};
    for (const phase of ['on', 'off']) {
      const a = await nearest(page);
      await page.click('[data-calm-toggle]');
      await page.waitForTimeout(phase === 'on' ? 1200 : 2000);
      const s = await state(page);
      const drift = Math.round((await topOf(page)) - a.top);
      cyc[phase] = { triggers: s.triggers, pinSpacers: s.pinSpacers, height: s.height, screens: +(s.height / s.vh).toFixed(2), section: a.id, drift, calm: s.calm, pressed: s.pressed, motionClass: s.motionClass };
      if (Math.abs(drift) > 10) fail(`${key} cyklus ${k} ${phase}: sekce ${a.id} se posunula o ${drift} px (± 10)`);
      if (phase === 'on') {
        if (!s.calm || s.pressed !== 'true' || s.motionClass) fail(`${key} cyklus ${k}: klidný režim nezapnutý správně (calm ${s.calm}, aria-pressed ${s.pressed}, motion ${s.motionClass})`);
        if (s.pinSpacers !== 0) fail(`${key} cyklus ${k}: v klidném režimu ${s.pinSpacers} pin-spacerů`);
        if (!(s.height < s0.height) && MUST_SHORTEN.includes(path)) fail(`${key} cyklus ${k}: stránka v klidném režimu není kratší (${s.height} vs ${s0.height})`);
      } else {
        if (s.calm || s.pressed !== 'false' || !s.motionClass) fail(`${key} cyklus ${k}: po vypnutí stav (calm ${s.calm}, aria-pressed ${s.pressed}, motion ${s.motionClass})`);
        if (s.triggers !== s0.triggers || s.pinSpacers !== s0.pinSpacers) fail(`${key} cyklus ${k}: triggery ${s.triggers} / pin-spacery ${s.pinSpacers} ≠ začátek ${s0.triggers} / ${s0.pinSpacers}`);
        if (Math.abs(s.height - s0.height) > 2) fail(`${key} cyklus ${k}: délka ${s.height} ≠ začátek ${s0.height}`);
        const maxD = s.starts.length === s0.starts.length ? Math.max(0, ...s.starts.map((v, i) => Math.abs(v - s0.starts[i]))) : Infinity;
        cyc.off.startsMaxDiff = maxD;
        if (maxD > 1) fail(`${key} cyklus ${k}: začátky triggerů se liší o ${maxD} px (${s.starts.map((v, i) => v !== s0.starts[i] ? `#${i} ${s0.starts[i]} → ${v}` : '').filter(Boolean).join(', ')})`);
        if (!s.initsOk) fail(`${key} cyklus ${k}: některá inicializace selhala`);
      }
    }
    r.cycles.push(cyc);
    console.log(`  cyklus ${k}: klid ${cyc.on.triggers} trig / ${cyc.on.pinSpacers} pin / ${cyc.on.screens} obr. (posun ${cyc.on.drift} px, ${cyc.on.section}) | zpět ${cyc.off.triggers} trig / ${cyc.off.pinSpacers} pin / ${cyc.off.screens} obr., začátky ± ${cyc.off.startsMaxDiff} px (posun ${cyc.off.drift} px)`);
  }
  console.log(`  začátek: ${s0.triggers} trig / ${s0.pinSpacers} pin / ${r.start.screens} obr.`);
  // obnovení v klidném režimu
  await page.click('[data-calm-toggle]');
  await page.waitForTimeout(800);
  await page.reload({ waitUntil: 'domcontentloaded' });
  const early = await page.evaluate(() => ({ calm: document.documentElement.dataset.motion === 'calm', motion: document.documentElement.classList.contains('motion') }));
  await page.waitForTimeout(1500);
  r.reload = { ...early, triggers: (await state(page)).triggers };
  console.log(`  obnovení v klidném režimu: data-motion calm ${early.calm}, třída motion ${early.motion}, triggery ${r.reload.triggers}`);
  if (!early.calm || early.motion) fail(`${key}: po obnovení stránky klidný režim nenaběhl z inline skriptu`);
  r.errors = errors;
  if (errors.length) fail(`${key}: chyby v konzoli: ${errors.join(' | ')}`);
  result.pages[key] = r;
  await ctx.close();
}

// core: poster ↔ 3D (jen když se měří stránka s 3D jádrem)
if (!PAGES_ARG || PAGES_ARG.includes('/playground-core')) {
  console.log('\n/playground-core desktop');
  const { ctx, page, errors } = await open('/playground-core', 'desktop');
  const live0 = await page.waitForFunction(() => window.__core?.state?.live, null, { timeout: 20000 }).then(() => true, () => false);
  const r = { live0, cycles: [] };
  for (let k = 1; k <= 2; k++) {
    await page.click('[data-calm-toggle]');
    await page.waitForTimeout(800);
    const on = await page.evaluate(() => ({ posterOnly: window.__core.state.posterOnly, noGl: document.documentElement.classList.contains('no-gl'), live: document.documentElement.classList.contains('core-live') }));
    await page.click('[data-calm-toggle]');
    const back = await page.waitForFunction(() => window.__core?.state?.live, null, { timeout: 20000 }).then(() => true, () => false);
    await page.evaluate(() => window.scrollBy(0, 200));
    await page.waitForTimeout(800);
    const info = back ? await page.evaluate(() => window.__core.info()) : null;
    r.cycles.push({ on, back, frames: info?.frames ?? 0, canvases: await page.locator('canvas').count() });
    console.log(`  cyklus ${k}: klid posterOnly ${on.posterOnly}, no-gl ${on.noGl}, core-live ${on.live} | zpět 3D ${back}, snímků ${info?.frames ?? 0}, canvasů ${r.cycles.at(-1).canvases}`);
    if (on.posterOnly !== 'calm' || !on.noGl || on.live) fail(`core cyklus ${k}: klidný režim nenechal jen poster`);
    if (!back || !(info?.frames > 0)) fail(`core cyklus ${k}: po vypnutí 3D nenaběhlo`);
    if (r.cycles.at(-1).canvases !== 1) fail(`core cyklus ${k}: ${r.cycles.at(-1).canvases} canvasů (čeká se 1)`);
  }
  r.errors = errors;
  if (errors.length) fail(`core: chyby v konzoli: ${errors.join(' | ')}`);
  result.pages['/playground-core desktop'] = r;
  await ctx.close();
}

// systémový reduce, bez JS, velikost a fokus
{
  console.log('\ntlačítko');
  const { ctx, page, errors } = await open(FIRST, 'desktop', { reducedMotion: 'reduce' });
  const sys = await page.evaluate(() => {
    const b = document.querySelector('[data-calm-toggle]');
    const d = document.getElementById(b.getAttribute('aria-describedby') || '');
    return { pressed: b.getAttribute('aria-pressed'), disabled: b.disabled, title: b.title, desc: d?.textContent ?? null, hidden: b.hidden };
  });
  console.log(`  systémový reduce: aria-pressed ${sys.pressed}, disabled ${sys.disabled}, popis „${sys.desc}“`);
  if (sys.pressed !== 'true' || !sys.disabled || !sys.title || !sys.desc) fail('systémový reduce: tlačítko není zapnuté + neaktivní s vysvětlením');
  if (errors.length) fail(`systémový reduce: chyby v konzoli: ${errors.join(' | ')}`);
  result.system = sys;
  await ctx.close();

  const nojs = await open(FIRST, 'mobile', { javaScriptEnabled: false });
  const nj = await nojs.page.evaluate(() => {
    const b = document.querySelector('[data-calm-toggle]');
    return { hidden: b.hidden, display: getComputedStyle(b).display, cta: !!document.querySelector('.site-header-cta') };
  });
  console.log(`  bez JS: hidden ${nj.hidden}, display ${nj.display}, slot CTA ${nj.cta}`);
  if (!nj.hidden || nj.display !== 'none' || !nj.cta) fail('bez JS: tlačítko má být skryté a slot CTA přítomný');
  result.nojs = nj;
  await nojs.ctx.close();

  for (const mode of ['desktop', 'mobile']) {
    const o = await open(FIRST, mode);
    const box = await o.page.locator('[data-calm-toggle]').boundingBox();
    // fokus klávesnicí: Tab, dokud fokus není na tlačítku (max. 40×)
    let focused = false;
    for (let i = 0; i < 40 && !focused; i++) {
      await o.page.keyboard.press('Tab');
      focused = await o.page.evaluate(() => document.activeElement?.hasAttribute('data-calm-toggle'));
    }
    const ring = await o.page.evaluate(() => { const cs = getComputedStyle(document.activeElement); return { style: cs.outlineStyle, width: cs.outlineWidth, fv: document.activeElement.matches(':focus-visible') }; });
    result[`button ${mode}`] = { w: Math.round(box.width), h: Math.round(box.height), focused, ring };
    console.log(`  ${mode}: ${Math.round(box.width)}×${Math.round(box.height)} px | fokus Tab ${focused}, :focus-visible ${ring.fv}, outline ${ring.style} ${ring.width}`);
    if (box.width < 44 || box.height < 44) fail(`${mode}: tlačítko ${box.width}×${box.height} < 44×44`);
    if (!focused || !ring.fv || ring.style === 'none' || parseFloat(ring.width) < 2) fail(`${mode}: fokus tlačítka není viditelný`);
    await o.ctx.close();
  }
}

await browser.close();
result.fails = fails;
writeFileSync(join(OUT, 'probe-calm.json'), JSON.stringify(result, null, 2));
console.log(fails.length ? `\nFAIL (${fails.length})` : '\nOK');
process.exit(fails.length ? 1 : 0);
