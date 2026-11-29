import { CORE, type ParamDef } from '../motion/schema';
import { hasShape } from './shapes';

/**
 * Kotvy 3D jádra. Sekce (nebo marker) nese data-core='{"x":0.4,"y":0.1,"s":1,"o":1,"shape":"sphere"}' (pole kotev
 * povoleno). Klíče, výchozí hodnoty a rozsahy: schema.ts → CORE.anchor (+ parametry tvaru CORE.shapes), popis
 * v EFFECTS.md → core. Kotvy definovat v src/data/*.ts a do markupu přes JSON.stringify.
 * Validace: číslo mimo rozsah → ořez + console.warn; neznámý klíč, tvar nebo materiál → console.warn a výchozí;
 * neplatný JSON → AnchorError (index.ts vypíše 1 console.error a nechá jen poster).
 * Pozice, scale, opacity, spin (podíl otáčení se scrollem) a materiál se mezi sousedními kotvami interpolují smoothstep(0.2, 0.8) (ease "linear" =
 * bez smoothstep); tvar morphuje se scrollem ve svém okně m.
 */
export type ShapeSpec = { name: string; params: Record<string, number> };
type Pose = { x: number; y: number; s: number; o: number };
type Anchor = Pose & {
  el: HTMLElement;
  shape: number;
  material: number;
  m: [number, number];
  mobile: Pose;
  at: number | null;
  linear: boolean;
  /** podíl otáčení se scrollem (0 = stojí) */
  spin: number;
};
/** Cíl objektu pro aktuální scroll. shapeA → shapeB podle morph, materiál matA → matB podle mt (0..1). */
export type Target = { x: number; y: number; s: number; o: number; spin: number; shapeA: number; shapeB: number; morph: number; matA: number; matB: number; mt: number };

export class AnchorError extends Error {}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const describe = (el: HTMLElement) => (el.id ? `#${el.id}` : `${el.tagName.toLowerCase()}${el.classList[0] ? '.' + el.classList[0] : ''}`);
/** výchozí mobilní y kotvy je aspoň tolik (horní ~třetina obrazovky) */
const MOBILE_MIN_Y = 0.55;
const DEF = Object.fromEntries(CORE.anchor.map((p) => [p.name, p])) as Record<string, ParamDef>;

