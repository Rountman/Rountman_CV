// Jedna brána: build → vlastní statický server nad dist/ → check:motion (analyze) na všech stránkách z gate.config.json → všechny
// probe → souhrn. Výstup: jedna tabulka po stránkách a kritériích + probe, PROŠLO / NEPROŠLO, exit 0 / 1.
//
//   npm run gate                    (node tools/gate.mjs [--no-build] [--config gate.config.json] [--port 4400])
//
// Kritéria každé stránky (brána 18a–f, CLAUDE.md):
//   Lighthouse mobil s GPU (medián gpuRuns): Perf ≥ 90, A11y / BP ≥ 95, SEO ≥ 95 (jen seo: true); TBT ≤ rozpočet
//   (tbtBudget, výchozí 150 ms); Perf bez GPU ≥ nogpuPerfMin (je-li zadané); LCP prvek (výpis)
//   chyby konzole 0 ve všech režimech; CLS při scrollu ≤ 0,1 v každém změřeném režimu; bez JS nic skrytého
// Navíc typ web: rozpočet scrollu (GSAP piny ≤ 2, piny + sticky scény ≤ 10 obrazovek na desktopu, délka stránky),
//   váha po celém scrollu na mobilu podle version (efektivni ≤ 2 MB, plna ≤ 6 MB), preloader 18e (probe-preloader).
// Fixture tyto rozpočty nemají. Probe: exit 0 = OK. Výsledek: screens/<host>/gate.md a gate.json.
// Sitemap a robots.txt (po buildu, všechny stránky): stránka s meta robots noindex v dist/ není v sitemap-*.xml,
//   ostatní stránky z configu v ní jsou; dist/robots.txt má řádek Sitemap: … sitemap-index.xml.
import { spawn, spawnSync } from 'node:child_process';
import { serveDist } from './static-server.mjs';
import { readFileSync, writeFileSync, existsSync, rmSync, readdirSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const root = join(import.meta.dirname, '..');
const config = JSON.parse(readFileSync(join(root, opt('config', 'gate.config.json')), 'utf8'));
const host = 'localhost';
const OUT = join(root, 'screens', host);
const t0 = Date.now();
const times = {};
const log = (m) => console.log(`[gate] ${m}`);
const fmt = (ms) => `${Math.floor(ms / 60000)} min ${Math.round((ms % 60000) / 1000)} s`;
const LIMIT_KB = { efektivni: 2048, plna: 6144 };

// asynchronně: statický server běží ve stejném procesu a musí odpovídat i během měření
const run = (cmdArgs, label) => new Promise((resolve) => {
  const t = Date.now();
  const ch = spawn(process.execPath, cmdArgs, { cwd: root });
  let out = '';
  ch.stdout.on('data', (d) => { out += d; });
  ch.stderr.on('data', (d) => { out += d; });
  const timer = setTimeout(() => ch.kill(), 25 * 60000);
  ch.on('close', (code) => { clearTimeout(timer); times[label] = Date.now() - t; resolve({ code: code ?? 1, out }); });
});

// 1. build
if (!args.includes('--no-build')) {
  log('build…');
  const t = Date.now();
  const b = spawnSync('npm run build', { cwd: root, shell: true, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  times.build = Date.now() - t;
  if (b.status !== 0) { console.log(b.stdout, b.stderr); log('build selhal → NEPROŠLO'); process.exit(1); }
}

// 1b. sitemap a robots.txt (z HTML v dist/: noindex = meta robots, jeden zdroj pravdy s Base.astro)
const sitemap = (() => {
  const dist = join(root, 'dist');
  const fails = [];
  const files = existsSync(dist) ? readdirSync(dist).filter((f) => /^sitemap-\d+\.xml$/.test(f)) : [];
  if (!files.length) fails.push('chybí dist/sitemap-*.xml (@astrojs/sitemap v astro.config.mjs)');
  const base = (process.env.BASE_PATH || '/').replace(/\/?$/, '/');
  const locs = files.flatMap((f) => [...readFileSync(join(dist, f), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)])
    .map((x) => { let path = new URL(x[1]).pathname; if (base !== '/' && path.startsWith(base)) path = '/' + path.slice(base.length); return path.replace(/\/$/, '') || '/'; });
  const noindex = [];
  for (const pg of config.pages) {
    const html = join(dist, pg.path === '/' ? '' : pg.path, 'index.html');
    if (!existsSync(html)) continue;
    const isNo = /<meta\s+name=["']robots["']\s+content=["'][^"']*noindex/i.test(readFileSync(html, 'utf8'));
    const inMap = locs.includes(pg.path.replace(/\/$/, '') || '/');
    if (isNo) noindex.push(pg.path);
    if (isNo && inMap) fails.push(`${pg.path} má noindex, ale je v sitemap`);
    if (!isNo && files.length && !inMap) fails.push(`${pg.path} bez noindex chybí v sitemap`);
  }
  const robots = existsSync(join(dist, 'robots.txt')) ? readFileSync(join(dist, 'robots.txt'), 'utf8') : '';
  if (!/^Sitemap:\s*\S+sitemap-index\.xml\s*$/m.test(robots)) fails.push('dist/robots.txt bez řádku Sitemap: …/sitemap-index.xml');
  return { urls: locs.length, noindex, fails, ok: !fails.length };
})();
log(`sitemap: ${sitemap.urls} URL, noindex mimo sitemap: ${sitemap.noindex.join(', ') || '–'}${sitemap.ok ? '' : ' | ' + sitemap.fails.join('; ')}`);

// 2. vlastní statický server nad dist/ (astro preview nejde spustit dvakrát pro jeden projekt)
const srv = await serveDist(join(root, 'dist'), Number(opt('port', 4400)));
const base = srv.base;
const stop = () => { try { srv.close(); } catch {} };
log(`server ${base}`);

// 3. měření stránek (postupně: Lighthouse nesmí běžet pod zátěží)
mkdirSync(OUT, { recursive: true });
if (existsSync(join(OUT, 'metrics.json'))) rmSync(join(OUT, 'metrics.json'));
for (const p of config.pages) {
  const modes = [...new Set([...(p.modes ?? ['desktop', 'mobile']), ...(p.type === 'web' ? ['desktop', 'mobile'] : [])])];
  const a = ['tools/analyze.mjs', base + p.path, '--modes', modes.join(','), '--lighthouse', '--lh-runs', String(p.lighthouse?.gpuRuns ?? 3), '--lh-nogpu-runs', String(p.lighthouse?.nogpuRuns ?? 0)];
  if (p.label) a.push('--label', p.label);
  if (p.seo === false) a.push('--no-seo');
  log(`analyze ${p.path} (${modes.join(', ')})…`);
  const r = await run(a, `analyze ${p.path}`);
  if (r.code !== 0) log(`analyze ${p.path} exit ${r.code}`);
}
// preloader jen u typu web
const preloader = {};
for (const p of config.pages.filter((x) => x.type === 'web')) {
  log(`preloader ${p.path}…`);
  const r = await run(['tools/probe-preloader.mjs', base + p.path], `preloader ${p.path}`);
  let j = null; try { j = JSON.parse(r.out.slice(r.out.indexOf('{'))); } catch {}
  preloader[p.path] = { ok: r.code === 0, fails: j?.fails ?? [r.out.slice(-300)] };
}

// 4. probe
const probes = [];
for (const pr of config.probes ?? []) {
  log(`probe ${pr.name}…`);
  const r = await run(pr.args.map((x) => x.replaceAll('{base}', base)), `probe ${pr.name}`);
  const lines = r.out.trim().split('\n');
  const failLines = lines.filter((l) => /FAIL|"fails": \[\s*"/.test(l)).slice(0, 4).map((l) => l.trim().slice(0, 200));
  probes.push({ name: pr.name, ok: r.code === 0, ms: times[`probe ${pr.name}`], detail: r.code === 0 ? (lines.filter((l) => /^OK \(varování/.test(l.trim())).at(-1)?.trim().slice(3) ?? '') : (failLines.join(' | ') || lines.slice(-3).join(' | ').slice(0, 300)) });
}
stop();

// 5. vyhodnocení
const m = JSON.parse(readFileSync(join(OUT, 'metrics.json'), 'utf8'));
const lcpEl = (key) => {
  const dir = join(root, 'screens-raw', host, key);
  if (!existsSync(dir)) return '?';
  const f = readdirSync(dir).filter((x) => x.startsWith('gpu') && x.endsWith('.json'))[0];
  if (!f) return '?';
  const r = JSON.parse(readFileSync(join(dir, f), 'utf8'));
  const it = r.audits['lcp-breakdown-insight']?.details?.items?.find((i) => i.type === 'node') ?? r.audits['largest-contentful-paint-element']?.details?.items?.[0]?.items?.[0]?.node;
  return it?.selector?.split(' > ').slice(-2).join(' > ') ?? '?';
};
const rows = [];
const allFails = [];
for (const p of config.pages) {
  const fails = [];
  const lkey = p.label ? `lighthouse-${p.label}` : 'lighthouse';
  const L = m[lkey];
  const g = L?.gpu?.median, n = L?.nogpu?.median;
  const budget = p.tbtBudget ?? 150;
  if (!g) fails.push('Lighthouse chybí');
  else {
    if (g.perf < 90) fails.push(`Perf ${g.perf} < 90`);
    if (g.a11y < 95) fails.push(`A11y ${g.a11y} < 95`);
    if (g.bp < 95) fails.push(`BP ${g.bp} < 95`);
    if (p.seo !== false && g.seo < 95) fails.push(`SEO ${g.seo} < 95`);
    if (g.tbtMs > budget) fails.push(`TBT ${g.tbtMs} ms > rozpočet ${budget} ms`);
  }
  if (p.nogpuPerfMin && n && n.perf < p.nogpuPerfMin) fails.push(`Perf bez GPU ${n.perf} < ${p.nogpuPerfMin}`);
  const runKeys = (p.modes ?? []).map((mo) => `${mo}${p.label ? '-' + p.label : ''}`).filter((k) => m.runs[k]);
  const errs = runKeys.reduce((a, k) => a + (m.runs[k].errors?.length ?? 0), 0);
  if (errs) fails.push(`${errs} chyb konzole (${runKeys.filter((k) => m.runs[k].errors?.length).join(', ')})`);
  const clsMax = Math.max(0, ...runKeys.map((k) => m.runs[k].cls?.scroll?.sum ?? 0));
  if (clsMax > 0.1) fails.push(`CLS při scrollu ${clsMax} > 0,1`);
  const nojsKeys = runKeys.filter((k) => k.startsWith('nojs'));
  const hidden = nojsKeys.reduce((a, k) => a + (m.runs[k].visibility?.hidden?.length ?? 0), 0);
  if (hidden) fails.push(`bez JS ${hidden} skrytých prvků`);
  const dk = `desktop${p.label ? '-' + p.label : ''}`, mk = `mobile${p.label ? '-' + p.label : ''}`;
  const d = m.runs[dk]?.afterScroll, mobKB = m.runs[mk]?.transferKB?.afterScroll;
  let budgetCell = '–', weightCell = mobKB != null ? `${mobKB} KB` : '–', preCell = '–';
  if (p.type === 'web') {
    const ctrl = d ? +(d.pinScreens + (d.sticky ?? []).reduce((a, s) => a + s.screens, 0)).toFixed(1) : null;
    budgetCell = d ? `piny ${d.pinCount}/2, řízený ${ctrl}/10 obr., délka ${d.screens} obr.` : 'neměřeno';
    if (!d) fails.push('rozpočet scrollu neměřen (chybí desktop)');
    else {
      if (d.pinCount > 2) fails.push(`rozpočet scrollu: ${d.pinCount} GSAP piny > 2`);
      if (ctrl > 10) fails.push(`rozpočet scrollu: řízený scroll ${ctrl} obrazovek > 10 (piny ${d.pinScreens} + sticky scény)`);
    }
    const lim = LIMIT_KB[p.version ?? 'efektivni'];
    weightCell = `${mobKB ?? '?'} / ${lim} KB (${p.version ?? 'efektivni'})`;
    if (mobKB == null) fails.push('váha po scrollu na mobilu neměřena');
    else if (mobKB > lim) fails.push(`váha po scrollu na mobilu ${mobKB} KB > ${lim} KB (${p.version ?? 'efektivni'})`);
    preCell = preloader[p.path]?.ok ? 'OK' : 'NE';
    if (!preloader[p.path]?.ok) fails.push(`preloader 18e: ${(preloader[p.path]?.fails ?? ['neměřeno']).join('; ')}`);
  }
  rows.push({
    page: p.path, type: p.type,
    lh: g ? `${g.perf} · ${g.a11y} · ${g.bp} · ${p.seo === false ? '(' + g.seo + ')' : g.seo}` : '–',
    tbt: g ? `${g.tbtMs} / ${budget} ms` : '–',
    lcp: g ? `${g.lcpMs} ms ${lcpEl(lkey)}` : '–',
    errs, cls: clsMax, nojs: nojsKeys.length ? `${hidden} skrytých` : '–', weight: weightCell, budget: budgetCell, preloader: preCell,
    ok: !fails.length, fails,
  });
  allFails.push(...fails.map((f) => `${p.path}: ${f}`));
}
for (const pr of probes) if (!pr.ok) allFails.push(`probe ${pr.name}: ${pr.detail}`);
for (const f of sitemap.fails) allFails.push(`sitemap: ${f}`);

const total = Date.now() - t0;
const L = [];
L.push(`# Brána – ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`);
L.push('');
L.push('| Stránka | Typ | Perf · A11y · BP · SEO | TBT / rozpočet | LCP | Chyby | CLS scroll | Bez JS | Váha mobil | Rozpočet scrollu | Preloader | Výsledek |');
L.push('|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const r of rows) L.push(`| \`${r.page}\` | ${r.type} | ${r.lh} | ${r.tbt} | ${r.lcp} | ${r.errs} | ${r.cls} | ${r.nojs} | ${r.weight} | ${r.budget} | ${r.preloader} | ${r.ok ? 'OK' : 'NE: ' + r.fails.join('; ')} |`);
L.push('');
L.push('| Probe | Výsledek | Doba |');
L.push('|---|---|---|');
for (const pr of probes) L.push(`| ${pr.name} | ${pr.ok ? 'OK' + (pr.detail ? ' ' + pr.detail : '') : 'NE: ' + pr.detail} | ${fmt(pr.ms)} |`);
L.push('');
L.push(`Sitemap: ${sitemap.ok ? 'OK' : 'NE: ' + sitemap.fails.join('; ')} (${sitemap.urls} URL; noindex mimo sitemap: ${sitemap.noindex.map((x) => '`' + x + '`').join(', ') || '–'}; robots.txt s řádkem Sitemap)`);
L.push('');
L.push(`Doba běhu: ${fmt(total)} (build ${fmt(times.build ?? 0)}, měření stránek ${fmt(Object.entries(times).filter(([k]) => k.startsWith('analyze')).reduce((a, [, v]) => a + v, 0))}, probe ${fmt(probes.reduce((a, p) => a + p.ms, 0))})`);
L.push('');
L.push(allFails.length ? `**NEPROŠLO** (${allFails.length})\n\n${allFails.map((f) => `- ${f}`).join('\n')}` : '**PROŠLO**');
const md = L.join('\n');
writeFileSync(join(OUT, 'gate.md'), md + '\n');
writeFileSync(join(OUT, 'gate.json'), JSON.stringify({ date: new Date().toISOString(), totalMs: total, times, rows, probes, sitemap, fails: allFails, ok: !allFails.length }, null, 2));
console.log('\n' + md);
process.exit(allFails.length ? 1 : 0);
