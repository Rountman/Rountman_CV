// Vygeneruje EFFECTS.md ze schémat efektů: runtime src/scripts/motion/schema.ts + texty schema.docs.ts. Spouští se v prebuild.
//   node tools/gen-effects-doc.mjs           (Node 24: schema.ts se načte bez buildu, jen mazatelné typy)
//   node tools/gen-effects-doc.mjs --check   (exit 1, když EFFECTS.md neodpovídá schématům)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { EFFECTS as RUNTIME } from '../src/scripts/motion/schema.ts';
import { DOCS, CORE_DOCS } from '../src/scripts/motion/schema.docs.ts';
import { existsSync as costExists, readFileSync as costRead } from 'node:fs';
// cena inicializace (tools/probe-cost.mjs → tools/effect-cost.json): ms na 1 prvek, CPU 4×, medián 3 načtení
const COST_FILE = new URL('./effect-cost.json', import.meta.url);
const COST = costExists(COST_FILE) ? JSON.parse(costRead(COST_FILE, 'utf8')) : null;
const cost = (name) => { if (!COST) return '–'; const d = COST.desktop.effects[name], m = COST.mobil.effects[name]; return `${d ?? '–'} / ${m ?? '–'} ms`; };
import { CORE } from '../src/scripts/motion/schema.ts';

// sloučení runtime (schema.ts) + dokumentace (schema.docs.ts); chybějící nebo přebývající popis = chyba
const problems = [];
const EFFECTS = RUNTIME.map((r) => {
  const d = DOCS[r.name];
  if (!d) { problems.push(`${r.name}: chybí v schema.docs.ts`); return null; }
  const desc = (name) => {
    if (!(name in d.params)) problems.push(`${r.name}: parametr ${name} nemá popis`);
    return d.params[name] ?? '';
  };
  for (const k of Object.keys(d.params)) if (!r.params.some((p) => p.name === k)) problems.push(`${r.name}: popis neexistujícího parametru ${k}`);
  for (const v of r.variants) if (!(v in d.variants)) problems.push(`${r.name}: varianta '${v}' nemá popis`);
  for (const v of Object.keys(d.variants)) if (!r.variants.includes(v)) problems.push(`${r.name}: popis neexistující varianty '${v}'`);
  if (r.valueParam && !d.valueParam) problems.push(`${r.name}: valueParam nemá popis`);
  return {
    ...r,
    status: d.status, does: d.does, mobile: d.mobile, fallback: d.fallback, roles: d.roles, warning: d.warning,
    variants: r.variants.map((v) => ({ value: v, desc: d.variants[v] ?? '' })),
    valueParam: r.valueParam && { ...r.valueParam, desc: d.valueParam ?? '' },
    params: r.params.map((p) => ({ ...p, desc: desc(p.name) })),
  };
});
for (const k of Object.keys(DOCS)) if (!RUNTIME.some((r) => r.name === k)) problems.push(`schema.docs.ts: efekt ${k} není v schema.ts`);
if (problems.length) { console.error('gen-effects-doc: schéma a dokumentace nesedí\n  ' + problems.join('\n  ')); process.exit(1); }

const root = join(import.meta.dirname, '..');
const file = join(root, 'EFFECTS.md');
const code = (s) => '`' + s + '`';
const esc = (s) => String(s).replace(/\|/g, '\\|');
const range = (p) => (p.type !== 'number' ? '–' : `${p.min ?? '−∞'} – ${p.max ?? '∞'}`);
const def = (p) => (p.type === 'string' ? (p.default === '' ? '–' : code(p.default)) : String(p.default));
// první věta: tečka + mezera, před tečkou ne číslice ("1. snímek" není konec věty)
const firstSentence = (t) => (t.match(/^(.+?\D)\.(\s|$)/)?.[1] ?? t);
const runs = (e) => [e.when.desktop ? 'jen desktop (≥ 900 px)' : 'desktop i mobil', e.when.motion ? 'jen bez reduced motion' : 'i při reduced motion', e.needsFonts ? 'po fonts.ready' : 'hned'].join(', ');

