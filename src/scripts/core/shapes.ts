/**
 * Registr tvarů 3D jádra. Tvar = funkce, která z jednotkové koule (pozice vrcholů SphereGeometry, po 3) spočítá
 * pozice tvaru pro vrcholy [from, to). Všechny tvary vznikají ze STEJNÉ mřížky (stejný počet a pořadí vrcholů),
 * takže morph mezi kotvami je lineární mix pozic (ShapeJob v scene.ts). Parametry tvaru = klíče kotvy
 * (schema.ts → CORE.shapes, validace v anchors.ts).
 *
 *   registerShape('jmeno', (p, base, out, from, to) => { … })   // vlastní tvar webu, před načtením scény
 *
 * Bez importů three.js (registr se dá použít i v lehkém index.ts).
 */
export type ShapeFn = (p: Record<string, number>, base: Float32Array, out: Float32Array, from: number, to: number) => void;

const SHAPES = new Map<string, ShapeFn>();
export const registerShape = (name: string, fn: ShapeFn) => { SHAPES.set(name, fn); };
export const hasShape = (name: string) => SHAPES.has(name);
export const getShape = (name: string) => SHAPES.get(name) ?? SHAPES.get('sphere')!;

const sgnPow = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);

registerShape('sphere', (_p, base, out, from, to) => {
  for (let i = from; i < to; i++) out[i] = base[i];
});

/** superkvadrika: x = cosⁿη·cosᵉω, y = sinⁿη, z = cosⁿη·sinᵉω (η = šířka, ω = délka vrcholu koule) */
registerShape('superellipsoid', (p, base, out, from, to) => {
  const e = p.e ?? 0.5, n = p.n ?? 0.5;
  for (let i = from; i < to; i += 3) {
    const x = base[i], y = base[i + 1], z = base[i + 2];
    const eta = Math.asin(Math.max(-1, Math.min(1, y)));
    const omega = Math.atan2(z, x);
    const ce = sgnPow(Math.cos(eta), n);
    out[i] = ce * sgnPow(Math.cos(omega), e);
    out[i + 1] = sgnPow(Math.sin(eta), n);
    out[i + 2] = ce * sgnPow(Math.sin(omega), e);
  }
});

/**
 * superbox: superelipsoid s poloosami (jako tvary čip / telefon / prohlížeč v CV apecka.com): bod ve směru vrcholu na
 * povrchu (|x/a|ⁿ + |y/b|ⁿ + |z/c|ⁿ)^(1/n) = 1; w, h, d = rozměry (koule = 2), n = exponent (2 = elipsoid, 8–14 =
 * deska / kvádr s plynule zaoblenými hranami). Zakřivení je rozložené do širšího pásu než u rounded-box, takže hrany
 * jsou hladké i na řídší mobilní síti.
 */
registerShape('superbox', (p, base, out, from, to) => {
  const a = (p.w ?? 1.6) / 2, b = (p.h ?? 1.6) / 2, c = (p.d ?? 1.6) / 2, n = p.n ?? 8;
  for (let i = from; i < to; i += 3) {
    const x = base[i], y = base[i + 1], z = base[i + 2];
    const f = Math.pow(Math.abs(x / a) ** n + Math.abs(y / b) ** n + Math.abs(z / c) ** n, 1 / n) || 1;
    out[i] = x / f; out[i + 1] = y / f; out[i + 2] = z / f;
  }
});

/** zaoblený kvádr: bod na povrchu ve směru vrcholu (bisekce na SDF zaobleného kvádru), rozměry w, h, d (koule = 2) */
registerShape('rounded-box', (p, base, out, from, to) => {
  const bx = (p.w ?? 1.6) / 2, by = (p.h ?? 1.6) / 2, bz = (p.d ?? 1.6) / 2;
  const r = Math.min(p.r ?? 0.25, bx, by, bz);
  const sdf = (x: number, y: number, z: number) => {
    const qx = Math.abs(x) - bx + r, qy = Math.abs(y) - by + r, qz = Math.abs(z) - bz + r;
    const ox = Math.max(qx, 0), oy = Math.max(qy, 0), oz = Math.max(qz, 0);
    return Math.hypot(ox, oy, oz) + Math.min(Math.max(qx, qy, qz), 0) - r;
  };
  const far = Math.hypot(bx, by, bz) + 0.01;
  for (let i = from; i < to; i += 3) {
    const x = base[i], y = base[i + 1], z = base[i + 2];
    let lo = 0, hi = far;
    for (let k = 0; k < 22; k++) {
      const mid = (lo + hi) / 2;
      if (sdf(x * mid, y * mid, z * mid) > 0) hi = mid; else lo = mid;
    }
    const t = (lo + hi) / 2;
    out[i] = x * t; out[i + 1] = y * t; out[i + 2] = z * t;
  }
});
