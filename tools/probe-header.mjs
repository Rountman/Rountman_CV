// Hlavička (SiteHeader.astro, fixed vpravo nahoře) nekryje text.
//
//   node tools/probe-header.mjs [--pages playground,playground-pin,playground-rest,playground-core] [--base …]
//
// Pro každou stránku a okno (desktop 1440×900, mobil 390×844 a 360×740) projde celou stránku po ¼ obrazovky.
// V každém bodě: obdélník hlavičky (.site-header) proti řádkům textu (Range.getClientRects u h1–h6, p, li,
// figcaption, blockquote, dt, dd, label, small v main). Selže, když hlavička kryje > 5 % plochy textového
// prvku, který před ní nejde odscrollovat: první obrazovka (scroll 0, hero) a text, který při scrollu o dalších
// 40 px stojí vůči oknu (sticky scény, pin). Tekoucí text, který pod fixní hlavičkou jen podjíždí, je informativně
// (u fixní hlavičky se mu vyhnout nedá). Překryv s 3D objektem (/playground-core, ?probe info().box) informativně.
// Výstup: screens/localhost/probe-header.json; exit 1, když něco neprojde.
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const BASE = opt('base', 'http://localhost:4321');
const PAGES = opt('pages', 'playground,playground-pin,playground-rest,playground-core').split(',').map((x) => x.replace(/^\//, '')); // '/' i 'playground' → cesta bez úvodního lomítka ('' = /)
const OUT = join(import.meta.dirname, '..', 'screens', 'localhost');
const VIEWS = [
  ['desktop 1440×900', { viewport: { width: 1440, height: 900 } }],
  ['mobil 390×844', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
  ['mobil 360×740', { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
];
const TEXT = 'main h1, main h2, main h3, main h4, main h5, main h6, main p, main li, main figcaption, main blockquote, main dt, main dd, main label, main small';
const fails = [];
const fail = (m) => { fails.push(m); console.log('  FAIL', m); };
const result = { date: new Date().toISOString(), runs: {} };
const browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11'] });

for (const name of PAGES) {
  for (const [vname, vopts] of VIEWS) {
    const key = `${name} ${vname}`;
    const ctx = await browser.newContext(vopts);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${BASE}/${name}?probe`, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1500);
    const { max, vh } = await page.evaluate(() => ({ max: document.documentElement.scrollHeight - innerHeight, vh: innerHeight }));
    const hits = [];
    const passing = [];
    let worst = { frac: 0 }, core3d = 0, steps = 0;
    for (let y = 0; y <= max + 1; y += Math.round(vh / 4)) {
      await page.evaluate((y) => window.scrollTo(0, y), Math.min(y, max));
      await page.waitForTimeout(180);
      steps++;
      const r = await page.evaluate(async (TEXT) => {
        const hb = document.querySelector('.site-header').getBoundingClientRect();
        const H = { l: hb.left, t: hb.top, r: hb.right, b: hb.bottom };
        const name = (el) => `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : el.classList[0] ? '.' + el.classList[0] : ''} „${el.textContent.trim().slice(0, 28)}“`;
        const out = [];
        let k = -1;
        for (const el of document.querySelectorAll(TEXT)) {
          k++;
          const cs = getComputedStyle(el);
          if (cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
          const rg = document.createRange();
          rg.selectNodeContents(el);
          let area = 0, inter = 0;
          for (const q of rg.getClientRects()) {
            const top = Math.max(0, q.top), bottom = Math.min(innerHeight, q.bottom);
            if (q.width <= 0 || bottom <= top) continue;
            area += q.width * (bottom - top);
            const w = Math.max(0, Math.min(q.right, H.r) - Math.max(q.left, H.l));
            const h = Math.max(0, Math.min(bottom, H.b) - Math.max(top, H.t));
            inter += w * h;
          }
          if (area > 0 && inter > 0) out.push({ k, el: name(el), frac: inter / area, top: el.getBoundingClientRect().top });
        }
        let core = 0;
        const info = window.__core?.info ? await window.__core.info() : null;
        if (info?.box) {
          const b = info.box;
          const w = Math.max(0, Math.min(b.x + b.w, H.r) - Math.max(b.x, H.l));
          const h = Math.max(0, Math.min(b.y + b.h, H.b) - Math.max(b.y, H.t));
          core = (w * h) / ((H.r - H.l) * (H.b - H.t));
        }
        return { out, core, header: { w: Math.round(hb.width), h: Math.round(hb.height) } };
      }, TEXT);
      core3d = Math.max(core3d, r.core);
      const over = r.out.filter((o) => o.frac > 0.05);
      // stojí text vůči oknu? (sticky / pin) → scroll o 40 px dál a znovu top; scroll 0 = první obrazovka, počítá vždy
      let moved = new Map();
      const yy = Math.min(y, max);
      if (over.length && yy > 0) {
        const y2 = yy + 40 <= max ? yy + 40 : yy - 40;
        await page.evaluate((y) => window.scrollTo(0, y), y2);
        await page.waitForTimeout(180);
        const tops = await page.evaluate(({ TEXT, ks }) => { const all = document.querySelectorAll(TEXT); return ks.map((k) => all[k].getBoundingClientRect().top); }, { TEXT, ks: over.map((o) => o.k) });
        over.forEach((o, i) => moved.set(o.k, Math.abs(tops[i] - o.top) >= 2));
      }
      for (const o of r.out) {
        const stuck = o.frac > 0.05 && (yy === 0 || moved.get(o.k) === false);
        if (stuck && o.frac > worst.frac) worst = { ...o, y: yy };
        if (o.frac > 0.05) (stuck ? hits : passing).push({ y: yy, el: o.el, frac: +(o.frac * 100).toFixed(1) });
      }
    }
    const uniq = [...new Map(hits.map((h) => [h.el, h])).values()];
    const pass = [...new Map(passing.map((h) => [h.el, h])).values()];
    result.runs[key] = { steps, worst: worst.el ? { el: worst.el, frac: +(worst.frac * 100).toFixed(1), y: worst.y } : null, over5Stuck: uniq, passingUnderInfo: pass.length, core3dMaxPctOfHeader: +(core3d * 100).toFixed(1), errors };
    console.log(`${key.padEnd(34)} ${String(steps).padStart(3)} bodů | stojící text nejvíc ${worst.el ? `${(worst.frac * 100).toFixed(1)} % ${worst.el} (y ${worst.y})` : '0 %'} | podjíždí při scrollu ${pass.length} prvků (info)${name === 'playground-core' ? ` | 3D objekt pod hlavičkou max. ${(core3d * 100).toFixed(1)} % její plochy (info)` : ''}`);
    for (const h of uniq) fail(`${key}: hlavička kryje stojící text ${h.frac} % ${h.el} (y ${h.y})`);
    if (errors.length) fail(`${key}: chyby: ${errors.join(' | ')}`);
    await ctx.close();
  }
}
await browser.close();
result.fails = fails;
writeFileSync(join(OUT, 'probe-header.json'), JSON.stringify(result, null, 2));
console.log(fails.length ? `\nFAIL (${fails.length})` : '\nOK');
process.exit(fails.length ? 1 : 0);
