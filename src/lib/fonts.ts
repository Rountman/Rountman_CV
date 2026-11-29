/**
 * Generátor @font-face (knihovna). Písma webu jsou v src/config/fonts.ts (patří webu, vybírá je BRIEF.md);
 * Base.astro z nich poskládá @font-face a preload písma hera.
 */
/** unicode-range podle Fontsource (latin, latin-ext) */
export const LATIN = 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD';
export const LATIN_EXT = 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF';

/** jedno @font-face; variabilní písmo: weight '100 900', stretch '62% 125%'; src = import souboru s ?url */
export type Face = { family: string; weight: string; stretch?: string; src: string; range: string };
/**
 * Záložní písmo s metrikami písma z briefu: systémové písmo (local) přeměřené přes size-adjust a override,
 * aby při výměně písma (font-display: swap) zabíralo stejné místo → menší CLS při načtení.
 * Hodnoty vypíše `node tools/font-metrics.mjs <soubor | balíček fontsource>` (Capsize). Rodinu
 * (např. 'Archivo Fallback') dej v tokens.css hned za písmo z briefu.
 */
export type Fallback = { for: string; family: string; local: string[]; sizeAdjust: string; ascentOverride: string; descentOverride: string; lineGapOverride: string };

/** @font-face s unicode-range */
export const face = ({ family, weight, stretch, src, range }: Face) =>
  `@font-face{font-family:'${family}';font-style:normal;font-display:swap;font-weight:${weight};` +
  (stretch ? `font-stretch:${stretch};` : '') +
  `src:url(${src}) format('woff2');unicode-range:${range}}`;

/**
 * záložní @font-face: vypíše se vždy, když jsou metriky zadané. unicode-range = sjednocení rozsahů písma z briefu
 * (`for`): znaky, které písmo z briefu nemá (např. „→“), dál kreslí systémové písmo beze změny velikosti,
 * jinak by po načtení písma vypadaly jinak než bez záložního písma.
 */
export const fallbackFace = (f: Fallback, fonts: Face[]) =>
  `@font-face{font-family:'${f.family}';src:${f.local.map((l) => `local('${l}')`).join(',')};` +
  `size-adjust:${f.sizeAdjust};ascent-override:${f.ascentOverride};descent-override:${f.descentOverride};line-gap-override:${f.lineGapOverride};` +
  `unicode-range:${fonts.filter((x) => x.family === f.for).map((x) => x.range).join(', ')}}`;