const lines = [];
lines.push('# EFFECTS – knihovna efektů scroll-starteru');
lines.push('');
lines.push('> **Generováno z `src/scripts/motion/schema.ts` skriptem `tools/gen-effects-doc.mjs` (spouští se v `prebuild`). Ručně needitovat** – změny patří do schémat.');
lines.push('');
lines.push('Konvence: hlavní atribut = efekt, jeho hodnota = varianta (`data-horizontal="pin"`), nebo prázdná; výjimka `data-speed="k"` = jediné číslo. Parametr = `data-<efekt>-<param>`. Chybí / prázdný = výchozí hodnota; číslo mimo rozsah = ořez na min / max + `console.warn` (efekt běží dál); neplatné číslo = výchozí + `console.warn`. Parametr s proměnnou CSS se zapíše jako inline proměnná jen tehdy, když je atribut vyplněný (jinak platí CSS / tokeny webu). Role v markupu = prvky, které efekt hledá uvnitř sebe.');
lines.push('');
lines.push('Pořadí inicializace = pořadí v DOM (registr), každý prvek izolovaně: chyba jednoho = `console.error` s názvem efektu a statický prvek, ostatní běží.');
lines.push('');
lines.push('## Přehled');
lines.push('');
if (COST) { lines.push(`Cena init = čas inicializace efektu na 1 prvek bez čekajícího layoutu (\`npm run check:cost\`, \`tools/effect-cost.json\`, měřeno ${COST.date.slice(0, 10)}): desktop 1440×900 / mobil = emulace Lighthouse 412×823, CPU zpomalené 4×, medián ${COST.runs} načtení. Efekty se inicializují každý ve vlastní úloze (scheduler.yield / setTimeout 0), proto cena nad ~40 ms = vlastní long task.`); lines.push(''); }
lines.push('| Atribut | Varianty | Co dělá | Kdy běží | Cena init desktop / mobil | Stav |');
lines.push('|---|---|---|---|---|---|');
for (const e of EFFECTS) {
  const variants = e.valueParam ? `hodnota = ${e.valueParam.name} (${e.valueParam.default}, ${range(e.valueParam)})` : e.variants.length ? e.variants.map((v) => code(v.value === '' ? `${e.attr}` : `${e.attr}="${v.value}"`)).join(', ') : '–';
  lines.push(`| [${code(e.attr)}](#${e.name}) | ${variants} | ${esc(firstSentence(e.does))} | ${runs(e)} | ${cost(e.name)} | ${esc(e.status)} |`);
}
for (const e of EFFECTS) {
  lines.push('');
  lines.push(`## ${e.name}`);
  lines.push('');
  lines.push(`${code(e.attr)}${e.valueParam ? `="${e.valueParam.name}"` : ''} · ${runs(e)} · stav: ${e.status}`);
  lines.push('');
  lines.push(e.does);
  if (e.warning) {
    lines.push('');
    lines.push(`> **Pozor:** ${e.warning}`);
  }
  if (e.variants.length) {
    lines.push('');
    lines.push('**Varianty**');
    lines.push('');
    for (const v of e.variants) lines.push(`- ${code(v.value === '' ? e.attr : `${e.attr}="${v.value}"`)}: ${v.desc}`);
  }
  lines.push('');
  lines.push('**Parametry**');
  lines.push('');
  const params = [...(e.valueParam ? [{ ...e.valueParam, attr: `${e.attr}="…"` }] : []), ...e.params.map((p) => ({ ...p, attr: `${e.attr}-${p.name}` }))];
  if (!params.length) lines.push('– (žádné)');
  else {
    lines.push('| Atribut | Výchozí | Rozsah | Jednotka | Popis |');
    lines.push('|---|---|---|---|---|');
    for (const p of params) lines.push(`| ${code(p.attr)}${p.required ? ' (povinný)' : ''} | ${def(p)} | ${range(p)} | ${p.unit ?? '–'} | ${esc(p.desc)}${p.cssVar ? ` (CSS ${code(p.cssVar)}${p.cssVarOn === 'root' ? ' na :root' : ''}, jen když je vyplněný)` : ''} |`);
  }
  lines.push('');
  lines.push('**Role v markupu**');
  lines.push('');
  if (!e.roles.length) lines.push('– (efekt pracuje jen s prvkem samotným)');
  else for (const r of e.roles) lines.push(`- ${code(r.sel)}${r.required ? ' (povinná)' : ''}: ${r.desc}`);
  lines.push('');
  lines.push(`**Mobil (< 900 px):** ${e.mobile}`);
  lines.push('');
  lines.push(`**Fallback:** ${e.fallback}`);
  if (COST) {
    lines.push('');
    lines.push(`**Cena inicializace (1 prvek):** ${cost(e.name)} (desktop 1440×900 / mobil = emulace Lighthouse 412×823; CPU 4×, medián ${COST.runs} načtení; – = na tom zařízení neběží)`);
  }
}
// 3D jádro (globální vrstva mimo registr)
const coreDesc = (map, key, where) => { if (!(key in map)) problems.push(`core: ${where} ${key} nemá popis`); return map[key] ?? ''; };
const pdef = (p) => (p.type === 'pair' ? `[${p.default.split(' ').join(', ')}]` : p.type === 'object' ? '–' : p.default === '' ? '–' : p.type === 'string' ? code(p.default) : String(p.default));
const prange = (p) => (p.type === 'number' || p.type === 'pair' ? `${p.min ?? '−∞'} – ${p.max ?? '∞'}` : '–');
lines.push('');
lines.push('## core');
lines.push('');
lines.push(`${code(CORE.attr)} (kotvy, JSON) · globální vrstva mimo registr (\`src/scripts/core/\`) · stav: ${CORE_DOCS.status}`);
lines.push('');
lines.push(CORE_DOCS.does);
lines.push('');
lines.push('**Atributy canvasu**');
lines.push('');
lines.push('| Atribut | Výchozí | Popis |');
lines.push('|---|---|---|');
for (const p of CORE.canvas) lines.push(`| ${code(`data-core-${p.name}`)} | ${pdef(p)} | ${esc(coreDesc(CORE_DOCS.canvas, p.name, 'atribut'))} |`);
lines.push('');
lines.push('**Klíče kotvy** (JSON v `data-core`; kotvy definovat v `src/data/*.ts`, do markupu přes `JSON.stringify`)');
lines.push('');
lines.push('| Klíč | Výchozí | Rozsah | Jednotka | Popis |');
lines.push('|---|---|---|---|---|');
for (const p of CORE.anchor) lines.push(`| ${code(p.name)} | ${pdef(p)} | ${prange(p)} | ${p.unit ?? '–'} | ${esc(coreDesc(CORE_DOCS.anchor, p.name, 'klíč'))} |`);
lines.push('');
lines.push('**Předvolby materiálu** (barva = `--core-color` webu, `tint` = podíl barvy)');
lines.push('');
lines.push('| Předvolba | roughness | metalness | transmission (desktop / mobil) | ior | clearcoat (desktop / mobil) | opacity (desktop / mobil) | tint | env | světla (klíč / doplněk) | barva světel (klíč / doplněk) | Popis |');
lines.push('|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const [k, m] of Object.entries(CORE.materials)) lines.push(`| ${code(k)} | ${m.roughness} | ${m.metalness} | ${m.transmission} / ${m.transmissionMobile} | ${m.ior} | ${m.clearcoat} / ${m.clearcoatMobile} | ${m.opacity} / ${m.opacityMobile} | ${m.tint} | ${m.envMapIntensity} | ${m.keyLight} / ${m.fillLight} | ${m.keyColor} / ${m.fillColor} | ${esc(coreDesc(CORE_DOCS.materials, k, 'materiál'))} |`);
lines.push('');
lines.push('**Tvary** (registr `registerShape(name, fn)` v `src/scripts/core/shapes.ts`; všechny ze stejné mřížky vrcholů → morph mezi kotvami)');
lines.push('');
lines.push('| Tvar | Parametry (klíče kotvy: výchozí, rozsah) | Popis |');
lines.push('|---|---|---|');
for (const [k, ps] of Object.entries(CORE.shapes)) lines.push(`| ${code(k)} | ${ps.length ? ps.map((p) => `${code(p.name)} ${p.default} (${p.min}–${p.max}): ${esc(coreDesc(CORE_DOCS.shapeParams, `${k}.${p.name}`, 'parametr tvaru'))}`).join('; ') : '–'} | ${esc(coreDesc(CORE_DOCS.shapes, k, 'tvar'))} |`);
lines.push('');
lines.push('**Role v markupu**');
lines.push('');
for (const r of CORE_DOCS.roles) lines.push(`- ${code(r.sel)}${r.required ? ' (povinná)' : ''}: ${r.desc}`);
lines.push('');
lines.push(`**Mobil (< 900 px):** ${CORE_DOCS.mobile}`);
lines.push('');
lines.push(`**Fallback:** ${CORE_DOCS.fallback}`);
if (problems.length) { console.error('gen-effects-doc: schéma a dokumentace nesedí\n  ' + problems.join('\n  ')); process.exit(1); }
lines.push('');
const out = lines.join('\n');

if (process.argv.includes('--check')) {
  const cur = existsSync(file) ? readFileSync(file, 'utf8') : '';
  if (cur !== out) { console.error('gen-effects-doc: EFFECTS.md neodpovídá schématům (spusť node tools/gen-effects-doc.mjs)'); process.exit(1); }
  console.log('gen-effects-doc: EFFECTS.md aktuální');
} else {
  writeFileSync(file, out);
  console.log(`gen-effects-doc: EFFECTS.md (${EFFECTS.length} efektů, ${EFFECTS.reduce((a, e) => a + e.params.length + (e.valueParam ? 1 : 0), 0)} parametrů)`);
}
