// Ověření 3D jádra (src/scripts/core/*, fixture /playground-core).
//
//   node tools/probe-core.mjs [url] [--modes desktop,mobile] [--skip-fallbacks] [--skip-overlap]
//
// Morph a materiály (desktop 1440×900 s DPR 2,5 a mobil 390×844 s DPR 3, ?probe):
//   - všechny tvary na stejné mřížce: počet vrcholů stejný na každé kotvě i v půli přechodu, žádné NaN
//   - přechody mezi kotvami s různým tvarem (sphere → superellipsoid → rounded-box → …): v půli okna m je
//     morph mezi 0.05 a 0.95, na kotvě 0; snímek v půli přechodu (screens/localhost/probe-core-*.jpg)
//   - materiál kotvy: chrome = metalness ~1, matte = roughness ≥ 0.7, glass = transmission > 0 jen na desktopu
//   - mobil: transmission 0 na všech kotvách a méně textur než desktop (žádný transmission render target)
//   - typ materiálu: fixture (glass + chrome + matte) = MeshPhysicalMaterial; stejná stránka jen s předvolbou metal
//     (HTML upravené přes page.route) = MeshStandardMaterial, metalness / roughness / barvy světel podle CORE.materials.metal
// Načítání a kreslení (b5):
//   - chunk scény (three.js) se začne stahovat až po LCP; 1. snímek → třída core-live
//   - kreslí jen při změně: 0 snímků za 2 s bez scrollu; skrytý tab: 0 snímků i při scrollu, po návratu kreslí
//   - DPR: desktop min(DPR, 2), mobil min(DPR, 1.5)
// Jen poster, chunk scény se nestáhne (síťový záznam): reduced motion, Save-Data, softwarové WebGL (Chromium
// s --disable-gpu), ?nogl; poster (nebo CSS koule) vidět, canvas skrytý.
// Validace kotev (HTML upravené přes page.route, zdroj beze změny):
//   - hodnota mimo rozsah (x 5) → console.warn „mimo rozsah“ a ořez na 1.2
//   - neplatný JSON → právě 1 console.error, třída no-gl (jen poster), chunk s three.js se nestáhne
// Výstup: screens/localhost/probe-core.json; exit 1, když něco neprojde.
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CORE } from '../src/scripts/motion/schema.ts';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const URL_ = args.find((a) => a.startsWith('http')) ?? 'http://localhost:4321/playground-core';
const MODES = opt('modes', 'desktop,mobile').split(',').filter((m) => ['desktop', 'mobile'].includes(m)); // --modes none = jen ostatní části
const OUT = join(import.meta.dirname, '..', 'screens', 'localhost');
const VIEW = {
  desktop: { width: 1440, height: 900, deviceScaleFactor: 2.5 },
  mobile: { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 3 },
};
const GPU = ['--enable-gpu', '--use-angle=d3d11'];
const SCENE_RE = /\/scene-[\w-]+\.js/;

const browser = await chromium.launch({ args: GPU });
const result = { date: new Date().toISOString(), url: URL_, modes: {}, posterOnly: {}, validation: {} };
const fails = [];
const fail = (msg) => { fails.push(msg); console.log('  FAIL', msg); };

const open = async (viewport, { mutate, b = browser, ctxOpts = {}, init, query = 'probe' } = {}) => {
  const ctx = await b.newContext({ viewport: { width: viewport.width, height: viewport.height }, isMobile: viewport.isMobile, hasTouch: viewport.hasTouch, deviceScaleFactor: viewport.deviceScaleFactor ?? 1, ...ctxOpts });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  const log = { errors: [], warns: [], requests: [] };
  page.on('pageerror', (e) => log.errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') log.errors.push(m.text().slice(0, 200));
    if (m.type() === 'warning') log.warns.push(m.text().slice(0, 200));
  });
  ctx.on('request', (r) => log.requests.push({ url: r.url(), t: Date.now() }));
  if (mutate) await page.route((u) => u.pathname.replace(/\/$/, '') === new URL(URL_).pathname.replace(/\/$/, ''), async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, body: mutate(await res.text()) });
  });
  await page.goto(`${URL_}?${query}`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page, log };
};
const scrollTo = async (page, y, ms = 1200) => { await page.evaluate((y) => window.scrollTo(0, y), y); await page.waitForTimeout(ms); };
const info = (page) => page.evaluate(() => window.__core.info());
const sceneReq = (log) => log.requests.filter((r) => SCENE_RE.test(r.url)).map((r) => r.url.split('/').pop());

