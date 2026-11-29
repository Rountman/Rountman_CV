// Souhrn brány z výsledků analyze.mjs (metrics.json + reporty Lighthouse ve screens-raw).
//   node tools/gate-summary.mjs [host]      (výchozí localhost)
// Kontroluje: 18a Lighthouse (hlavní stránka; fixtures lighthouse-<label> bez SEO, je-li seoInGate false),
// 18b váha po scrollu na mobilu, 18d LCP prvek, 18f chyby konzole, CLS při scrollu ≤ 0,1 (součet posunů
// bez vstupu), bez JS: text a obrázky v <main> vidět. Exit 1, když něco neprojde.
// Rozšíření na celou bránu 18a–f (preloader, rozpočet scrollu) = úkol d2.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const host = process.argv[2] || 'localhost';
const root = join(import.meta.dirname, '..');
const m = JSON.parse(readFileSync(join(root, 'screens', host, 'metrics.json'), 'utf8'));
const fails = [];

const lcpEls = (dir) => existsSync(dir)
  ? readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => {
      const r = JSON.parse(readFileSync(join(dir, f), 'utf8'));
      // Lighthouse 13: prvek je v lcp-breakdown-insight (položka type node); starší verze largest-contentful-paint-element
      const it = r.audits['lcp-breakdown-insight']?.details?.items?.find((i) => i.type === 'node')
        ?? r.audits['largest-contentful-paint-element']?.details?.items?.[0]?.items?.[0]?.node;
      return `${f}: ${it?.selector ?? '?'} „${it?.nodeLabel?.slice(0, 40) ?? '?'}“`;
    })
  : [];

// rozpočet TBT (Lighthouse mobil s GPU, medián): stránky bez 3D ≤ 150 ms, 3D jádro (/playground-core) ≤ 200 ms
const TBT_BUDGET = { lighthouse: 150, 'lighthouse-pin': 150, 'lighthouse-rest': 150, 'lighthouse-core': 200 };
const lh = (key) => {
  const L = m[key];
  if (!L) return null;
  const g = L.gpu?.median, n = L.nogpu?.median;
  const seo = L.seoInGate !== false;
  const budget = TBT_BUDGET[key] ?? 150;
  const ok = g && g.perf >= 90 && g.a11y >= 95 && g.bp >= 95 && (!seo || g.seo >= 95);
  if (!ok) fails.push(`${key}: brána Lighthouse nesplněna`);
  if (g && g.tbtMs > budget) fails.push(`${key}: TBT ${g.tbtMs} ms > rozpočet ${budget} ms`);
  if (key === 'lighthouse-core' && n && n.perf < 80) fails.push(`${key}: Perf bez GPU ${n.perf} < 80`);
  return {
    url: L.url ?? m.url,
    gpu: g && `Perf ${g.perf} · A11y ${g.a11y} · BP ${g.bp} · SEO ${g.seo}${seo ? '' : ' (mimo bránu, noindex)'} · LCP ${g.lcpMs} ms · TBT ${g.tbtMs} ms (rozpočet ${budget}) · CLS ${g.cls} → ${ok && g.tbtMs <= budget ? 'OK' : 'NE'}`,
    runs: L.gpu?.runs?.map((r) => `${r.perf}/${r.tbtMs} ms`).join(', '),
    nogpu: n ? `Perf ${n.perf} · TBT ${n.tbtMs} ms (informativní)` : 'neměřeno',
    lcpElement: lcpEls(join(root, 'screens-raw', host, key)),
  };
};

const runs = Object.entries(m.runs);
const mob = m.runs.mobile;
if (mob && mob.transferKB.afterScroll > 2048) fails.push('18b: váha po scrollu na mobilu > 2 MB');
const cls = Object.fromEntries(runs.map(([k, r]) => {
  const s = r.cls?.scroll;
  if (s && s.sum > 0.1) fails.push(`CLS při scrollu ${k}: ${s.sum}`);
  return [k, s ? `součet ${s.sum} (okno ${s.maxWindow}, ${s.shifts} posunů)${s.sum > 0.1 ? ' → NE' : ''}${s.top?.length ? ' ' + JSON.stringify(s.top.slice(0, 2)) : ''}` : 'neměřeno'];
}));
const errs = Object.fromEntries(runs.map(([k, r]) => {
  if (r.errors?.length) fails.push(`18f ${k}: ${r.errors.length} chyb`);
  return [k, r.errors?.length ?? '?'];
}));
const nojs = Object.fromEntries(runs.filter(([k]) => k.startsWith('nojs')).map(([k, r]) => {
  const v = r.visibility;
  if (!v || v.error || v.hidden.length) fails.push(`bez JS ${k}: ${v?.error ?? v?.hidden.length + ' skrytých prvků'}`);
  return [k, v && !v.error ? { kontrolováno: v.checked, skryte: v.hidden, vynechano: v.skipped.map((s) => `${s.el} (${s.why})`) } : v];
}));

const out = {
  '18a Lighthouse mobil s GPU (medián 3)': lh('lighthouse'),
  ...Object.fromEntries(Object.keys(m).filter((k) => k.startsWith('lighthouse-')).map((k) => [`18a ${k} (fixture)`, lh(k)])),
  '18b váha po scrollu, mobil': mob && `${mob.transferKB.afterScroll} KB (${(mob.transferKB.afterScroll / 1024).toFixed(2)} MB) → ${mob.transferKB.afterScroll <= 2048 ? 'OK ≤ 2 MB' : 'NE'}`,
  '18d LCP prvek (Playwright)': Object.fromEntries(runs.map(([k, r]) => [k, r.lcp?.el])),
  '18f chyby konzole': errs,
  'CLS při scrollu 0 → 100 % (≤ 0,1)': cls,
  'bez JS: text a obrázky v main vidět': nojs,
  'délka (obrazovky) / piny / sticky': Object.fromEntries(runs.map(([k, r]) => [k, `${r.afterScroll?.screens} / ${r.afterScroll?.pinCount} / ${JSON.stringify(r.afterScroll?.sticky ?? []).slice(0, 120)}`])),
  'brána': fails.length ? fails : 'OK',
};
console.log(JSON.stringify(out, null, 1));
process.exit(fails.length ? 1 : 0);
