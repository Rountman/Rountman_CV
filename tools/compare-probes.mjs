// Klíčová čísla z výstupů probe a analyze (screens/<host>/*.json) pro srovnání před / po změně knihovny.
//   node tools/compare-probes.mjs snapshot <název> [host]     → screens/<host>/<název>/summary.json
//   node tools/compare-probes.mjs diff <před> <po> [host]     → tabulka rozdílů (exit 1, když se liší)
// Porovnávají se jen deterministické hodnoty (geometrie, snímky, počty, chyby, CLS při scrollu probe);
// Lighthouse a časová osa načítání se vypíšou, ale do shody se nepočítají (kolísají mezi běhy).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const [cmd, a, b, hostArg] = process.argv.slice(2);
const host = (cmd === 'snapshot' ? b : hostArg) || 'localhost';
const dir = join(import.meta.dirname, '..', 'screens', host);
const J = (f) => (existsSync(join(dir, f)) ? JSON.parse(readFileSync(join(dir, f), 'utf8')) : null);

function collect() {
  const out = { exact: {}, info: {} };
  const E = (k, v) => { out.exact[k] = v; };
  const I = (k, v) => { out.info[k] = v; };
  const px = J('probe-parallax.json');
  if (px) {
    px.modes.desktop?.mid?.forEach((m) => E(`parallax k${m.k}: start/mid/end`, `${m.start} / ${m.mid} / ${m.end}`));
    px.modes.desktop?.inner?.forEach((m, i) => E(`parallax-inner #${i + 1}: rezerva px`, m.minMarginPx));
    for (const md of ['mobile', 'reduced']) E(`parallax ${md}: stojí`, px.modes[md] ? !px.fails.some((f) => f.startsWith(md)) : null);
  }
  for (const f of ['probe-horizontal-playground.json', 'probe-horizontal-playground-pin.json']) {
    const h = J(f);
    if (!h) continue;
    const tag = f.includes('pin') ? 'pin' : 'pg';
    h.modes.desktop?.sizes.forEach((s) => s.sections.forEach((x) => E(`horizontal ${tag} ${x.id} ${s.size}: délka/vzorec, Δfokus, počítadlo, mezera`, `${x.sceneLen}/${x.expectLen}, ${x.end.lastMinusFocus}, ${x.end.counter}, ${x.halfScreenPast.gap}`)));
    for (const md of ['mobile', 'reduced']) h.modes[md]?.sections?.forEach((x) => E(`horizontal ${tag} ${md} ${x.id}: pod sebou`, x.stacked && !x.on));
  }
  const hz = J('probe-herozoom.json');
  if (hz) {
    for (const md of ['desktop', 'mobile']) hz.modes[md]?.points?.forEach((p) => E(`hero-zoom ${md} ${p.pct} %: scale/wdth/op/blur`, `${p.got.scale}/${p.got.wdth}/${p.got.opacity}/${p.got.blur}`));
    for (const md of ['desktop', 'mobile']) { E(`hero-zoom ${md}: ScrollTrigger`, JSON.stringify(hz.modes[md]?.st)); I(`hero-zoom ${md}: CLS při efektu`, hz.modes[md]?.clsDuringEffect); }
    E('hero-zoom reduced: statický', hz.modes.reduced?.state && !hz.modes.reduced.state.on);
  }
  const sc = J('probe-scenes.json');
  if (sc) {
    E('scenes desktop: výška / ScrollTrigger', `${sc.modes.desktop?.height} / ${JSON.stringify(sc.modes.desktop?.st)}`);
    sc.modes.desktop?.holds?.forEach((h) => E(`scenes držení ${h.scene}: op/blur/scale/text/počítadlo`, `${h.opacity}/${h.blur}/${h.scale}/${h.textTop}–${h.textBottom}/${h.counter}`));
    E('scenes vjezd: 1. scéna', sc.modes.desktop?.entry?.map((e) => e.first.opacity).join('/'));
    for (const md of ['mobile', 'reduced']) E(`scenes ${md}: opacity`, sc.modes[md]?.scenes?.map((s) => s.opacity).join('/'));
  }
  const fr = J('probe-frames.json');
  if (fr) {
    for (const md of ['desktop', 'mobile']) {
      const m = fr.modes[md];
      if (!m) continue;
      E(`frames ${md}: ScrollTrigger`, JSON.stringify(m.st));
      E(`frames ${md}: snímky 0/50/100`, m.points?.map((p) => p.frame).join('/'));
      E(`frames ${md}: sada (požadavků / cizí)`, `${m.set?.requested} / ${m.set?.wrongSet}`);
      I(`frames ${md}: 1. požadavek (vůči vjezdu)`, m.firstRequest?.vsEntry ?? -m.firstRequest?.screensBefore);
      I(`frames ${md}: časová osa`, JSON.stringify(m.loadTimeline));
    }
    if (fr.modes.mobile?.weightKB) E('frames mobil: váha sada / celkem KB', `${fr.modes.mobile.weightKB.sequence} / ${fr.modes.mobile.weightKB.total}`);
    for (const md of ['reduced', 'nojs', 'nojs-mobile']) E(`frames ${md}: požadavků na sekvenci`, fr.modes[md]?.sequenceRequests);
  }
  const m = J('metrics.json');
  if (m) {
    for (const [k, r] of Object.entries(m.runs)) {
      E(`analyze ${k}: obrazovky / piny / chyby`, `${r.afterScroll?.screens} / ${r.afterScroll?.pinCount} / ${r.errors?.length}`);
      E(`analyze ${k}: sticky`, (r.afterScroll?.sticky ?? []).map((x) => `${x.cls}@${x.startPct}:${x.screens}`).join(', '));
      I(`analyze ${k}: přenos KB`, r.transferKB?.afterScroll);
      I(`analyze ${k}: CLS při scrollu`, r.cls?.scroll?.sum ?? null);
      if (r.visibility) E(`analyze ${k}: bez JS kontrolováno / skryto`, `${r.visibility.checked} / ${r.visibility.hidden.length}`);
    }
    for (const k of Object.keys(m).filter((x) => x.startsWith('lighthouse'))) {
      const g = m[k].gpu?.median;
      if (g) I(`${k}: Perf/A11y/BP/SEO, TBT`, `${g.perf}/${g.a11y}/${g.bp}/${g.seo}, ${g.tbtMs} ms`);
    }
  }
  return out;
}