for (const mode of MODES) {
  console.log(`\n${mode}`);
  const { ctx, page, log } = await open(VIEW[mode]);
  const ok = await page.waitForFunction(() => window.__core?.state?.live, null, { timeout: 20000 }).then(() => true, () => false);
  if (!ok) {
    const why = await page.evaluate(() => window.__core?.state?.posterOnly);
    fail(`${mode}: scéna se nenačetla (posterOnly ${why})`); await ctx.close(); continue;
  }
  await page.waitForTimeout(1500);
  // časování: chunk scény vůči LCP (časy z Resource Timing, ms od navigace)
  const timing = await page.evaluate(async () => {
    const lcp = await new Promise((res) => {
      new PerformanceObserver((l) => res(l.getEntries().at(-1))).observe({ type: 'largest-contentful-paint', buffered: true });
      setTimeout(() => res(null), 500);
    });
    const scene = performance.getEntriesByType('resource').find((e) => /\/scene-[\w-]+\.js/.test(e.name));
    const worker = performance.getEntriesByType('resource').find((e) => /\/worker-[\w-]+\.js/.test(e.name));
    return { lcp: lcp ? Math.round(lcp.startTime) : null, lcpEl: lcp?.element ? lcp.element.tagName.toLowerCase() + (lcp.element.className ? '.' + String(lcp.element.className).split(' ')[0] : '') + (lcp.element.closest('[data-core-poster]') ? ' (poster)' : '') : null, worker: worker ? Math.round(worker.startTime) : null, scene: scene ? Math.round(scene.startTime) : null, live: document.documentElement.classList.contains('core-live') };
  });
  const homes = await page.evaluate(() => window.__core.homes());
  const first = await info(page);
  const r = { timing, shapes: first.shapes, vertexCount: first.vertexCount, dpr: first.dpr, anchors: [], transitions: [] };
  console.log(`  LCP ${timing.lcp} ms (${timing.lcpEl}) | worker spuštěn ${timing.worker} ms | chunk scény ${sceneReq(log).join(', ') || '—'} | core-live ${timing.live}`);
  console.log(`  tvary ${first.shapes.join(', ')} | vrcholů ${first.vertexCount} | DPR ${first.dpr} | materiál ${first.material.type}`);
  r.materialType = first.material.type;
  // fixture má glass (transmission) a chrome (clearcoat) → jediný materiál MeshPhysicalMaterial
  if (first.material.type !== 'MeshPhysicalMaterial') fail(`${mode}: typ materiálu ${first.material.type} (fixture s glass čeká MeshPhysicalMaterial)`);
  r.sceneRequests = sceneReq(log);
  if (!r.sceneRequests.length) fail(`${mode}: síťový záznam nezachytil chunk scény (negativní testy „nestažen“ by nic neověřily)`);
  // výchozí LCP = text hera (CLAUDE.md), poster objektu jím být nesmí
  if (!timing.lcpEl || timing.lcpEl.includes('(poster)') || timing.lcpEl.startsWith('img')) fail(`${mode}: LCP prvek ${timing.lcpEl} (čeká se text hera)`);
  if (timing.lcp === null || timing.worker === null) fail(`${mode}: chybí čas LCP nebo workeru`);
  else if (timing.worker < timing.lcp) fail(`${mode}: worker se spustil před LCP (${timing.worker} < ${timing.lcp} ms)`);
  const dprWant = Math.min(VIEW[mode].deviceScaleFactor, mode === 'mobile' ? 1.5 : 2);
  if (first.dpr !== dprWant) fail(`${mode}: DPR ${first.dpr} (čeká se ${dprWant})`);

  // kreslení jen při změně: 2 s bez scrollu = 0 snímků
  const f0 = (await info(page)).frames;
  await page.waitForTimeout(2000);
  const f1 = (await info(page)).frames;
  r.idleFrames = f1 - f0;
  // skrytý tab: document.hidden = true + visibilitychange, pak scroll → 0 snímků; po návratu kreslí
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await scrollTo(page, 300, 1000);
  const f2 = (await info(page)).frames;
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await scrollTo(page, 0, 1500);
  const f3 = (await info(page)).frames;
  r.hiddenFrames = f2 - f1;
  r.afterVisibleFrames = f3 - f2;
  console.log(`  snímky: 2 s bez scrollu ${r.idleFrames} | skrytý tab + scroll ${r.hiddenFrames} | po návratu ${r.afterVisibleFrames}`);
  if (r.idleFrames !== 0) fail(`${mode}: ${r.idleFrames} snímků za 2 s bez změny (čeká se 0)`);
  if (r.hiddenFrames !== 0) fail(`${mode}: ${r.hiddenFrames} snímků ve skrytém tabu (čeká se 0)`);
  if (!(r.afterVisibleFrames > 0)) fail(`${mode}: po návratu do tabu se nekreslí`);

  const checkMesh = (i, where) => {
    if (i.vertexCount !== first.vertexCount) fail(`${mode} ${where}: počet vrcholů ${i.vertexCount} ≠ ${first.vertexCount}`);
    if (i.nan) fail(`${mode} ${where}: NaN v pozicích vrcholů`);
  };

  for (let k = 0; k < homes.length; k++) {
    const h = homes[k];
    await scrollTo(page, h.scroll);
    const i = await info(page);
    checkMesh(i, h.el);
    const a = { el: h.el, scroll: h.scroll, shape: first.shapes[i.shapeA], morph: i.morph, material: i.material, opacity: i.opacity, textures: i.textures, rect: i.rect };
    r.anchors.push(a);
    console.log(`  ${h.el.padEnd(14)} ${a.shape.padEnd(15)} morph ${i.morph} | rough ${i.material.roughness} metal ${i.material.metalness} transm ${i.material.transmission} cc ${i.material.clearcoat} | op ${i.opacity} | tex ${i.textures}`);
    if (i.morph !== 0) fail(`${mode} ${h.el}: na kotvě má být morph 0 (je ${i.morph})`);
    if (mode === 'mobile' && i.material.transmission !== 0) fail(`${mode} ${h.el}: transmission na mobilu ${i.material.transmission} (má být 0)`);
  }
  // materiály podle kotev (hero glass, kotva-1 chrome, kotva-2 matte – fixture)
  const by = Object.fromEntries(r.anchors.map((a) => [a.el, a]));
  if (by['#kotva-1'] && by['#kotva-1'].material.metalness < 0.95) fail(`${mode} #kotva-1 (chrome): metalness ${by['#kotva-1'].material.metalness}`);
  if (by['#kotva-2'] && by['#kotva-2'].material.roughness < 0.7) fail(`${mode} #kotva-2 (matte): roughness ${by['#kotva-2'].material.roughness}`);
  const heroA = r.anchors[0];
  if (mode === 'desktop' && heroA && !(heroA.material.transmission > 0.5)) fail(`${mode} hero (glass): transmission ${heroA.material.transmission} (desktop má mít sklo s transmission)`);
  r.textures = Math.max(...r.anchors.map((a) => a.textures));

  // přechody: půlka mezi kotvami (smoothstep okna m 0.35–0.65 → morph ~0.5)
  for (let k = 0; k < homes.length - 1; k++) {
    const A = r.anchors[k], B = r.anchors[k + 1];
    if (A.shape === B.shape) continue;
    const y = Math.round(homes[k].scroll + (homes[k + 1].scroll - homes[k].scroll) * 0.5);
    await scrollTo(page, y, 1600);
    const i = await info(page);
    checkMesh(i, `${A.el}→${B.el}`);
    const shot = `probe-core-${mode}-${k}-${A.shape}-${B.shape}.jpg`;
    await page.screenshot({ path: join(OUT, shot), type: 'jpeg', quality: 70, scale: 'css' });
    r.transitions.push({ from: A.shape, to: B.shape, scroll: y, morph: i.morph, shot });
    console.log(`  přechod ${A.shape} → ${B.shape}: morph ${i.morph} (${shot})`);
    if (!(i.morph > 0.05 && i.morph < 0.95)) fail(`${mode} ${A.shape}→${B.shape}: morph ${i.morph} v půli přechodu (čeká se 0.05–0.95)`);
  }
  if (!r.transitions.some((t) => t.from === 'sphere' && t.to === 'superellipsoid')) fail(`${mode}: chybí přechod sphere → superellipsoid`);
  if (!r.transitions.some((t) => t.from === 'superellipsoid' && t.to === 'rounded-box')) fail(`${mode}: chybí přechod superellipsoid → rounded-box`);

  r.errors = log.errors;
  if (log.errors.length) fail(`${mode}: chyby v konzoli: ${log.errors.join(' | ')}`);
  result.modes[mode] = r;
  await ctx.close();
}
if (result.modes.desktop && result.modes.mobile) {
  const d = result.modes.desktop.textures, m = result.modes.mobile.textures;
  console.log(`\ntextury: desktop ${d}, mobil ${m}`);
  if (!(m < d)) fail(`mobil má ${m} textur, desktop ${d}: na mobilu nesmí vzniknout transmission render target`);
}