export function createAnchors(pageMaterial: string) {
  const warn = (msg: string) => console.warn(`[core] ${msg}`);
  const shapes: ShapeSpec[] = [];
  const shapeIndex = new Map<string, number>();
  const materials: string[] = [];
  const page = CORE.materials[pageMaterial] ? pageMaterial : (warn(`data-core-material="${pageMaterial}" neznámý (${Object.keys(CORE.materials).join(' | ')}) → glass`), 'glass');

  const num = (def: ParamDef, v: unknown, where: string): number => {
    const d = Number(def.default);
    if (v === undefined || v === null || v === '') return d;
    const n = Number(v);
    if (!Number.isFinite(n)) { warn(`${where}: ${def.name}=${JSON.stringify(v)} není číslo → ${d}`); return d; }
    const c = Math.min(def.max ?? Infinity, Math.max(def.min ?? -Infinity, n));
    if (c !== n) warn(`${where}: ${def.name}=${n} mimo rozsah ${def.min}–${def.max} → ${c}`);
    return c;
  };
  const shapeOf = (k: Record<string, unknown>, where: string) => {
    let name = typeof k.shape === 'string' && k.shape ? k.shape : 'sphere';
    if (!hasShape(name)) { warn(`${where}: tvar "${name}" není v registru (registerShape) → sphere`); name = 'sphere'; }
    const defs = CORE.shapes[name] ?? [];
    const params: Record<string, number> = {};
    for (const d of defs) params[d.name] = num(d, k[d.name], where);
    // vlastní tvar bez schématu: číselné klíče, které nejsou klíči kotvy, jdou do tvaru tak, jak jsou
    if (!CORE.shapes[name]) for (const [key, v] of Object.entries(k)) if (!(key in DEF) && typeof v === 'number') params[key] = v;
    const id = `${name}:${JSON.stringify(params)}`;
    if (!shapeIndex.has(id)) { shapeIndex.set(id, shapes.length); shapes.push({ name, params }); }
    return shapeIndex.get(id)!;
  };
  const materialOf = (v: unknown, where: string) => {
    let name = typeof v === 'string' && v ? v : page;
    if (!CORE.materials[name]) { warn(`${where}: materiál "${name}" neznámý → ${page}`); name = page; }
    if (!materials.includes(name)) materials.push(name);
    return materials.indexOf(name);
  };

  function parse(el: HTMLElement): Anchor[] {
    let raw: unknown;
    try {
      raw = JSON.parse(el.dataset.core || '{}');
    } catch (e) {
      throw new AnchorError(`neplatný JSON v data-core na ${describe(el)}: ${(e as Error).message}`);
    }
    const list = (Array.isArray(raw) ? raw : [raw]) as Record<string, unknown>[];
    return list.map((k, i) => {
      const where = `kotva ${describe(el)}${list.length > 1 ? `[${i}]` : ''}`;
      const shapeKeys = new Set(Object.values(CORE.shapes).flat().map((d) => d.name));
      for (const key of Object.keys(k)) if (!(key in DEF) && !shapeKeys.has(key) && typeof k[key] !== 'number') warn(`${where}: neznámý klíč "${key}"`);
      const x = num(DEF.x, k.x, where), y = num(DEF.y, k.y, where), s = num(DEF.s, k.s, where), o = num(DEF.o, k.o, where);
      const mob = (k.mobile && typeof k.mobile === 'object' ? k.mobile : {}) as Record<string, unknown>;
      const mobile = {
        x: mob.x !== undefined ? num(DEF.x, mob.x, `${where} mobile`) : 0,
        // výchozí mobil: objekt v horní části obrazovky nad textem (text sekce bývá na mobilu uprostřed nebo dole),
        // ověřuje tools/probe-core.mjs (překryv ≤ 5 % plochy textu, nebo opacity ≤ 0.3) na 390×844 a 360×740
        y: mob.y !== undefined ? num(DEF.y, mob.y, `${where} mobile`) : Math.min(1.2, Math.max(MOBILE_MIN_Y, y + 0.25)),
        s: mob.s !== undefined ? num(DEF.s, mob.s, `${where} mobile`) : s * 0.6,
        o: mob.o !== undefined ? num(DEF.o, mob.o, `${where} mobile`) : o * 0.6,
      };
      const mDef = String(DEF.m.default).split(' ').map(Number) as [number, number];
      const m = (Array.isArray(k.m) && k.m.length === 2 && k.m.every((v) => Number.isFinite(Number(v)))
        ? [clamp01(Number(k.m[0])), clamp01(Number(k.m[1]))] : (k.m !== undefined && warn(`${where}: m musí být [od, do] → ${mDef}`), mDef)) as [number, number];
      return {
        el, x, y, s, o, m, mobile,
        shape: shapeOf(k, where),
        material: materialOf(k.material, where),
        at: k.at === undefined || k.at === null ? null : num(DEF.at, k.at, where),
        linear: k.ease === 'linear',
        spin: num(DEF.spin, k.spin, where),
      };
    });
  }

  const all = [...document.querySelectorAll<HTMLElement>('[data-core]')].flatMap(parse);
  if (!materials.includes(page)) materials.push(page);
  /** aktivní kotvy (bez `at` u nepinnutých sekcí) a jejich scroll pozice */
  let list: Anchor[] = [];
  let at: number[] = [];

  /**
   * Scroll, při kterém je kotva „doma“: střed sekce (nebo její první obrazovky) na středu okna.
   * Pinnutá sekce se měří přes pin-spacer; `at` = vh od začátku sekce.
   */
  function measure() {
    const vh = window.innerHeight;
    // kotva za koncem stránky (poslední sekce + krátká patička) by nikdy nebyla „doma“ → omezit na max. scroll
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - vh);
    const pos: number[] = [];
    list = all.filter((a) => {
      const pinned = !!a.el.parentElement?.classList.contains('pin-spacer');
      if (a.at !== null && !pinned && a.el.offsetHeight <= vh * 1.01) return false;
      const box = (pinned ? a.el.parentElement : a.el) as HTMLElement;
      const r = box.getBoundingClientRect();
      const top = r.top + window.scrollY;
      const p = Math.min(maxScroll, a.at !== null ? top + (a.at * vh) / 100 : Math.max(0, top + Math.min(r.height, vh) / 2 - vh / 2));
      // pojistka: kotvy musí jít po sobě (krátká sekce po pinu by jinak vyšla před konec pinu)
      // (víc kotev za koncem stránky skončí všechny na maxScroll; target() pak vezme poslední z nich)
      // celé px: scrollY je celé číslo, kotva na 3487.4 by při scrollY 3487 nebyla doma
      pos.push(Math.min(maxScroll, Math.max(Math.round(p), pos.length ? pos[pos.length - 1] + 1 : 0)));
      return true;
    });
    at = pos;
  }

  function target(scroll: number, mobile = false): Target {
    const n = list.length;
    if (!n) return { x: 0, y: 0, s: 1, o: 1, spin: 1, shapeA: 0, shapeB: 0, morph: 0, matA: 0, matB: 0, mt: 0 };
    let i = 0;
    while (i < n - 1 && scroll >= at[i + 1]) i++;
    const A = list[i];
    const B = list[Math.min(i + 1, n - 1)];
    const a = mobile ? A.mobile : A, b = mobile ? B.mobile : B;
    const last = i >= n - 1;
    const raw = last ? 0 : (scroll - at[i]) / Math.max(1, at[i + 1] - at[i]);
    const t = last ? 0 : B.linear ? clamp01(raw) : smoothstep(0.2, 0.8, raw);
    return {
      x: lerp(a.x, b.x, t),
      y: lerp(a.y, b.y, t),
      s: lerp(a.s, b.s, t),
      o: lerp(a.o, b.o, t),
      spin: lerp(A.spin, B.spin, t),
      shapeA: A.shape,
      shapeB: B.shape,
      morph: A.shape === B.shape || last ? 0 : smoothstep(B.m[0], B.m[1], raw),
      matA: A.material,
      matB: B.material,
      mt: A.material === B.material ? 0 : t,
    };
  }

  /** domovské pozice kotev (scroll) a jejich pózy – pro ověřovací nástroje (?probe) */
  const homes = () => list.map((a, i) => ({ el: describe(a.el), scroll: Math.round(at[i]), pose: { x: a.x, y: a.y, s: a.s, o: a.o }, mobile: a.mobile }));

  return { measure, target, homes, count: all.length, shapes, materials, page };
}
