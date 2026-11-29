// Hlídá, že mobilní hranice je v celém projektu jedna: --bp-mobile (tokens.css) = BP_MOBILE (bp.ts)
// = každé (min-width: …px) / (max-width: …px) v src/**/*.css a *.astro.
// Jiná šířka v @media je chyba, pokud řádek nenese komentář `bp-ok` (záměrná výjimka s důvodem).
//   node tools/check-bp.mjs        (spouští se automaticky jako prebuild)
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = join(import.meta.dirname, '..');
const token = Number(readFileSync(join(root, 'src/styles/tokens.css'), 'utf8').match(/--bp-mobile:\s*(\d+)px/)?.[1]);
const ts = Number(readFileSync(join(root, 'src/scripts/bp.ts'), 'utf8').match(/BP_MOBILE\s*=\s*(\d+)/)?.[1]);
const errors = [];
if (!token || token !== ts) errors.push(`tokens.css --bp-mobile (${token}) ≠ bp.ts BP_MOBILE (${ts})`);

const walk = (d) => readdirSync(d).flatMap((f) => {
  const p = join(d, f);
  return statSync(p).isDirectory() ? walk(p) : /\.(css|astro)$/.test(f) ? [p] : [];
});
for (const file of walk(join(root, 'src'))) {
  readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
    if (!/@media/.test(line) || /bp-ok/.test(line)) return;
    for (const [, kind, v] of line.matchAll(/(min|max)-width:\s*([\d.]+)px/g)) {
      const ok = kind === 'min' ? Number(v) === token : Number(v) === token - 0.02;
      if (!ok) errors.push(`${relative(root, file)}:${i + 1}  ${kind}-width: ${v}px (čekám ${kind === 'min' ? token : token - 0.02}px)`);
    }
  });
}
if (errors.length) {
  console.error('check-bp: mobilní hranice nesedí s tokenem\n  ' + errors.join('\n  '));
  process.exit(1);
}
console.log(`check-bp: ok (--bp-mobile ${token}px)`);