// jen poster: chunk scény se nestáhne
if (!args.includes('--skip-fallbacks')) {
  console.log('\njen poster (bez three.js)');
  const soft = await chromium.launch({ args: ['--disable-gpu'] });
  const cases = [
    ['reduced motion', { ctxOpts: { reducedMotion: 'reduce' } }, 'reduced-motion'],
    ['Save-Data', { init: () => Object.defineProperty(navigator, 'connection', { configurable: true, get: () => ({ saveData: true }) }) }, 'save-data'],
    ['softwarové WebGL (--disable-gpu)', { b: soft }, null],
    ['?nogl', { query: 'probe&nogl' }, 'nogl'],
  ];
  for (const [name, o, want] of cases) {
    for (const mode of ['desktop', 'mobile']) {
      const { ctx, page, log } = await open(VIEW[mode], o);
      await page.waitForTimeout(4500); // déle než pojistka po LCP (4 s)
      const s = await page.evaluate(() => {
        const img = document.querySelector('[data-core-poster] img');
        const fb = document.querySelector('[data-core-fallback]');
        const canvas = document.querySelector('[data-core-canvas]');
        return {
          posterOnly: window.__core?.state?.posterOnly ?? null,
          noGl: document.documentElement.classList.contains('no-gl'),
          canvasHidden: getComputedStyle(canvas).display === 'none',
          poster: img ? { src: img.currentSrc.startsWith('data:') ? 'data URI' : img.currentSrc.split('/').pop(), loaded: img.complete && img.naturalWidth > 0, opacity: getComputedStyle(img.parentElement.parentElement).opacity } : null,
          fallback: fb ? getComputedStyle(fb).opacity : null,
        };
      });
      const scene = sceneReq(log);
      result.posterOnly[`${name} ${mode}`] = { ...s, sceneRequests: scene, errors: log.errors };
      console.log(`  ${name.padEnd(34)} ${mode.padEnd(7)} důvod ${String(s.posterOnly).padEnd(14)} | chunk scény ${scene.length ? scene.join(', ') : 'nestažen'} | poster ${s.poster ? `${s.poster.src} načten ${s.poster.loaded}` : s.fallback !== null ? `CSS koule (opacity ${s.fallback})` : '—'}`);
      if (scene.length) fail(`${name} ${mode}: stáhl se chunk scény ${scene.join(', ')}`);
      if (want && s.posterOnly !== want) fail(`${name} ${mode}: posterOnly ${s.posterOnly} (čeká se ${want})`);
      if (!want && !s.posterOnly) fail(`${name} ${mode}: 3D se spustilo (čeká se jen poster)`);
      if (!s.noGl || !s.canvasHidden) fail(`${name} ${mode}: canvas není skrytý (no-gl ${s.noGl})`);
      if (s.poster ? !s.poster.loaded : s.fallback === null) fail(`${name} ${mode}: poster ani CSS koule nejsou vidět`);
      if (log.errors.length) fail(`${name} ${mode}: chyby v konzoli: ${log.errors.join(' | ')}`);
      await ctx.close();
    }
  }
  await soft.close();
}

