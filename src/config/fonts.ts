/**
 * Písma webu (patří webu, npm run starter:update na tento soubor nesahá). Vybírá je BRIEF.md (§3):
 * Syne 600/800 = jméno, nadpisy, role, projekty, e-mail; Geist 400/500 = text, navigace, metadata.
 * Stejná písma jako dosavadní CV (Rountman_CV). Self-host z Fontsource, latin + latin-ext. ?url = cesta s hashem
 * i s BASE_PATH.
 */
import syne600 from '@fontsource/syne/files/syne-latin-600-normal.woff2?url';
import syne600Ext from '@fontsource/syne/files/syne-latin-ext-600-normal.woff2?url';
import syne800 from '@fontsource/syne/files/syne-latin-800-normal.woff2?url';
import syne800Ext from '@fontsource/syne/files/syne-latin-ext-800-normal.woff2?url';
import geist400 from '@fontsource/geist/files/geist-latin-400-normal.woff2?url';
import geist400Ext from '@fontsource/geist/files/geist-latin-ext-400-normal.woff2?url';
import geist500 from '@fontsource/geist/files/geist-latin-500-normal.woff2?url';
import geist500Ext from '@fontsource/geist/files/geist-latin-ext-500-normal.woff2?url';
import { LATIN, LATIN_EXT, type Face, type Fallback } from '../lib/fonts';

export const FONTS: Face[] = [
  { family: 'Syne', weight: '600', src: syne600Ext, range: LATIN_EXT },
  { family: 'Syne', weight: '600', src: syne600, range: LATIN },
  { family: 'Syne', weight: '800', src: syne800Ext, range: LATIN_EXT },
  { family: 'Syne', weight: '800', src: syne800, range: LATIN },
  { family: 'Geist', weight: '400', src: geist400Ext, range: LATIN_EXT },
  { family: 'Geist', weight: '400', src: geist400, range: LATIN },
  { family: 'Geist', weight: '500', src: geist500Ext, range: LATIN_EXT },
  { family: 'Geist', weight: '500', src: geist500, range: LATIN },
];
/** písmo hera (LCP = jméno v Syne 800) → <link rel="preload"> */
export const PRELOAD: string[] = [syne800];
// npm run fonts:metrics -- node_modules/@fontsource/syne/files/syne-latin-800-normal.woff2 --family Syne
// (řez 800 = jméno v heru; 600 má užší kresbu, záloha ho napodobí hůř)
// npm run fonts:metrics -- node_modules/@fontsource/geist/files/geist-latin-400-normal.woff2 --family Geist
export const FALLBACKS: Fallback[] = [
  {
    for: 'Syne',
    family: 'Syne Fallback',
    local: ['Arial', 'ArialMT', 'Liberation Sans', 'Arimo'],
    sizeAdjust: '176.9849%',
    ascentOverride: '52.2644%',
    descentOverride: '15.5381%',
    lineGapOverride: '0%',
  },
  {
    for: 'Geist',
    family: 'Geist Fallback',
    local: ['Arial', 'ArialMT', 'Liberation Sans', 'Arimo'],
    sizeAdjust: '104.7553%',
    ascentOverride: '95.9379%',
    descentOverride: '28.1609%',
    lineGapOverride: '0%',
  },
];
