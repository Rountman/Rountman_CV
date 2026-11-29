/**
 * Schémata efektů – DOKUMENTACE: popisy parametrů a variant, co efekt dělá, mobil, fallback, stav a role
 * v markupu. Klient ho NEIMPORTUJE (texty nejsou v bundlu); čte ho jen tools/gen-effects-doc.mjs, který z něj
 * a ze schema.ts generuje EFFECTS.md a hlídá, že každý parametr má popis a žádný popis nepřebývá.
 * Jen mazatelné typy (Node 24 ho načte bez buildu).
 */
export interface RoleDef {
  sel: string;
  desc: string;
  required?: boolean;
}
export interface EffectDocs {
  status: string;
  does: string;
  mobile: string;
  fallback: string;
  /** popis varianty podle hodnoty hlavního atributu ('' = výchozí) */
  variants: Record<string, string>;
  /** popis hodnoty hlavního atributu (valueParam) */
  valueParam?: string;
  /** popis parametru podle názvu (bez prefixu data-<efekt>-) */
  params: Record<string, string>;
  roles: RoleDef[];
  /** důležité omezení použití (EFFECTS.md ho vypíše jako „Pozor“) */
  warning?: string;
}

export const DOCS: Record<string, EffectDocs> = {
  intro: {
    status: 'funkční (fixture)',
    does: 'Nadpis při načtení vyjede po znacích (SplitText s maskou řádků, po intru revert na čistý text). Max. 1 na stránku.',
    mobile: 'stejné jako desktop',
    fallback: 'reduced motion a bez JS: nadpis, rise i fade prvky vidět hned (třídu .motion přidá jen skript); zdržený skript (pomalá síť): nadpis se po 2,5 s ukáže sám (CSS pojistka, brána 18e), fade prvky až se skriptem',
    variants: {},
    params: {
      'duration': 'délka vyjetí znaku a posunu rise prvků',
      'stagger': 'rozestup znaků',
      'y-percent': 'odkud znak vyjede (yPercent výšky řádku)',
      'rise-stagger': 'rozestup rise prvků',
      'fade-duration': 'délka objevení fade prvků',
      'fade-stagger': 'rozestup fade prvků',
      'fade-overlap': 'o kolik dřív před koncem znaků fade začne',
      'rise': 'výchozí posun rise a fade prvků (CSS proměnná, jen když je vyplněno)',
    },
    roles: [
      { sel: '[data-intro-rise]', desc: 'prvek vidět od začátku (LCP), intro ho jen posune nahoru' },
      { sel: '[data-intro-fade]', desc: 'prvek se objeví po intru (opacity 0 → 1)' },
    ],
  },
  'hero-zoom': {
    status: 'funkční (playground)',
    does: 'Průlet skrz nadpis hera jako sticky scéna: nadpis se zvětšuje a rozšiřuje (osa wdth z tokenu --font-wdth), až jím divák proletí. ScrollTrigger rodič top top → bottom top, sticky drží (length − 100) svh, zbytek dojíždí s odjezdem hera.',
    mobile: 'scale do scale-mobile, bez wdth a bez bluru',
    fallback: 'reduced motion a bez JS: statický hero 100svh, nadpis plně čitelný (LCP)',
    variants: {},
    params: {
      'length': 'výška rodiče = délka efektu (sticky drží length − 100)',
      'scale': 'konečné zvětšení nadpisu (desktop)',
      'scale-mobile': 'konečné zvětšení na mobilu',
      'scale-end': 'kde na timeline (0–1) zvětšení končí a začíná mizení (opacity, blur)',
      'wdth-end': 'kde na timeline (0–1) dojede osa wdth na max',
      'blur': 'rozostření při mizení (jen desktop)',
      'fade-end': 'kde na timeline (0–1) zmizí [data-hero-zoom-fade] prvky',
      'scrub': 'zpoždění dojezdu animace za scrollem (0 = přesně se scrollem)',
    },
    roles: [
      { sel: '.zoom-sticky', desc: 'sticky obal 100svh', required: true },
      { sel: '.zoom-name', desc: 'plocha přes celou obrazovku, nadpis na středu', required: true },
      { sel: '[data-hero-zoom-name]', desc: 'nadpis (pevná šířka kontejneru), každý řádek = span ukotvený left 50 % + translate −50 %', required: true },
      { sel: '[data-hero-zoom-fade]', desc: 'prvky, které zmizí v 0 – fade-end' },
    ],
  },
  'depth-scenes': {
    status: 'funkční (playground)',
    does: 'Scény z hloubky jako sticky scéna: každá přiletí z dálky, drží a odletí k divákovi; první nepřilétá, poslední neodlétá. Scéna i začíná v (1 − overlap) × step × i; výška rodiče = (1 − overlap) × step × n + 100svh; ScrollTrigger top top → bottom bottom.',
    mobile: 'bez sticky, scény pod sebou, reveal opacity 0 → 1 a y mobile-y → 0 při top 85 %, bez bluru',
    fallback: 'reduced motion a bez JS: scény pod sebou, plně čitelné',
    variants: {},
    params: {
      'step': 'dráha jedné scény L',
      'overlap': 'podíl L na příchod i odlet (překryv sousedních scén); držení = L × (1 − 2 × overlap)',
      'scale-from': 'scale na začátku příchodu',
      'scale-out': 'scale na konci odletu',
      'blur-in': 'rozostření na začátku příchodu',
      'blur-out': 'rozostření na konci odletu',
      'scrub': 'zpoždění dojezdu animace za scrollem (0 = přesně se scrollem)',
      'mobile-y': 'mobil: odkud scéna vyjede',
      'mobile-duration': 'mobil: délka revealu',
    },
    roles: [
      { sel: '.scenes-sticky', desc: 'sticky obal 100svh (hlavička + scény)', required: true },
      { sel: '[data-depth-scenes-item]', desc: 'jedna scéna (nadpis + 1–2 věty)', required: true },
      { sel: '[data-depth-scenes-counter]', desc: 'počítadlo „01 / 03“ (aria-hidden)' },
    ],
  },
  tunnel: {
    status: 'funkční (fixture)',
    does: '3D tunel jako sticky scéna s dojezdem: položky na zlatém úhlu, kamera jimi proletí; popisek skupiny nejbližší položky. Výška rodiče (length + 100) svh, ScrollTrigger top top → bottom top; sticky drží length, posledních 100svh dojíždí s odjezdem sekce.',
    mobile: 'stejná sticky scéna, kratší krok z (step-mobile), svisle menší poloměr, položky blíž než gone-mobile nejsou (scale ≤ 1,8); bez bluru',
    fallback: 'reduced motion a bez JS: položky jako seznam',
    variants: {},
    params: {
      'step': 'vzdálenost položek v ose z (desktop)',
      'step-mobile': 'vzdálenost položek v ose z (mobil)',
      'length': 'délka sticky části; výška rodiče = length + 100 (dojezd)',
      'scrub': 'zpoždění dojezdu animace za scrollem (0 = přesně se scrollem)',
      'radius-min': 'nejmenší poloměr',
      'radius-max': 'největší poloměr',
      'radius-y-mobile-min': 'mobil: nejmenší svislý poloměr',
      'radius-y-mobile-max': 'mobil: největší svislý poloměr',
      'far': 'odkud (z) je položka vidět',
      'fade-in': 'náběh opacity za hranicí far',
      'near': 'od kolika z položka mizí',
      'gone': 'z, kde položka zmizí úplně',
      'near-mobile': 'mobil: od kolika z položka mizí',
      'gone-mobile': 'mobil: z, kde položka zmizí (≤ 400 px → scale ≤ 1,8 při perspective 900px)',
    },
    roles: [
      { sel: '[data-tunnel-sticky]', desc: 'sticky obal 100svh (střed + seznam položek); bez něj efekt vypíše chybu a sekce zůstane statická', required: true },
      { sel: '[data-tunnel-z]', desc: 'položka tunelu (hodnota = skupina pro popisek)', required: true },
      { sel: '[data-tunnel-label]', desc: 'popisek skupiny nejbližší položky' },
      { sel: '[data-tunnel-intro]', desc: 'úvodní věta, zmizí mezi 12 a 20 % sticky části' },
    ],
  },
  assemble: {
    status: 'funkční (fixture)',
    does: 'Položky přiletí z hloubky (deterministický náhodný start) a složí mřížku; sticky scéna bez dojezdu: výška rodiče (length + 100) svh, ScrollTrigger top top → bottom bottom, posledních hold timeline je držení a sekce odjíždí se složenou statickou mřížkou.',
    mobile: 'bez sticky a bez z, každá skupina vyjede při vjezdu (y mobile-y, stagger mobile-stagger)',
    fallback: 'reduced motion a bez JS: statická mřížka',
    variants: {},
    params: {
      'length': 'délka sticky části = délka efektu; výška rodiče = length + 100',
      'hold': 'podíl timeline na držení složené mřížky (na konci)',
      'scrub': 'zpoždění dojezdu animace za scrollem (0 = přesně se scrollem)',
      'spread-x': 'vodorovný rozptyl startu',
      'spread-y': 'svislý rozptyl startu',
      'depth': 'hloubka startu (z = −depth)',
      'depth-jitter': 'rozptyl hloubky ±',
      'blur': 'rozostření na startu',
      'item': 'délka příletu položky (podíl timeline)',
      'group-gap': 'posun startu další skupiny',
      'stagger': 'rozestup položek ve skupině',
      'rule': 'délka narýsování linky skupiny',
      'mobile-y': 'mobil: odkud položky vyjedou',
      'mobile-stagger': 'mobil: rozestup položek',
    },
    roles: [
      { sel: '[data-assemble-sticky]', desc: 'sticky obal 100svh (nadpis + mřížka); bez něj efekt vypíše chybu a sekce zůstane statická', required: true },
      { sel: '[data-assemble-grid]', desc: 'mřížka skupin: knihovna jí dá perspective 1000px (3D prostor příletu)' },
      { sel: '[data-assemble-group]', desc: 'skupina položek', required: true },
      { sel: '[data-assemble-item]', desc: 'položka', required: true },
      { sel: '[data-assemble-rule]', desc: 'linka skupiny, narýsuje se po dosednutí první položky' },
    ],
  },
  'scrub-words': {
    status: 'funkční (fixture)',
    does: 'Slova odstavce se rozsvěcují podle scrollu (SplitText words, opacity max(from, minimum pro kontrast) → 1, scrub).',
    mobile: 'stejné jako desktop',
    fallback: 'reduced motion a bez JS: plný text',
    variants: {},
    params: {
      'from': 'výchozí opacity slov',
      'stagger': 'rozestup slov',
      'start': 'start ScrollTriggeru',
      'end': 'end ScrollTriggeru',
      'contrast': 'aa = výchozí opacity aspoň minimum pro kontrast WCAG AA proti pozadí (3:1 velký text, 4,5:1 ostatní; počítá se z barev a velikosti písma); pozadí není jednolitá barva → pevné minimum 0.5 + console.warn; off = jen from (audit kontrastu v Lighthouse neprojde)',
    },
    roles: [],
  },
  horizontal: {
    status: 'funkční (playground), pin varianta na fixture /playground-pin',
    does: 'Vodorovný pás karet: levý sloupec (nadpis, popis, počítadlo, progress) stojí, karty jedou oknem s maskou, dokud levá hrana poslední karty nedojede do fokusu; pak držení. Dráha = levá hrana poslední karty − fokus při x 0.',
    mobile: 'vypnuto: karty pod sebou, bez sticky a posunu',
    fallback: 'reduced motion a bez JS: karty pod sebou',
    variants: { '': 'sticky scéna bez pinu (výchozí): výška sekce = dráha / (1 − hold) + 100svh, ScrollTrigger top top → bottom bottom', 'pin': 'GSAP pin (jen s důvodem: synchronizace UI s timeline tam, kde sekce nesmí dostat dopočítanou výšku): délka pinu = dráha / (1 − hold)' },
    params: {
      'hold': 'podíl CELKOVÉ délky scény na držení (obě varianty)',
      'scrub': 'zpoždění dojezdu animace za scrollem (0 = přesně se scrollem)',
      'counter-y': 'posun počítadla při změně roku (yPercent)',
      'counter-duration': 'délka animace počítadla',
      'focus': 'fokus = levá hrana okna + focus; maska na levé hraně končí ve fokusu',
      'card-width': 'šířka karty (pevná → dráha se po načtení obrázků nemění)',
      'side-width': 'šířka levého sloupce',
      'card-gap': 'mezera mezi kartami',
    },
    roles: [
      { sel: '.h-sticky', desc: 'sticky obal 100svh (sloupec + okno)', required: true },
      { sel: '[data-horizontal-track]', desc: 'pás karet uvnitř okna (rodič = okno s maskou)', required: true },
      { sel: '[data-horizontal-year]', desc: 'karta (hodnota = text počítadla)', required: true },
      { sel: '[data-horizontal-counter]', desc: 'počítadlo podle aktivní karty (aria-hidden)' },
      { sel: '[data-horizontal-progress]', desc: 'progress posunu (scaleX)' },
    ],
  },
  stages: {
    status: 'funkční (fixture)',
    does: 'Sticky příběh bez pinu: aktivní panel = marker s horní hranou nejblíž horní hraně okna; neaktivní panel inert. Výšku sekce dává CSS webu (např. 3 markery po 100vh → 300vh). Běží i při reduced motion (stav obsahu).',
    mobile: 'stejné jako desktop (layout panelů řeší CSS webu)',
    fallback: 'bez JS: panely pod sebou',
    variants: {},
    params: {},
    roles: [
      { sel: '[data-stages-mark]', desc: 'marker etapy (absolutně, top: var(--at), 100vh)', required: true },
      { sel: '[data-stages-panel]', desc: 'panel etapy', required: true },
      { sel: '[data-stages-step]', desc: 'ukazatel etapy' },
    ],
  },
  rule: {
    status: 'funkční (fixture)',
    does: 'Linka se narýsuje zleva doprava podle scrollu (scaleX 0 → 1, scrub).',
    mobile: 'stejné jako desktop',
    fallback: 'reduced motion a bez JS: linka vidět',
    variants: {},
    params: {
      'start': 'start ScrollTriggeru',
      'end': 'end ScrollTriggeru',
    },
    roles: [],
  },
  reveal: {
    status: 'funkční (playground)',
    does: 'Odkrytí ořezem (clip-path) podle scrollu, čistě v CSS: animation-timeline: view() v @supports, rozsah animation-range entry 10 % → cover 40 %, easing cubic-bezier(0.2, 0.7, 0.2, 1), fill both. JS jen zapíše parametry jako proměnné CSS; žádný ScrollTrigger, žádná práce na hlavním vlákně při scrollu.',
    mobile: 'stejné jako desktop',
    fallback: 'reduced motion, „Bez animací“ (klidný režim), bez JS a prohlížeč bez scroll-driven animací: clip-path none (obsah rovnou celý vidět)',
    variants: {
      '': 'jako inset',
      'inset': 'inset(12% 12% 12% 12% round 24px) → inset(0 0 0 0 round 0)',
      'circle': 'circle(10% at 50% 50%) → circle(75% at 50% 50%) (75 % zakryje i rohy)',
      'wipe': 'inset(100% 0 0 0) → inset(0 0 0 0) (zdola nahoru)',
    },
    params: {
      'start': 'začátek rozsahu: entry X % (prvek X % své výšky ve viewportu)',
      'end': 'konec rozsahu: cover X % (celý průjezd prvku oknem = 100 %)',
    },
    roles: [],
    warning: 'nikdy na LCP obrázek v heru: ořez na začátku rozsahu skryje část LCP prvku a zdrží LCP. Prvek v první obrazovce při načtení = console.warn.',
  },
  'blur-in': {
    status: 'funkční (playground)',
    does: 'Nadpis se zaostří a vyjede podle scrollu, celý prvek (bez SplitText), čistě v CSS: animation-timeline: view() v @supports. Desktop: filter blur(12px) → 0, opacity 0 → 1, translate 0 16px → 0; rozsah animation-range entry 0 % → cover 30 %, easing cubic-bezier(0.2, 0.7, 0.2, 1), fill both. JS jen zapíše parametry jako proměnné CSS.',
    mobile: 'bez bluru (filter na mobilu nikdy), jen opacity 0 → 1 a translate 16px → 0',
    fallback: 'reduced motion, „Bez animací“ (klidný režim), bez JS a prohlížeč bez scroll-driven animací: bez animace, plně vidět',
    variants: {},
    params: {
      'start': 'začátek rozsahu: entry X %',
      'end': 'konec rozsahu: cover X %',
    },
    roles: [],
    warning: 'nikdy na hero / LCP prvek: opacity 0 a blur na začátku rozsahu zdrží LCP. Prvek v první obrazovce při načtení = console.warn.',
  },
  marquee: {
    status: 'funkční (playground)',
    does: 'Nekonečný vodorovný pás: obsah se zduplikuje (klony aria-hidden="true" + inert) tak, aby pás pokryl 2× šířku okna, a jede translateX přes gsap.ticker; poloha modulo délka jedné sady = smyčka bez skoku. Scroll pás zrychlí: rychlost = základ × (1 + min(|velocity| / 1000, 3)), směr podle směru scrollu, návrat k základu za 0,6 s (power2.out). Pauza mimo okno (IntersectionObserver), ve skrytém tabu, při najetí myší a při fokusu uvnitř.',
    mobile: 'stejné, základ 28 px/s (data-marquee-speed-mobile)',
    fallback: 'reduced motion, „Bez animací“ (klidný režim) a bez JS: pás stojí, položky se zalomí do více řádků (flex-wrap), všechny vidět. WCAG 2.2.2 (pohyb déle než 5 s): mechanismus pro zastavení = přepínač „Bez animací“ v hlavičce (pás se zastaví a zalomí): web s marquee ho MUSÍ zapnout (<Base calm>, výchozí je vypnutý); navíc pauza při najetí myší a fokusu.',
    variants: {
      '': 'jako left',
      'left': 'pás jede doleva',
      'right': 'pás jede doprava',
    },
    params: {
      'speed': 'základní rychlost (desktop)',
      'speed-mobile': 'základní rychlost (mobil)',
      'gap': 'mezera mezi položkami (i mezi sadami)',
    },
    roles: [{ sel: '[data-marquee-track]', desc: 'seznam položek (ul / div), jeho děti se klonují', required: true }],
  },
  stack: {
    status: 'funkční (playground)',
    does: 'Sticky stoh karet bez pinu: karta i drží na top = max(--stack-top, --header-h + 8 px) + i × offset. Když přijíždí karta i + 1 (její top od \'top bottom\' po svůj sticky top), předchozí karta se zmenší 1 → scale a ztmaví (pseudo-prvek ::after, černá opacity 0 → dim; žádný filter). Scrub 0.5, ease none. Poslední karta zůstane plně čitelná a sekce pak normálně odjede (bez dojezdu, bez prázdné obrazovky, 0 pin-spacerů).',
    mobile: 'stejné, offset 10 px (data-stack-offset-mobile)',
    fallback: 'reduced motion, „Bez animací“ (klidný režim) a bez JS: karty pod sebou bez sticky (třídu .stack-on dává JS)',
    variants: {},
    params: {
      'top': 'horní hrana stohu (sticky top 1. karty); vždy aspoň --header-h + 8 px',
      'offset': 'posun každé další karty dolů (desktop)',
      'offset-mobile': 'posun každé další karty dolů (mobil)',
      'scale': 'scale předchozí karty, když ji překryje další',
      'dim': 'opacity černého překryvu předchozí karty',
    },
    roles: [{ sel: '[data-stack-card]', desc: 'karta stohu (min. 2), neprůhledné pozadí', required: true }],
    warning: 'text karty se musí vejít do max. výšky min(80svh, 100svh − top − (n − 1) × offset − 2svh); jinak zkrátit text nebo zmenšit počet karet. Karta, která se nevejde = console.warn s indexem.',
  },
  speed: {
    status: 'funkční (playground)',
    does: 'Paralaxa: posun d = (1 − k) × výška okna, symetricky −d/2 → +d/2 během průjezdu prvku oknem (top bottom → bottom top měřeno z layoutu); ve středu průjezdu je prvek na místě.',
    mobile: 'vypnuto, y 0',
    fallback: 'reduced motion a bez JS: prvek stojí v layoutu',
    variants: {},
    valueParam: 'rychlost proti scrollu (< 1 pomaleji, > 1 rychleji); hodnota hlavního atributu, prázdná = výchozí',
    params: {},
    roles: [],
  },
  'speed-inner': {
    status: 'funkční (playground)',
    does: 'Paralaxa uvnitř masky: rámeček (overflow: hidden) stojí, obrázek scale jede yPercent −y → +y při průjezdu rámečku. Rezerva na hraně = (scale − 1) / 2 − y (výchozí 1,5 % výšky; pod 1 % warn).',
    mobile: 'vypnuto: scale 1, yPercent 0',
    fallback: 'reduced motion a bez JS: scale 1, yPercent 0 (scale dává jen JS)',
    variants: {},
    params: {
      'scale': 'zvětšení obrázku v rámečku',
      'y': 'posun obrázku ± (yPercent)',
    },
    roles: [
      { sel: 'img', desc: 'obrázek v rámečku (pevné width/height, object-fit: cover)', required: true },
    ],
  },
  frames: {
    status: 'funkční (playground)',
    does: 'Sekvence snímků jako sticky scéna: canvas nad posterem, snímek = round(průběh × (n − 1)); stahování až 1 obrazovku před sekcí (1. snímek, každý preload-step., zbytek po batch v idle); chybí-li snímek, kreslí se nejbližší načtený.',
    mobile: 'jen mobilní sada (src-mobile, count-mobile), stejná sticky scéna',
    fallback: 'reduced motion a bez JS: jen poster, 0 požadavků na sekvenci',
    variants: {},
    params: {
      'src': 'vzor cesty ke snímkům s {i} (frame-{i}.webp, číslo od 1, min. 3 číslice)',
      'src-mobile': 'vzor cesty k mobilní sadě (prázdné = desktopová sada i na mobilu)',
      'count': 'počet snímků sady src',
      'count-mobile': 'počet snímků sady src-mobile',
      'length': 'výška rodiče = délka scény',
      'scrub': 'zpoždění dojezdu animace za scrollem (0 = přesně se scrollem)',
      'max-dpr': 'strop devicePixelRatio canvasu',
      'preload-step': 'první průchod načítá každý n-tý snímek',
      'batch': 'počet snímků na jeden idle krok',
    },
    roles: [
      { sel: '[data-frames-sticky]', desc: 'sticky obal 100svh', required: true },
      { sel: '[data-frames-poster]', desc: '<picture> s posterem (1. snímek); v heru loading="eager" fetchpriority="high", jinak lazy', required: true },
    ],
  },
};