// překryv textu (b6): v aktivním bodu každé kotvy (scroll = domov kotvy, lerp dojetý) obdélník siluety objektu
// (všechny vrcholy promítnuté na obrazovku) proti řádkům textu (Range.getClientRects h1–h3, p, li, figcaption,
// blockquote v main). Kotva projde, když u každého textového prvku průnik ≤ 5 % jeho plochy v okně, nebo když
// je opacity objektu ≤ 0.3. Brána: mobil 390×844 a 360×740; desktop 1440×900 jen pro informaci.
if (!args.includes('--skip-overlap')) {
  console.log('\npřekryv textu');
  const OV = [
    ['mobil 390×844', { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 3 }, true],
    ['mobil 360×740', { width: 360, height: 740, isMobile: true, hasTouch: true, deviceScaleFactor: 3 }, true],
    ['desktop 1440×900', { width: 1440, height: 900, deviceScaleFactor: 1 }, false],
  ];
  result.overlap = {};
  for (const [name, vp, gate] of OV) {
    const { ctx, page, log } = await open(vp);
    const ok = await page.waitForFunction(() => window.__core?.state?.live, null, { timeout: 20000 }).then(() => true, () => false);
    if (!ok) { fail(`překryv ${name}: scéna se nenačetla`); await ctx.close(); continue; }
    const homes = await page.evaluate(() => window.__core.homes());
    const rows = [];
    for (let k = 0; k < homes.length; k++) {
      await scrollTo(page, homes[k].scroll, 600);
      let i;
      for (let n = 0; n < 40; n++) { i = await info(page); if (!i.moving) break; await page.waitForTimeout(150); }
      const texts = await page.evaluate((box) => {
        const els = [...document.querySelectorAll('main h1, main h2, main h3, main p, main li, main figcaption, main blockquote')];
        const name = (el) => `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : el.className ? '.' + String(el.className).split(' ')[0] : ''} „${el.textContent.trim().slice(0, 24)}“`;
        return els.map((el) => {
          const r = document.createRange();
          r.selectNodeContents(el);
          let area = 0, inter = 0;
          for (const q of r.getClientRects()) {
            const top = Math.max(0, q.top), bottom = Math.min(innerHeight, q.bottom);
            if (q.width <= 0 || bottom <= top) continue;
            area += q.width * (bottom - top);
            const w = Math.max(0, Math.min(q.right, box.x + box.w) - Math.max(q.left, box.x));
            const h = Math.max(0, Math.min(bottom, box.y + box.h) - Math.max(top, box.y));
            inter += w * h;
          }
          return { el: name(el), area: Math.round(area), frac: area ? inter / area : 0 };
        }).filter((x) => x.area > 0);
      }, i.box);
      const worst = texts.reduce((a, b) => (b.frac > a.frac ? b : a), { el: '—', frac: 0 });
      const pass = worst.frac <= 0.05 || i.opacity <= 0.3;
      const shot = `probe-core-overlap-${vp.width}x${vp.height}-${k}.jpg`;
      if (gate) await page.screenshot({ path: join(OUT, shot), type: 'jpeg', quality: 70, scale: 'css' });
      const row = { anchor: homes[k].el, opacity: i.opacity, box: Object.fromEntries(Object.entries(i.box).map(([a, b]) => [a, Math.round(b)])), worst: worst.el, frac: +(worst.frac * 100).toFixed(1), pass, shot: gate ? shot : null };
      rows.push(row);
      console.log(`  ${name.padEnd(17)} ${homes[k].el.padEnd(14)} op ${String(i.opacity).padEnd(5)} | nejhorší ${String(row.frac).padStart(5)} % ${worst.el} → ${pass ? 'OK' : gate ? 'PŘEKRYV' : 'překryv (info)'}`);
      if (gate && !pass) fail(`překryv ${name} ${homes[k].el}: ${row.frac} % plochy ${worst.el} při opacity ${i.opacity}`);
    }
    if (log.errors.length) fail(`překryv ${name}: chyby v konzoli: ${log.errors.join(' | ')}`);
    result.overlap[name] = rows;
    await ctx.close();
  }
}

