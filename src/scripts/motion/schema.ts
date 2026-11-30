/**
 * Schémata efektů – RUNTIME: atribut, varianty, parametry (data-<efekt>-<param>) s výchozí hodnotou, rozsahem,
 * jednotkou a cssVar, kdy efekt běží. Importuje ho klient (registry.ts, params.ts), proto tu nejsou žádné texty:
 * popisy, mobil, fallback, stav a role jsou v schema.docs.ts (čte jen tools/gen-effects-doc.mjs → EFFECTS.md).
 *
 * Pravidla souboru: žádné importy a jen mazatelné typy (type, interface, as const; žádné enum, namespace,
 * parameter properties), aby ho Node 24 načetl bez buildu (type stripping).
 *
 * Konvence atributů:
 *  - hlavní atribut = efekt, jeho hodnota = varianta (data-horizontal="pin"), nebo prázdná
 *    (výjimka: data-speed="k" = jediné číslo, viz valueParam)
 *  - parametr = data-<efekt>-<param> (data-horizontal-hold="0.3"); mimo rozsah = ořez na min/max + console.warn
 *  - cssVar: parametr se nastaví jako inline proměnná CSS na prvku efektu, JEN když je atribut vyplněný
 *    (jinak platí hodnota z CSS / tokenů webu)
 * Nový parametr nebo efekt: přidat sem i do schema.docs.ts (gen-effects-doc hlídá, že popis nechybí ani nepřebývá).
 */
export type ParamType = 'number' | 'string' | 'pair' | 'object';
export interface ParamDef {
  name: string;
  type: ParamType;
  default: number | string;
  min?: number;
  max?: number;
  unit?: string;
  /** inline proměnná CSS (jen když je atribut vyplněný) */
  cssVar?: string;
  /** kam se cssVar zapíše: prvek efektu (výchozí) nebo :root (intro: prvky rise / fade leží mimo nadpis) */
  cssVarOn?: 'el' | 'root';
  /** povinný parametr (efekt bez něj neběží) */
  required?: boolean;
}
export interface EffectSchema {
  name: string;
  attr: string;
  /** povolené hodnoty hlavního atributu ('' = výchozí varianta) */
  variants: string[];
  /** hodnota hlavního atributu je jediné číslo (výjimka z konvence variant) */
  valueParam?: ParamDef;
  params: ParamDef[];
  needsFonts: boolean;
  /** motion: jen bez reduced motion; desktop: jen ≥ --bp-mobile */
  when: { motion: boolean; desktop: boolean };
}