if (cmd === 'snapshot') {
  const d = join(dir, a);
  mkdirSync(d, { recursive: true });
  const s = { date: new Date().toISOString(), ...collect() };
  writeFileSync(join(d, 'summary.json'), JSON.stringify(s, null, 2));
  console.log(`→ ${join(d, 'summary.json')} (${Object.keys(s.exact).length} přesných hodnot, ${Object.keys(s.info).length} informativních)`);
} else if (cmd === 'diff') {
  const A = JSON.parse(readFileSync(join(dir, a, 'summary.json'), 'utf8'));
  const B = JSON.parse(readFileSync(join(dir, b, 'summary.json'), 'utf8'));
  const keys = [...new Set([...Object.keys(A.exact), ...Object.keys(B.exact)])];
  const diffs = keys.filter((k) => JSON.stringify(A.exact[k]) !== JSON.stringify(B.exact[k]));
  console.log(`přesné hodnoty: ${keys.length}, shodných ${keys.length - diffs.length}, rozdílných ${diffs.length}`);
  for (const k of diffs) console.log(`  ≠ ${k}\n      ${a}: ${JSON.stringify(A.exact[k])}\n      ${b}: ${JSON.stringify(B.exact[k])}`);
  console.log('informativní (kolísají mezi běhy):');
  for (const k of [...new Set([...Object.keys(A.info), ...Object.keys(B.info)])]) console.log(`  ${k}: ${JSON.stringify(A.info[k])} → ${JSON.stringify(B.info[k])}`);
  process.exit(diffs.length ? 1 : 0);
} else {
  console.log('Použití: node tools/compare-probes.mjs snapshot <název> | diff <před> <po>');
  process.exit(1);
}