// validace: hodnota mimo rozsah
{
  console.log('\nvalidace');
  const { ctx, page, log } = await open(VIEW.desktop, { mutate: (html) => html.replace('{&quot;x&quot;:0.45,', '{&quot;x&quot;:5,') });
  await page.waitForTimeout(500);
  const homes = await page.evaluate(() => window.__core?.homes() ?? []);
  const warn = log.warns.find((w) => w.includes('mimo rozsah'));
  const x = homes[0]?.pose.x;
  result.validation.range = { warn, x, errors: log.errors };
  console.log(`  x 5 → ${x} | warn: ${warn ?? '—'}`);
  if (!warn) fail('mimo rozsah: chybí console.warn');
  if (x !== 1.2) fail(`mimo rozsah: x ${x} (čeká se ořez na 1.2)`);
  if (log.errors.length) fail(`mimo rozsah: chyby v konzoli: ${log.errors.join(' | ')}`);
  await ctx.close();
}
// validace: neplatný JSON
{
  const { ctx, page, log } = await open(VIEW.desktop, { mutate: (html) => html.replace('{&quot;x&quot;:0.45,', '{x:0.45,') });
  await page.waitForTimeout(4500);
  const noGl = await page.evaluate(() => document.documentElement.classList.contains('no-gl'));
  const scene = sceneReq(log);
  result.validation.json = { errors: log.errors, noGl, sceneRequests: scene };
  console.log(`  neplatný JSON: ${log.errors.length} console.error (${log.errors[0] ?? '—'}) | no-gl ${noGl} | chunk scény ${scene.length ? scene.join(', ') : 'nestažen'}`);
  if (log.errors.length !== 1) fail(`neplatný JSON: ${log.errors.length} console.error (čeká se právě 1)`);
  if (!noGl) fail('neplatný JSON: chybí třída no-gl (jen poster)');
  if (scene.length) fail(`neplatný JSON: stáhl se chunk scény ${scene.join(', ')}`);
  await ctx.close();
}