/** dokumentace 3D jádra (CORE v schema.ts) */
export const CORE_DOCS = {
  status: 'funkční (fixture /playground-core)',
  does: 'Trvalý 3D objekt za obsahem (three.js, fixed canvas [data-core-canvas]), řízený kotvami data-core na sekcích: mezi kotvami plynule mění polohu, velikost, krytí, tvar (morph na stejné mřížce vrcholů) a materiál. Ve scéně je jeden materiál jednoho typu: MeshPhysicalMaterial jen když předvolba na stránce chce transmission nebo clearcoat (glass, chrome), jinak MeshStandardMaterial (matte, metal; levnější překlad shaderů → nižší TBT). Otáčení jen se scrollem (bez samovolné rotace), myš jen na desktopu. Kreslí se jen při změně, pauza ve skrytém tabu, DPR max. 1.5 mobil / 2 desktop. Markup dává komponenta CoreStage.astro. Načtení: do té doby poster 1. kotvy; po LCP + requestIdleCallback (timeout 2000 ms), nebo dřív při scrollu, když je 1. kotva do 1 obrazovky, se spustí worker (core/worker.ts), převezme canvas (OffscreenCanvas) a celá scéna včetně three.js běží mimo hlavní vlákno; po 1. snímku canvas a poster prolnou za 400 ms. Poster: tools/render-core-poster.mjs (postbuild) → public/core/<page>-desktop|mobile.webp + <page>.json s hashem ze zdrojů (scene.ts, shapes.ts, anchors.ts, CORE, 1. kotva, --core-color); hash nesedí a render selže → build vypíše „poster zastaralý“.',
  mobile: 'každá kotva má mobilní polohu (mobile); objekt nesmí krýt čitelný text, nebo je za textem tlumený (o ≤ 0.3); bez transmission (sklo = clearcoat + opacity + prostředí)',
  fallback: 'bez WebGL, softwarový render (zjistí worker před importem three.js), prohlížeč bez Worker / OffscreenCanvas, reduced motion, Save-Data, ?nogl, neplatný JSON kotev: jen poster (CSS koule [data-core-fallback], když poster chybí), chunk three se nestáhne; bez JS poster',
  canvas: {
    material: 'výchozí předvolba materiálu stránky (glass | chrome | matte | metal); kotva ji může přepsat klíčem material',
  } as Record<string, string>,
  anchor: {
    x: 'vodorovná poloha: podíl poloviny šířky okna (0 = střed, kladné = vpravo)',
    y: 'svislá poloha: podíl poloviny výšky okna (kladné = nahoru)',
    s: 'velikost (scale)',
    o: 'krytí (opacity)',
    shape: 'tvar z registru (registerShape): sphere | superellipsoid | superbox | rounded-box | vlastní; parametry tvaru jsou klíče kotvy (viz Tvary)',
    material: 'předvolba materiálu kotvy (glass | chrome | matte | metal); prázdné = data-core-material stránky; mezi kotvami se čísla i barvy světel prolínají',
    m: 'okno morphu tvaru na cestě K této kotvě [od, do] (podíl úseku); [0.75, 1] = tvar dojede, až je kotva doma',
    mobile: 'objekt {x, y, s, o} s absolutními hodnotami pro mobil; chybí = x 0, y + 0.25 (aspoň 0.55: objekt v horní části nad textem), s × 0.6, o × 0.6; překryv textu hlídá tools/probe-core.mjs',
    at: 'posun kotvy ve vh od začátku sekce (jen u pinnuté / sticky sekce s více kotvami)',
    ease: '"linear" = úsek K této kotvě bez smoothstep (objekt jede přesně se scrollem)',
    spin: 'podíl otáčení se scrollem (1 = celé, 0 = objekt stojí v základním natočení −0.45 rad, jen myš); mezi kotvami se prolíná. Ploché tvary (rounded-box s malým d) dát 0, jinak se v domovské poloze mohou natočit hranou k divákovi (natočení = 0.6 rad na výšku okna od začátku stránky)',
  } as Record<string, string>,
  materials: {
    glass: 'sklo: transmission 1 (jen desktop), ior 1.45, clearcoat; na mobilu bez transmission (clearcoat + opacity 0.82 + prostředí)',
    chrome: 'kov: metalness 1, roughness 0.12, silnější odrazy prostředí',
    matte: 'mat: roughness 0.78, barva webu (tint 0.85), slabé odrazy',
    metal: 'kov s barevnými světly (modré klíčové 0x6f8cff, růžové doplňkové 0xff8fd0, art direction CV apecka.com): metalness 0.9, roughness 0.2, plná barva webu (tint 1); bez transmission a clearcoatu → MeshStandardMaterial, když je na stránce jediný',
  } as Record<string, string>,
  shapes: {
    sphere: 'koule (výchozí)',
    superellipsoid: 'superkvadrika: e = exponent kolem osy y, n = exponent od pólu k pólu (1 = koule, < 1 hranatější, > 1 špičatější)',
    superbox: 'superelipsoid s poloosami (deska, telefon, monitor): w, h, d = rozměry (koule = 2), n = exponent (2 = elipsoid, 8–14 = kvádr s plynule zaoblenými hranami); hrany hladké i na řídké síti, pro ploché tvary lepší než rounded-box',
    'rounded-box': 'zaoblený kvádr: w, h, d = rozměry (koule = 2), r = poloměr zaoblení (zakřivení jen v úzkém pásu hran: na řídké síti hranaté rohy, pro ploché tvary raději superbox)',
  } as Record<string, string>,
  shapeParams: {
    'superellipsoid.e': 'exponent kolem osy y',
    'superellipsoid.n': 'exponent od pólu k pólu',
    'superbox.w': 'šířka',
    'superbox.h': 'výška',
    'superbox.d': 'hloubka',
    'superbox.n': 'exponent (ostrost hran)',
    'rounded-box.w': 'šířka',
    'rounded-box.h': 'výška',
    'rounded-box.d': 'hloubka',
    'rounded-box.r': 'poloměr zaoblení hran',
  } as Record<string, string>,
  roles: [
    { sel: '[data-core-canvas]', desc: 'fixed canvas za obsahem (aria-hidden), opacity 0 do 1. snímku; data-core-material = výchozí materiál, data-core-page = název posteru', required: true },
    { sel: '[data-core-poster]', desc: 'poster objektu v 1. kotvě (<picture>, desktop + mobil podle --bp-mobile, WebP ≤ 60 KB) v 1. obrazovce stránky, soubor s fetchpriority high; plochou menší než text hera (LCP = text)' },
    { sel: '[data-core-fallback]', desc: 'statická CSS koule na místě 1. kotvy, když poster chybí (nevyrenderoval se)' },
    { sel: '[data-core]', desc: 'kotva na sekci nebo markeru (JSON, pole kotev povoleno)', required: true },
  ] as { sel: string; desc: string; required?: boolean }[],
};