export const EFFECTS: EffectSchema[] = [
  {
    name: 'intro', attr: 'data-intro', variants: [], needsFonts: true, when: { motion: true, desktop: false },
    params: [
      { name: 'duration', type: 'number', default: 1.1, min: 0.2, max: 3, unit: 's' },
      { name: 'stagger', type: 'number', default: 0.022, min: 0, max: 0.2, unit: 's' },
      { name: 'y-percent', type: 'number', default: 115, min: 0, max: 200, unit: '%' },
      { name: 'rise-stagger', type: 'number', default: 0.06, min: 0, max: 0.5, unit: 's' },
      { name: 'fade-duration', type: 'number', default: 0.8, min: 0.1, max: 3, unit: 's' },
      { name: 'fade-stagger', type: 'number', default: 0.08, min: 0, max: 0.5, unit: 's' },
      { name: 'fade-overlap', type: 'number', default: 0.6, min: 0, max: 2, unit: 's' },
      { name: 'rise', type: 'number', default: 14, min: 0, max: 80, unit: 'px', cssVar: '--intro-rise', cssVarOn: 'root' },
    ],
  },
  {
    name: 'hero-zoom', attr: 'data-hero-zoom', variants: [], needsFonts: false, when: { motion: true, desktop: false },
    params: [
      { name: 'length', type: 'number', default: 180, min: 120, max: 400, unit: 'svh' },
      { name: 'scale', type: 'number', default: 3.2, min: 1, max: 8 },
      { name: 'scale-mobile', type: 'number', default: 1.8, min: 1, max: 4 },
      { name: 'scale-end', type: 'number', default: 0.75, min: 0.3, max: 0.95 },
      { name: 'wdth-end', type: 'number', default: 0.5, min: 0.1, max: 1 },
      { name: 'blur', type: 'number', default: 8, min: 0, max: 24, unit: 'px' },
      { name: 'fade-end', type: 'number', default: 0.2, min: 0.05, max: 0.6 },
      { name: 'scrub', type: 'number', default: 0.6, min: 0, max: 3, unit: 's' },
    ],
  },
  {
    name: 'depth-scenes', attr: 'data-depth-scenes', variants: [], needsFonts: false, when: { motion: true, desktop: false },
    params: [
      { name: 'step', type: 'number', default: 80, min: 40, max: 200, unit: 'svh' },
      { name: 'overlap', type: 'number', default: 0.3, min: 0.1, max: 0.45 },
      { name: 'scale-from', type: 'number', default: 0.3, min: 0.05, max: 1 },
      { name: 'scale-out', type: 'number', default: 2.4, min: 1, max: 5 },
      { name: 'blur-in', type: 'number', default: 16, min: 0, max: 40, unit: 'px' },
      { name: 'blur-out', type: 'number', default: 8, min: 0, max: 40, unit: 'px' },
      { name: 'scrub', type: 'number', default: 0.6, min: 0, max: 3, unit: 's' },
      { name: 'mobile-y', type: 'number', default: 24, min: 0, max: 120, unit: 'px' },
      { name: 'mobile-duration', type: 'number', default: 0.6, min: 0.1, max: 2, unit: 's' },
    ],
  },
  {
    name: 'tunnel', attr: 'data-tunnel', variants: [], needsFonts: false, when: { motion: true, desktop: false },
    params: [
      { name: 'step', type: 'number', default: 350, min: 100, max: 1000, unit: 'px' },
      { name: 'step-mobile', type: 'number', default: 300, min: 100, max: 1000, unit: 'px' },
      { name: 'length', type: 'number', default: 220, min: 50, max: 600, unit: 'svh' },
      { name: 'scrub', type: 'number', default: 0.6, min: 0, max: 3, unit: 's' },
      { name: 'radius-min', type: 'number', default: 18, min: 0, max: 50, unit: 'vw/vh' },
      { name: 'radius-max', type: 'number', default: 42, min: 5, max: 60, unit: 'vw/vh' },
      { name: 'radius-y-mobile-min', type: 'number', default: 12, min: 0, max: 50, unit: 'vh' },
      { name: 'radius-y-mobile-max', type: 'number', default: 34, min: 5, max: 60, unit: 'vh' },
      { name: 'far', type: 'number', default: 3500, min: 1000, max: 10000, unit: 'px' },
      { name: 'fade-in', type: 'number', default: 1000, min: 100, max: 5000, unit: 'px' },
      { name: 'near', type: 'number', default: 200, min: 0, max: 1000, unit: 'px' },
      { name: 'gone', type: 'number', default: 700, min: 200, max: 2000, unit: 'px' },
      { name: 'near-mobile', type: 'number', default: 100, min: 0, max: 400, unit: 'px' },
      { name: 'gone-mobile', type: 'number', default: 400, min: 100, max: 400, unit: 'px' },
    ],
  },
  {
    name: 'assemble', attr: 'data-assemble', variants: [], needsFonts: false, when: { motion: true, desktop: false },
    params: [
      { name: 'length', type: 'number', default: 120, min: 50, max: 400, unit: 'svh' },
      { name: 'hold', type: 'number', default: 0.25, min: 0, max: 0.6 },
      { name: 'scrub', type: 'number', default: 0.6, min: 0, max: 3, unit: 's' },
      { name: 'spread-x', type: 'number', default: 40, min: 0, max: 100, unit: 'vw' },
      { name: 'spread-y', type: 'number', default: 30, min: 0, max: 100, unit: 'vh' },
      { name: 'depth', type: 'number', default: 3000, min: 0, max: 8000, unit: 'px' },
      { name: 'depth-jitter', type: 'number', default: 1000, min: 0, max: 4000, unit: 'px' },
      { name: 'blur', type: 'number', default: 6, min: 0, max: 24, unit: 'px' },
      { name: 'item', type: 'number', default: 0.5, min: 0.1, max: 2 },
      { name: 'group-gap', type: 'number', default: 0.08, min: 0, max: 0.5 },
      { name: 'stagger', type: 'number', default: 0.02, min: 0, max: 0.2 },
      { name: 'rule', type: 'number', default: 0.15, min: 0.05, max: 1 },
      { name: 'mobile-y', type: 'number', default: 24, min: 0, max: 120, unit: 'px' },
      { name: 'mobile-stagger', type: 'number', default: 0.03, min: 0, max: 0.3, unit: 's' },
    ],
  },
  {
    name: 'scrub-words', attr: 'data-scrub-words', variants: [], needsFonts: true, when: { motion: true, desktop: false },
    params: [
      { name: 'from', type: 'number', default: 0.14, min: 0, max: 1 },
      { name: 'stagger', type: 'number', default: 0.1, min: 0, max: 1 },
      { name: 'start', type: 'string', default: 'top 80%' },
      { name: 'end', type: 'string', default: 'bottom 45%' },
      { name: 'contrast', type: 'string', default: 'aa' },
    ],
  },
  {
    name: 'horizontal', attr: 'data-horizontal', variants: ['', 'pin'], needsFonts: false, when: { motion: true, desktop: true },
    params: [
      { name: 'hold', type: 'number', default: 0.2, min: 0, max: 0.6 },
      { name: 'scrub', type: 'number', default: 0.6, min: 0, max: 3, unit: 's' },
      { name: 'counter-y', type: 'number', default: 12, min: 0, max: 100, unit: '%' },
      { name: 'counter-duration', type: 'number', default: 0.5, min: 0, max: 2, unit: 's' },
      { name: 'focus', type: 'string', default: '4vw', cssVar: '--focus' },
      { name: 'card-width', type: 'string', default: 'clamp(18rem, 26vw, 25rem)', cssVar: '--card-w' },
      { name: 'side-width', type: 'string', default: 'max(22rem, 30vw)', cssVar: '--side-w' },
      { name: 'card-gap', type: 'string', default: 'clamp(2rem, 4vw, 4rem)', cssVar: '--card-gap' },
    ],
  },
  {
    name: 'stages', attr: 'data-stages', variants: [], needsFonts: false, when: { motion: false, desktop: false },
    params: [],
  },
  {
    name: 'rule', attr: 'data-rule', variants: [], needsFonts: false, when: { motion: true, desktop: false },
    params: [
      { name: 'start', type: 'string', default: 'top 92%' },
      { name: 'end', type: 'string', default: 'top 60%' },
    ],
  },
  {
    // čisté CSS (animation-timeline: view() v @supports, library.css); JS jen zapíše parametry jako proměnné CSS
    name: 'reveal', attr: 'data-reveal', variants: ['', 'inset', 'circle', 'wipe'], needsFonts: false, when: { motion: true, desktop: false },
    params: [
      { name: 'start', type: 'number', default: 10, min: 0, max: 100, unit: '%', cssVar: '--reveal-start' },
      { name: 'end', type: 'number', default: 40, min: 0, max: 100, unit: '%', cssVar: '--reveal-end' },
    ],
  },
  {
    // čisté CSS (animation-timeline: view() v @supports, library.css); JS jen zapíše parametry jako proměnné CSS
    name: 'blur-in', attr: 'data-blur-in', variants: [], needsFonts: false, when: { motion: true, desktop: false },
    params: [
      { name: 'start', type: 'number', default: 0, min: 0, max: 100, unit: '%', cssVar: '--blur-in-start' },
      { name: 'end', type: 'number', default: 30, min: 0, max: 100, unit: '%', cssVar: '--blur-in-end' },
    ],
  },
  {
    // nekonečný pás (klony, gsap.ticker); hodnota = směr
    name: 'marquee', attr: 'data-marquee', variants: ['', 'left', 'right'], needsFonts: false, when: { motion: true, desktop: false },
    params: [
      { name: 'speed', type: 'number', default: 40, min: 5, max: 400, unit: 'px/s' },
      { name: 'speed-mobile', type: 'number', default: 28, min: 5, max: 400, unit: 'px/s' },
      { name: 'gap', type: 'string', default: '2.5rem', cssVar: '--marquee-gap' },
    ],
  },
  {
    // sticky stoh karet (bez pinu); top karty i = max(--stack-top, --header-h + 8 px) + i × --stack-offset
    name: 'stack', attr: 'data-stack', variants: [], needsFonts: false, when: { motion: true, desktop: false },
    params: [
      { name: 'top', type: 'string', default: '12vh', cssVar: '--stack-top' },
      { name: 'offset', type: 'number', default: 16, min: 0, max: 48, unit: 'px' },
      { name: 'offset-mobile', type: 'number', default: 10, min: 0, max: 48, unit: 'px' },
      { name: 'scale', type: 'number', default: 0.92, min: 0.8, max: 1 },
      { name: 'dim', type: 'number', default: 0.4, min: 0, max: 0.8 },
    ],
  },
  {
    name: 'speed', attr: 'data-speed', variants: [], needsFonts: false, when: { motion: true, desktop: true },
    valueParam: { name: 'k', type: 'number', default: 0.85, min: 0.7, max: 1.3 },
    params: [],
  },
  {
    name: 'speed-inner', attr: 'data-speed-inner', variants: [], needsFonts: false, when: { motion: true, desktop: true },
    params: [
      { name: 'scale', type: 'number', default: 1.15, min: 1, max: 1.5 },
      { name: 'y', type: 'number', default: 6, min: 0, max: 20, unit: '%' },
    ],
  },
  {
    name: 'frames', attr: 'data-frames', variants: [], needsFonts: false, when: { motion: true, desktop: false },
    params: [
      { name: 'src', type: 'string', default: '', required: true },
      { name: 'src-mobile', type: 'string', default: '' },
      { name: 'count', type: 'number', default: 60, min: 2, max: 600 },
      { name: 'count-mobile', type: 'number', default: 60, min: 2, max: 600 },
      { name: 'length', type: 'number', default: 250, min: 120, max: 1000, unit: 'svh' },
      { name: 'scrub', type: 'number', default: 0.5, min: 0, max: 3, unit: 's' },
      { name: 'max-dpr', type: 'number', default: 1.5, min: 1, max: 3 },
      { name: 'preload-step', type: 'number', default: 8, min: 1, max: 32 },
      { name: 'batch', type: 'number', default: 6, min: 1, max: 24 },
    ],
  },
];

