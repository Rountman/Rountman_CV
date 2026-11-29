// Cena efektů: čas inicializace každého efektu (na 1 prvek, bez čekajícího layoutu z předchozí úlohy – ten zvlášť
// jako „layout mezi efekty“), ScrollTrigger.refresh, fonts.ready + refresh,
// long tasky při načtení. CPU zpomalené 4× (jako Lighthouse mobil), medián 3 načtení.
//
//   node tools/probe-cost.mjs [--base http://localhost:4321] [--runs 3] [--label před]
//
// Stránky /playground, /playground-rest, /playground-pin (?probe: window.__motion.inits[].ms, timing).
// Okna: desktop 1440×900 a mobil = mobilní emulace Lighthouse (412×823, DPR 1.75, dotyk).
// Long tasky (PerformanceObserver longtask od začátku načtení): součet (trvání − 50 ms) = odhad blokování
// (Lighthouse počítá TBT na simulované časové ose, brána je Lighthouse mobil).
// Výstup: tools/effect-cost.json (čte ho gen-effects-doc → sloupec v EFFECTS.md) a screens/localhost/probe-cost.json.
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const BASE = opt('base', 'http://localhost:4321');
const RUNS = Number(opt('runs', 3));
const LABEL = opt('label', '');
const PAGES = ['playground', 'playground-rest', 'playground-pin'];
const VIEWS = {
  desktop: { viewport: { width: 1440, height: 900 } },
  mobil: { viewport: { width: 412, height: 823 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1.75 },
};
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? +(s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2).toFixed(1) : null; };
const browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11'] });
const out = { date: new Date().toISOString(), cpu: 4, runs: RUNS, label: LABEL, desktop: { effects: {}, pages: {} }, mobil: { effects: {}, pages: {} } };

for (const [vname, vopts] of Object.entries(VIEWS)) {
  const samples = {}; // efekt → [ms na prvek] přes všechna načtení
  for (const name of PAGES) {
    const pg = { sync: [], refresh: [], fontsRefresh: [], lenis: [], tbt: [], longest: [], layout: [], layoutMax: [], inits: {} };
    for (let r = 0; r < RUNS; r++) {
      const ctx = await browser.newContext(vopts);
      await ctx.addInitScript(() => {
        window.__lt = [];
        try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push([e.startTime, e.duration]); }).observe({ entryTypes: ['longtask'] }); } catch {}
      });
      const page = await ctx.newPage();
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await page.goto(`${BASE}/${name}?probe`, { waitUntil: 'load' });
      await page.waitForTimeout(3000);
      const d = await page.evaluate(() => {
        // všechny long tasky od začátku načtení: modulový skript (initMotion) běží před prvním vykreslením,
        // Lighthouse ho po simulaci časové osy do TBT započítá
        const lt = window.__lt;
        return {
          inits: window.__motion.inits.map((i) => ({ name: i.name, ms: i.ms, layout: i.layout ?? 0 })),
          timing: { ...window.__motion.timing },
          tbt: lt.reduce((a, [, d]) => a + Math.max(0, d - 50), 0),
          longest: Math.max(0, ...lt.map(([, d]) => d)),
        };
      });
      const per = {};
      for (const i of d.inits) (per[i.name] ??= []).push(i.ms);
      for (const [k, v] of Object.entries(per)) {
        (samples[k] ??= []).push(v.reduce((a, b) => a + b, 0) / v.length);
        pg.inits[k] = v.length;
      }
      for (const k of ['sync', 'refresh', 'fontsRefresh', 'lenis']) if (d.timing[k] !== undefined) pg[k].push(d.timing[k]);
      pg.layout.push(d.inits.reduce((a, i) => a + i.layout, 0));
      pg.layoutMax.push(Math.max(0, ...d.inits.map((i) => i.layout)));
      pg.tbt.push(d.tbt);
      pg.longest.push(d.longest);
      await ctx.close();
    }
    out[vname].pages[name] = {
      initsPerEffect: pg.inits,
      sync: median(pg.sync), refresh: median(pg.refresh), fontsRefresh: median(pg.fontsRefresh), lenis: median(pg.lenis),
      tbtEstimate: median(pg.tbt), longestTask: median(pg.longest),
      layoutBetween: median(pg.layout), layoutBetweenMax: median(pg.layoutMax),
    };
    const p = out[vname].pages[name];
    console.log(`${vname.padEnd(7)} /${name.padEnd(16)} init+refresh ${String(p.sync).padStart(6)} ms (refresh ${p.refresh}) | fonts.ready + refresh ${p.fontsRefresh} | Lenis ${p.lenis ?? '–'} | layout mezi efekty ${p.layoutBetween} (max. ${p.layoutBetweenMax}) | blokování long tasků ~${p.tbtEstimate} ms, nejdelší ${p.longestTask} ms`);
  }
  for (const [k, v] of Object.entries(samples)) out[vname].effects[k] = median(v);
}
console.log('\ncena init na 1 prvek (medián, ms): desktop / mobil');
const names = [...new Set([...Object.keys(out.desktop.effects), ...Object.keys(out.mobil.effects)])];
for (const n of names) console.log(`  ${n.padEnd(14)} ${String(out.desktop.effects[n] ?? '–').padStart(6)} / ${out.mobil.effects[n] ?? '–'}`);
await browser.close();
writeFileSync(join(import.meta.dirname, 'effect-cost.json'), JSON.stringify(out, null, 2) + '\n');
writeFileSync(join(import.meta.dirname, '..', 'screens', 'localhost', `probe-cost${LABEL ? '-' + LABEL : ''}.json`), JSON.stringify(out, null, 2));
