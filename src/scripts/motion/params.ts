import type { EffectSchema, ParamDef } from './schema';

/**
 * Čtení parametrů efektu z data-<efekt>-<param> podle schématu (schema.ts).
 *  - chybí / prázdné → výchozí hodnota
 *  - číslo mimo rozsah → ořez na min/max + console.warn (efekt běží dál)
 *  - neplatné číslo → výchozí hodnota + console.warn
 *  - cssVar: jen když je atribut vyplněný, zapíše se jako inline proměnná CSS (na prvek, nebo :root)
 *  - valueParam: hodnota hlavního atributu (data-speed="1.2")
 * Klíče výsledku jsou camelCase (scale-mobile → scaleMobile).
 */
export type Params = Record<string, number | string>;
const camel = (s: string) => s.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

export function readParams(el: HTMLElement, schema: EffectSchema): Params {
  const out: Params = {};
  const warn = (msg: string) => console.warn(`[motion] ${schema.name}: ${msg}`);
  const read = (def: ParamDef, attr: string) => {
    const raw = el.getAttribute(attr);
    const set = raw !== null && raw.trim() !== '';
    let v: number | string = def.default;
    if (set && def.type === 'number') {
      const n = Number(raw);
      if (!Number.isFinite(n)) warn(`${attr}="${raw}" není číslo → výchozí ${def.default}`);
      else {
        const lo = def.min ?? -Infinity, hi = def.max ?? Infinity;
        v = Math.min(hi, Math.max(lo, n));
        if (v !== n) warn(`${attr}="${raw}" mimo rozsah ${def.min}–${def.max}${def.unit ? ' ' + def.unit : ''} → ${v}`);
      }
    } else if (set) v = raw!.trim();
    if (!set && def.required) warn(`chybí povinný ${attr}`);
    out[camel(def.name)] = v;
    if (set && def.cssVar) {
      const target = def.cssVarOn === 'root' ? document.documentElement : el;
      target.style.setProperty(def.cssVar, def.type === 'number' && def.unit && def.unit !== '%' ? `${v}${def.unit}` : String(v));
    }
  };
  if (schema.valueParam) read(schema.valueParam, schema.attr);
  for (const def of schema.params) read(def, `${schema.attr}-${def.name}`);
  return out;
}

/** Inline proměnné CSS zapsané z parametrů (pro cleanup). */
export function clearCssVars(el: HTMLElement, schema: EffectSchema) {
  for (const def of schema.params) {
    if (!def.cssVar || !el.hasAttribute(`${schema.attr}-${def.name}`)) continue;
    (def.cssVarOn === 'root' ? document.documentElement : el).style.removeProperty(def.cssVar);
  }
}
