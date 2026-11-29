// Snímky před / po změně knihovny a jejich porovnání po pixelech.
//   node tools/compare-shots.mjs capture <název> [--base http://localhost:4321]
//       → screens-raw/localhost/shots-<název>/<stránka>-<režim>/NNN.png (PNG, bezztrátově)
//   node tools/compare-shots.mjs compare <před> <po>
//       → screens/localhost/compare-shots-<před>-vs-<po>.json, diff obrázky nad prahem do screens-raw/localhost/shots-diff-<před>-vs-<po>/
//
// Ustálení: po scrollu pauza 1,8 s, pak dvojice měření (podpis = scrollY + transform / opacity / filter všech
// prvků v <main> s inline stylem + snímek canvasu sekvence) s odstupem 0,4 s. Shodné → snímek; jinak znovu
// (max. 5 pokusů, neustálený snímek se zapíše a hlásí).
// Porovnání: průměrný rozdíl = Σ|Δ| / (3 × 255 × pixely); změněný pixel = některý kanál se liší o > 16 (šum
// vyhlazování písma pod tím). Práh: průměrný rozdíl ≤ 0,5 % a změněné pixely ≤ 1 % na snímek. Nad prahem
// se snímek vypíše a uloží diff (změněné pixely červeně) – neignorovat. Exit 1, když je něco nad prahem.
import { chromium, devices } from 'playwright';
import sharp from 'sharp';
import { mkdirSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const [cmd, a, b] = args;
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const BASE = opt('base', 'http://localhost:4321');
const ROOT = join(import.meta.dirname, '..');
const RAW = join(ROOT, 'screens-raw', 'localhost');
const POINTS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
const JOBS = [
  ['playground', 'desktop'], ['playground', 'mobile'], ['playground', 'reduced'],
  ['playground-pin', 'desktop'], ['playground-rest', 'desktop'], ['playground-rest', 'mobile'],
];
const TH = { mean: 0.5, changed: 1, channel: 16 };

const ctxFor = (mode) => {
  if (mode === 'mobile') {
    const d = { ...devices['iPhone 13'] };
    delete d.defaultBrowserType;
    return { ...d, viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, deviceScaleFactor: 2 };
  }
  return { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, ...(mode === 'reduced' ? { reducedMotion: 'reduce' } : {}) };
};
const SIGNATURE = () => {
  const parts = [Math.round(scrollY)];
  for (const el of document.querySelectorAll('main [style], main canvas')) {
    const cs = getComputedStyle(el);
    parts.push(cs.transform, cs.opacity, cs.filter, el.dataset?.frame ?? '');
  }
  return parts.join('|');
};

async function capture(label) {
  const browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11'] });
  const report = [];
  for (const [page, mode] of JOBS) {
    const out = join(RAW, `shots-${label}`, `${page}-${mode}`);
    mkdirSync(out, { recursive: true });
    const ctx = await browser.newContext(ctxFor(mode));
    const p = await ctx.newPage();
    await p.goto(`${BASE}/${page}`, { waitUntil: 'load' });
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(1800);
    for (const pt of POINTS) {
      await p.evaluate((f) => window.scrollTo(0, Math.round((document.documentElement.scrollHeight - innerHeight) * f)), pt / 100);
      await p.waitForTimeout(1800);
      let stable = false, tries = 0;
      for (; tries < 5 && !stable; tries++) {
        const s1 = await p.evaluate(SIGNATURE);
        await p.waitForTimeout(400);
        const s2 = await p.evaluate(SIGNATURE);
        stable = s1 === s2;
      }
      await p.screenshot({ path: join(out, `${String(pt).padStart(3, '0')}.png`) });
      if (!stable) report.push(`${page}-${mode} ${pt} %: neustáleno ani po ${tries} pokusech`);
    }
    await ctx.close();
    console.log(`  ${page}-${mode}: ${POINTS.length} snímků`);
  }
  await browser.close();
  console.log(report.length ? `neustálené:\n  ${report.join('\n  ')}` : 'všechny snímky ustálené (2 po sobě jdoucí měření shodná)');
}

async function compare(before, after) {
  const dA = join(RAW, `shots-${before}`), dB = join(RAW, `shots-${after}`);
  const diffDir = join(RAW, `shots-diff-${before}-vs-${after}`);
  const rows = [], over = [];
  for (const [page, mode] of JOBS) {
    const sub = `${page}-${mode}`;
    if (!existsSync(join(dA, sub)) || !existsSync(join(dB, sub))) { over.push({ shot: sub, error: 'chybí sada' }); continue; }
    for (const f of readdirSync(join(dA, sub)).filter((x) => x.endsWith('.png'))) {
      const [ia, ib] = await Promise.all([join(dA, sub, f), join(dB, sub, f)].map((x) => sharp(x).removeAlpha().raw().toBuffer({ resolveWithObject: true })));
      if (ia.info.width !== ib.info.width || ia.info.height !== ib.info.height) { over.push({ shot: `${sub}/${f}`, error: `jiný rozměr ${ia.info.width}×${ia.info.height} vs ${ib.info.width}×${ib.info.height}` }); continue; }
      const A = ia.data, B = ib.data, n = A.length / 3;
      let sum = 0, changed = 0;
      const mask = Buffer.from(B);
      for (let i = 0; i < A.length; i += 3) {
        const d0 = Math.abs(A[i] - B[i]), d1 = Math.abs(A[i + 1] - B[i + 1]), d2 = Math.abs(A[i + 2] - B[i + 2]);
        sum += d0 + d1 + d2;
        if (Math.max(d0, d1, d2) > TH.channel) { changed++; mask[i] = 255; mask[i + 1] = 0; mask[i + 2] = 0; }
      }
      const mean = +((sum / (A.length * 255)) * 100).toFixed(3), ch = +((changed / n) * 100).toFixed(3);
      const row = { shot: `${sub}/${f}`, meanPct: mean, changedPct: ch, ok: mean <= TH.mean && ch <= TH.changed };
      rows.push(row);
      if (!row.ok) {
        mkdirSync(diffDir, { recursive: true });
        await sharp(mask, { raw: { width: ib.info.width, height: ib.info.height, channels: 3 } }).png().toFile(join(diffDir, `${sub}-${f}`));
        over.push(row);
      }
    }
  }
  const worst = [...rows].sort((x, y) => y.changedPct - x.changedPct).slice(0, 5);
  const res = { before, after, thresholds: TH, shots: rows.length, overThreshold: over, worst, rows };
  writeFileSync(join(ROOT, 'screens', 'localhost', `compare-shots-${before}-vs-${after}.json`), JSON.stringify(res, null, 2));
  console.log(`snímků ${rows.length}, nad prahem ${over.length} (průměr ≤ ${TH.mean} %, změněné px ≤ ${TH.changed} %)`);
  for (const o of over) console.log(`  ✗ ${o.shot}: ${o.error ?? `průměr ${o.meanPct} %, změněné ${o.changedPct} %`}`);
  console.log('nejvíc změněné:', worst.map((w) => `${w.shot} ${w.meanPct}/${w.changedPct} %`).join(', '));
  if (over.length) console.log(`diff obrázky: ${diffDir}`);
  process.exit(over.length ? 1 : 0);
}

if (cmd === 'capture' && a) await capture(a);
else if (cmd === 'compare' && a && b) await compare(a, b);
else { console.log('Použití: node tools/compare-shots.mjs capture <název> | compare <před> <po>'); process.exit(1); }
