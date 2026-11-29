// Rychlá kontrola pro iteraci (NENÍ brána pro commit webu – tou je npm run gate, CLAUDE.md):
// build + snímky (desktop, mobil) + Lighthouse mobil s GPU 1× jen na stránkách změněných od posledního commitu,
// nebo na stránkách zadaných argumentem.
//
//   npm run gate:quick                 (změněné stránky podle git diff HEAD + nesledované soubory)
//   npm run gate:quick -- / /kontakt   (zadané stránky)
//
// Změna mimo src/pages (layout, skripty, styly, komponenty, data, astro.config) = všechny stránky z gate.config.json.
import { spawn, spawnSync } from 'node:child_process';
import { serveDist } from './static-server.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const config = JSON.parse(readFileSync(join(root, 'gate.config.json'), 'utf8'));
const argPages = process.argv.slice(2).filter((a) => a.startsWith('/'));
const t0 = Date.now();

let pages;
if (argPages.length) pages = config.pages.filter((p) => argPages.includes(p.path));
else {
  const git = (a) => spawnSync('git', a, { cwd: root, encoding: 'utf8' }).stdout.split('\n').map((s) => s.trim()).filter(Boolean);
  const changed = [...git(['diff', '--name-only', 'HEAD']), ...git(['ls-files', '--others', '--exclude-standard'])];
  const shared = changed.some((f) => /^(src\/(?!pages\/)|astro\.config|tsconfig|package\.json)/.test(f));
  const routes = changed.filter((f) => f.startsWith('src/pages/')).map((f) => '/' + f.replace(/^src\/pages\//, '').replace(/\.(astro|md)$/, '').replace(/(^|\/)index$/, ''));
  pages = shared ? config.pages : config.pages.filter((p) => routes.includes(p.path));
  console.log(`[gate:quick] změněno ${changed.length} souborů${shared ? ' (i sdílené → všechny stránky)' : ''}`);
}
if (!pages.length) { console.log('[gate:quick] žádná změněná stránka'); process.exit(0); }

const b = spawnSync('npm run build', { cwd: root, shell: true, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
if (b.status !== 0) { console.log(b.stdout, b.stderr); process.exit(1); }
const srv = await serveDist(join(root, 'dist'), 4450);
const base = srv.base;
for (const p of pages) {
  const a = ['tools/analyze.mjs', base + p.path, '--modes', 'desktop,mobile', '--lighthouse', '--lh-runs', '1', '--lh-nogpu-runs', '0', '--label', `quick-${p.label || 'main'}`];
  if (p.seo === false) a.push('--no-seo');
  // asynchronně: statický server běží ve stejném procesu
  const r = await new Promise((res) => { const ch = spawn(process.execPath, a, { cwd: root }); let stdout = ''; ch.stdout.on('data', (d) => { stdout += d; }); ch.on('close', () => res({ stdout })); });
  const g = /"median":\{[^}]*"perf":(\d+),"a11y":(\d+),"bp":(\d+),"seo":(\d+),"lcpMs":(\d+),"tbtMs":(\d+)/.exec(r.stdout ?? '');
  console.log(`${p.path.padEnd(20)} ${g ? `Perf ${g[1]} · A11y ${g[2]} · BP ${g[3]} · SEO ${g[4]} · LCP ${g[5]} ms · TBT ${g[6]} ms` : 'Lighthouse ?'} | snímky screens/localhost/sheet-*-quick-${p.label || 'main'}.jpg`);
}
srv.close();
console.log(`[gate:quick] ${Math.round((Date.now() - t0) / 1000)} s – jen pro iteraci, není to brána (npm run gate)`);