/**
 * 3D jádro (data-core, src/scripts/core/): globální vrstva mimo registr efektů. Kotvy = JSON v data-core na sekci
 * nebo markeru (pole kotev povoleno); klíče a rozsahy níže, validace v core/anchors.ts (ořez + console.warn,
 * neplatný JSON = 1 console.error a jen poster). Kotvy definovat v src/data/*.ts a do markupu přes JSON.stringify.
 */
export interface MaterialPreset {
  roughness: number;
  metalness: number;
  /** desktop; na mobilu transmissionMobile (výchozí 0 = transmission se na mobilu nezapne vůbec) */
  transmission: number;
  transmissionMobile: number;
  ior: number;
  thickness: number;
  clearcoat: number;
  clearcoatMobile: number;
  /** krytí materiálu (× opacity kotvy); mobil zvlášť (sklo bez transmission = poloprůhledné) */
  opacity: number;
  opacityMobile: number;
  /** podíl barvy --core-color (0 = bílá, 1 = plná barva webu) */
  tint: number;
  envMapIntensity: number;
  /** intenzita bodových světel (klíčové vlevo nahoře, doplňkové vpravo dole) */
  keyLight: number;
  fillLight: number;
  /** barva bodových světel (hex); mezi kotvami se prolíná */
  keyColor: string;
  fillColor: string;
}
export interface CoreSchema {
  attr: string;
  /** atributy na [data-core-canvas] (data-core-<name>) */
  canvas: ParamDef[];
  anchor: ParamDef[];
  materials: Record<string, MaterialPreset>;
  /** parametry tvarů (klíče kotvy), podle názvu tvaru */
  shapes: Record<string, ParamDef[]>;
}
export const CORE: CoreSchema = {
  attr: 'data-core',
  canvas: [
    { name: 'material', type: 'string', default: 'glass' },
  ],
  anchor: [
    { name: 'x', type: 'number', default: 0, min: -1.2, max: 1.2 },
    { name: 'y', type: 'number', default: 0, min: -1.2, max: 1.2 },
    { name: 's', type: 'number', default: 1, min: 0.1, max: 3 },
    { name: 'o', type: 'number', default: 1, min: 0, max: 1 },
    { name: 'shape', type: 'string', default: 'sphere' },
    { name: 'material', type: 'string', default: '' },
    { name: 'm', type: 'pair', default: '0.35 0.65', min: 0, max: 1 },
    { name: 'mobile', type: 'object', default: '' },
    { name: 'at', type: 'number', default: '', min: 0, max: 1000, unit: 'vh' },
    { name: 'ease', type: 'string', default: '' },
    { name: 'spin', type: 'number', default: 1, min: 0, max: 1 },
  ],
  materials: {
    glass: { roughness: 0.06, metalness: 0, transmission: 1, transmissionMobile: 0, ior: 1.45, thickness: 1.2, clearcoat: 1, clearcoatMobile: 1, opacity: 1, opacityMobile: 0.82, tint: 0.12, envMapIntensity: 1.1, keyLight: 40, fillLight: 25, keyColor: '#ffffff', fillColor: '#ffffff' },
    chrome: { roughness: 0.12, metalness: 1, transmission: 0, transmissionMobile: 0, ior: 1.5, thickness: 0, clearcoat: 0.6, clearcoatMobile: 0, opacity: 1, opacityMobile: 1, tint: 0.25, envMapIntensity: 1.25, keyLight: 60, fillLight: 40, keyColor: '#ffffff', fillColor: '#ffffff' },
    matte: { roughness: 0.78, metalness: 0, transmission: 0, transmissionMobile: 0, ior: 1.5, thickness: 0, clearcoat: 0, clearcoatMobile: 0, opacity: 1, opacityMobile: 1, tint: 0.85, envMapIntensity: 0.55, keyLight: 70, fillLight: 30, keyColor: '#ffffff', fillColor: '#ffffff' },
    // kov s barevnými světly (art direction CV apecka.com): bez transmission a clearcoatu → MeshStandardMaterial
    metal: { roughness: 0.14, metalness: 0.9, transmission: 0, transmissionMobile: 0, ior: 1.5, thickness: 0, clearcoat: 0, clearcoatMobile: 0, opacity: 1, opacityMobile: 1, tint: 1, envMapIntensity: 1.3, keyLight: 110, fillLight: 95, keyColor: '#6f8cff', fillColor: '#ff8fd0' },
  },
  shapes: {
    sphere: [],
    superellipsoid: [
      { name: 'e', type: 'number', default: 0.5, min: 0.1, max: 3 },
      { name: 'n', type: 'number', default: 0.5, min: 0.1, max: 3 },
    ],
    superbox: [
      { name: 'w', type: 'number', default: 1.6, min: 0.2, max: 2 },
      { name: 'h', type: 'number', default: 1.6, min: 0.2, max: 2 },
      { name: 'd', type: 'number', default: 1.6, min: 0.2, max: 2 },
      { name: 'n', type: 'number', default: 8, min: 2, max: 20 },
    ],
    'rounded-box': [
      { name: 'w', type: 'number', default: 1.6, min: 0.2, max: 2 },
      { name: 'h', type: 'number', default: 1.6, min: 0.2, max: 2 },
      { name: 'd', type: 'number', default: 1.6, min: 0.2, max: 2 },
      { name: 'r', type: 'number', default: 0.25, min: 0, max: 1 },
    ],
  },
};
