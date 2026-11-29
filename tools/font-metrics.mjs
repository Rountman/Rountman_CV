// Metriky záložního písma pro libovolné písmo z briefu (Capsize) → objekt `fallback` pro FONTS v Base.astro.
//
//   node tools/font-metrics.mjs <soubor.woff2|ttf|otf | balíček fontsource> [--fallback arial|helvetica|system]
//                               [--family "Archivo"]
//   příklad: node tools/font-metrics.mjs @fontsource-variable/archivo
//
// Postup: @capsizecss/unpack vyčte metriky ze souboru písma (unitsPerEm, ascent, descent, lineGap, xWidthAvg),
// @capsizecss/metrics dodá metriky systémového písma, @capsizecss/core (createFontStack) spočítá size-adjust,
// ascent-override, descent-override a line-gap-override, aby záložní písmo zabíralo stejné místo jako písmo
// z briefu (menší posun layoutu při výměně písma, font-display: swap).
// U balíčku fontsource se vezme latin soubor řezu normal (u variabilních písem osa wdth, jinak wght / 400).
// Záloha bez Capsize (vlastní měření canvasem) se nepoužívá, dokud Capsize funguje; kdyby selhal, skript skončí
// chybou s důvodem.
import { fromFile } from '@capsizecss/unpack/fs'; // unpack 4.x: souborové API v podcestě /fs
import { createFontStack } from '@capsizecss/core';
import arial from '@capsizecss/metrics/arial';
import helveticaNeue from '@capsizecss/metrics/helveticaNeue';
import { existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { createRequire } from 'node:module';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const input = args.find((a) => !a.startsWith('--') && args[args.indexOf(a) - 1]?.startsWith('--') !== true);
if (!input) { console.error('Použití: node tools/font-metrics.mjs <soubor písma | balíček fontsource> [--fallback arial|helvetica] [--family Název]'); process.exit(1); }

// soubor písma: cesta, nebo balíček fontsource → latin normal
function resolveFile(spec) {
  if (existsSync(spec)) return spec;
  const require = createRequire(join(process.cwd(), 'package.json'));
  const dir = join(dirname(require.resolve(`${spec}/package.json`)), 'files');
  const files = readdirSync(dir).filter((f) => /-latin-.*normal\.woff2$/.test(f) && !/-latin-ext-/.test(f));
  const pick = files.find((f) => /-wdth-normal/.test(f)) ?? files.find((f) => /-wght-normal/.test(f)) ?? files.find((f) => /-400-normal/.test(f)) ?? files[0];
  if (!pick) throw new Error(`v ${dir} není latin soubor normal`);
  return join(dir, pick);
}

const FALLBACKS = {
  arial: { metrics: arial, local: ['Arial', 'ArialMT', 'Liberation Sans', 'Arimo'] },
  helvetica: { metrics: helveticaNeue, local: ['Helvetica Neue', 'Helvetica', 'Arial'] },
};
const fb = FALLBACKS[opt('fallback', 'arial')];
if (!fb) { console.error(`neznámý fallback (arial | helvetica)`); process.exit(1); }

const file = resolveFile(input);
let metrics;
try {
  metrics = await fromFile(file);
} catch (e) {
  console.error(`Capsize nevyčetl metriky z ${file}: ${e.message}`);
  process.exit(1);
}
// název rodiny bez řezu (variabilní písmo hlásí výchozí instanci, např. „Archivo SemiBold“)
const family = opt('family', metrics.familyName.replace(/ Variable$/, '').replace(/ (Thin|ExtraLight|Light|Regular|Medium|SemiBold|Bold|ExtraBold|Black)$/i, ''));
const { fontFaces } = createFontStack([{ ...metrics, familyName: family }, fb.metrics], { fontFaceFormat: 'styleObject' });
const face = fontFaces[0]['@font-face'];
const out = {
  for: family,
  family: `${family} Fallback`,
  local: fb.local,
  sizeAdjust: face.sizeAdjust,
  ascentOverride: face.ascentOverride,
  descentOverride: face.descentOverride,
  lineGapOverride: face.lineGapOverride,
};
console.error(`zdroj: ${file}\nmetriky: unitsPerEm ${metrics.unitsPerEm}, ascent ${metrics.ascent}, descent ${metrics.descent}, lineGap ${metrics.lineGap}, xWidthAvg ${metrics.xWidthAvg}\nfallback: ${fb.metrics.familyName}`);
console.log(JSON.stringify(out, null, 2));