// typ materiálu: stránka jen s předvolbou metal → MeshStandardMaterial (bez transmission a clearcoatu), barevná světla
{
  console.log('\njen metal (MeshStandardMaterial)');
  const toMetal = (html) => html
    .replace(/(&quot;material&quot;:&quot;)(glass|chrome|matte)(&quot;)/g, '$1metal$3')
    .replace(/data-core-material="[^"]+"/, 'data-core-material="metal"');
  result.metal = {};
  for (const mode of MODES) {
    const { ctx, page, log } = await open(VIEW[mode], { mutate: toMetal });
    const ok = await page.waitForFunction(() => window.__core?.state?.live, null, { timeout: 20000 }).then(() => true, () => false);
    if (!ok) { fail(`metal ${mode}: scéna se nenačetla`); await ctx.close(); continue; }
    await page.waitForTimeout(800);
    const i = await info(page);
    result.metal[mode] = { material: i.material, errors: log.errors };
    console.log(`  ${mode.padEnd(7)} ${i.material.type} | rough ${i.material.roughness} metal ${i.material.metalness} | světla ${i.material.keyColor} / ${i.material.fillColor}`);
    if (i.material.type !== 'MeshStandardMaterial') fail(`metal ${mode}: typ materiálu ${i.material.type} (čeká se MeshStandardMaterial)`);
    const M = CORE.materials.metal; // hodnoty předvolby ze schématu (ladění materiálu nemění probe)
    if (Math.abs(i.material.metalness - M.metalness) > 0.01 || Math.abs(i.material.roughness - M.roughness) > 0.01) fail(`metal ${mode}: metalness ${i.material.metalness}, roughness ${i.material.roughness} (čeká se ${M.metalness} / ${M.roughness})`);
    if (i.material.keyColor !== M.keyColor || i.material.fillColor !== M.fillColor) fail(`metal ${mode}: světla ${i.material.keyColor} / ${i.material.fillColor} (čeká se ${M.keyColor} / ${M.fillColor})`);
    if (log.errors.length) fail(`metal ${mode}: chyby v konzoli: ${log.errors.join(' | ')}`);
    await ctx.close();
  }
}

