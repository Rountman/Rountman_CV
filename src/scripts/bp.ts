/**
 * Jediná mobilní hranice webu. Stejná hodnota je v src/styles/tokens.css (--bp-mobile)
 * a v každém @media v CSS (v @media nejde var(), proto je tam číslo napsané); shodu hlídá
 * tools/check-bp.mjs (spouští se před buildem).
 *
 *  ≥ 900 px  desktop: piny, Lenis (jen přesný ukazatel), paralaxa, vodorovné pásy
 *  < 900 px  mobil: layout pod sebou, bez paralaxy a vodorovných pásů, bez filter: blur
 *
 * Lenis se navíc vypíná podle vstupu (coarse = dotyk), ne podle šířky: iPad na šířku má ≥ 1024 px,
 * ale nativní momentum scroll.
 */
export const BP_MOBILE = 900;

export const MQ = {
  desktop: `(min-width: ${BP_MOBILE}px)`,
  mobile: `(max-width: ${BP_MOBILE - 0.02}px)`,
  coarse: '(hover: none) and (pointer: coarse)',
  motion: '(prefers-reduced-motion: no-preference)',
  reduce: '(prefers-reduced-motion: reduce)',
} as const;

/**
 * Horní bezpečná zóna = výška fixní hlavičky + 8 px (token --header-h v tokens.css, v px). Sticky efekty a hero
 * podle ní odsazují obsah, Lenis posouvá kotvy. Čte se z CSS, aby token byl jen na jednom místě.
 */
export const headerH = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || 0;