// spin: kotvy se spin 0 → objekt se scrollem neotáčí (rotY = základní −0.45 rad bez myši); bez spin se otáčí
{
  console.log('\nspin 0 (objekt stojí)');
  const toSpin0 = (html) => html.replaceAll('{&quot;x&quot;:', '{&quot;spin&quot;:0,&quot;x&quot;:');
  const settle = async (page) => { let i; for (let n = 0; n < 40; n++) { i = await info(page); if (!i.moving) break; await page.waitForTimeout(150); } return i; };
  const rot = {};
  for (const [name, o] of [['výchozí', {}], ['spin 0', { mutate: toSpin0 }]]) {
    const { ctx, page, log } = await open(VIEW.desktop, o);
    const ok = await page.waitForFunction(() => window.__core?.state?.live, null, { timeout: 20000 }).then(() => true, () => false);
    if (!ok) { fail(`spin ${name}: scéna se nenačetla`); await ctx.close(); continue; }
    const homes = await page.evaluate(() => window.__core.homes());
    await scrollTo(page, homes[2].scroll, 600);
    rot[name] = (await settle(page)).rotY;
    if (log.errors.length) fail(`spin ${name}: chyby v konzoli: ${log.errors.join(' | ')}`);
    await ctx.close();
  }
  result.spin = rot;
  console.log(`  rotY na 3. kotvě: výchozí ${rot['výchozí']} | spin 0 ${rot['spin 0']} (čeká se −0.45)`);
  if (!(Math.abs(rot['spin 0'] + 0.45) < 0.02)) fail(`spin 0: rotY ${rot['spin 0']} (čeká se −0.45, objekt se nemá otáčet)`);
  if (!(Math.abs(rot['výchozí'] + 0.45) > 0.3)) fail(`spin výchozí: rotY ${rot['výchozí']} (objekt se má se scrollem otáčet)`);
}

await browser.close();
result.fails = fails;
writeFileSync(join(OUT, 'probe-core.json'), JSON.stringify(result, null, 2));
console.log(fails.length ? `\nFAIL (${fails.length})` : '\nOK');
process.exit(fails.length ? 1 : 0);
