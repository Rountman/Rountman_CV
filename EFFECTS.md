# EFFECTS – knihovna efektů scroll-starteru

> **Generováno z `src/scripts/motion/schema.ts` skriptem `tools/gen-effects-doc.mjs` (spouští se v `prebuild`). Ručně needitovat** – změny patří do schémat.

Konvence: hlavní atribut = efekt, jeho hodnota = varianta (`data-horizontal="pin"`), nebo prázdná; výjimka `data-speed="k"` = jediné číslo. Parametr = `data-<efekt>-<param>`. Chybí / prázdný = výchozí hodnota; číslo mimo rozsah = ořez na min / max + `console.warn` (efekt běží dál); neplatné číslo = výchozí + `console.warn`. Parametr s proměnnou CSS se zapíše jako inline proměnná jen tehdy, když je atribut vyplněný (jinak platí CSS / tokeny webu). Role v markupu = prvky, které efekt hledá uvnitř sebe.

Pořadí inicializace = pořadí v DOM (registr), každý prvek izolovaně: chyba jednoho = `console.error` s názvem efektu a statický prvek, ostatní běží.

## Přehled

Cena init = čas inicializace efektu na 1 prvek bez čekajícího layoutu (`npm run check:cost`, `tools/effect-cost.json`, měřeno 2026-11-29): desktop 1440×900 / mobil = emulace Lighthouse 412×823, CPU zpomalené 4×, medián 3 načtení. Efekty se inicializují každý ve vlastní úloze (scheduler.yield / setTimeout 0), proto cena nad ~40 ms = vlastní long task.

| Atribut | Varianty | Co dělá | Kdy běží | Cena init desktop / mobil | Stav |
|---|---|---|---|---|---|
| [`data-intro`](#intro) | – | Nadpis při načtení vyjede po znacích (SplitText s maskou řádků, po intru revert na čistý text) | desktop i mobil, jen bez reduced motion, po fonts.ready | 21.3 / 20.8 ms | funkční (fixture) |
| [`data-hero-zoom`](#hero-zoom) | – | Průlet skrz nadpis hera jako sticky scéna: nadpis se zvětšuje a rozšiřuje (osa wdth z tokenu --font-wdth), až jím divák proletí | desktop i mobil, jen bez reduced motion, hned | 20.1 / 17.4 ms | funkční (playground) |
| [`data-depth-scenes`](#depth-scenes) | – | Scény z hloubky jako sticky scéna: každá přiletí z dálky, drží a odletí k divákovi; první nepřilétá, poslední neodlétá | desktop i mobil, jen bez reduced motion, hned | 8.7 / 13.1 ms | funkční (playground) |
| [`data-tunnel`](#tunnel) | – | 3D tunel jako sticky scéna s dojezdem: položky na zlatém úhlu, kamera jimi proletí; popisek skupiny nejbližší položky | desktop i mobil, jen bez reduced motion, hned | 3.5 / 4.6 ms | funkční (fixture) |
| [`data-assemble`](#assemble) | – | Položky přiletí z hloubky (deterministický náhodný start) a složí mřížku; sticky scéna bez dojezdu: výška rodiče (length + 100) svh, ScrollTrigger top top → bottom bottom, posledních hold timeline je držení a sekce odjíždí se složenou statickou mřížkou | desktop i mobil, jen bez reduced motion, hned | 23.6 / 25.6 ms | funkční (fixture) |
| [`data-scrub-words`](#scrub-words) | – | Slova odstavce se rozsvěcují podle scrollu (SplitText words, opacity max(from, minimum pro kontrast) → 1, scrub) | desktop i mobil, jen bez reduced motion, po fonts.ready | 8.8 / 9.8 ms | funkční (fixture) |
| [`data-horizontal`](#horizontal) | `data-horizontal`, `data-horizontal="pin"` | Vodorovný pás karet: levý sloupec (nadpis, popis, počítadlo, progress) stojí, karty jedou oknem s maskou, dokud levá hrana poslední karty nedojede do fokusu; pak držení | jen desktop (≥ 900 px), jen bez reduced motion, hned | 28.6 / – ms | funkční (playground), pin varianta na fixture /playground-pin |
| [`data-stages`](#stages) | – | Sticky příběh bez pinu: aktivní panel = marker s horní hranou nejblíž horní hraně okna; neaktivní panel inert | desktop i mobil, i při reduced motion, hned | 4.7 / 5.9 ms | funkční (fixture) |
| [`data-rule`](#rule) | – | Linka se narýsuje zleva doprava podle scrollu (scaleX 0 → 1, scrub) | desktop i mobil, jen bez reduced motion, hned | 15.6 / 19.5 ms | funkční (fixture) |
| [`data-reveal`](#reveal) | `data-reveal`, `data-reveal="inset"`, `data-reveal="circle"`, `data-reveal="wipe"` | Odkrytí ořezem (clip-path) podle scrollu, čistě v CSS: animation-timeline: view() v @supports, rozsah animation-range entry 10 % → cover 40 %, easing cubic-bezier(0.2, 0.7, 0.2, 1), fill both | desktop i mobil, jen bez reduced motion, hned | 0.2 / 0.2 ms | funkční (playground) |
| [`data-blur-in`](#blur-in) | – | Nadpis se zaostří a vyjede podle scrollu, celý prvek (bez SplitText), čistě v CSS: animation-timeline: view() v @supports | desktop i mobil, jen bez reduced motion, hned | 0.6 / 0.6 ms | funkční (playground) |
| [`data-marquee`](#marquee) | `data-marquee`, `data-marquee="left"`, `data-marquee="right"` | Nekonečný vodorovný pás: obsah se zduplikuje (klony aria-hidden="true" + inert) tak, aby pás pokryl 2× šířku okna, a jede translateX přes gsap.ticker; poloha modulo délka jedné sady = smyčka bez skoku | desktop i mobil, jen bez reduced motion, hned | 4.6 / 3.8 ms | funkční (playground) |
| [`data-stack`](#stack) | – | Sticky stoh karet bez pinu: karta i drží na top = max(--stack-top, --header-h + 8 px) + i × offset | desktop i mobil, jen bez reduced motion, hned | 26.1 / 26.5 ms | funkční (playground) |
| [`data-speed`](#speed) | hodnota = k (0.85, 0.7 – 1.3) | Paralaxa: posun d = (1 − k) × výška okna, symetricky −d/2 → +d/2 během průjezdu prvku oknem (top bottom → bottom top měřeno z layoutu); ve středu průjezdu je prvek na místě | jen desktop (≥ 900 px), jen bez reduced motion, hned | 4.3 / – ms | funkční (playground) |
| [`data-speed-inner`](#speed-inner) | – | Paralaxa uvnitř masky: rámeček (overflow: hidden) stojí, obrázek scale jede yPercent −y → +y při průjezdu rámečku | jen desktop (≥ 900 px), jen bez reduced motion, hned | 2.3 / – ms | funkční (playground) |
| [`data-frames`](#frames) | – | Sekvence snímků jako sticky scéna: canvas nad posterem, snímek = round(průběh × (n − 1)); stahování až 1 obrazovku před sekcí (1. snímek, každý preload-step., zbytek po batch v idle); chybí-li snímek, kreslí se nejbližší načtený | desktop i mobil, jen bez reduced motion, hned | 14.1 / 7.1 ms | funkční (playground) |

## intro

`data-intro` · desktop i mobil, jen bez reduced motion, po fonts.ready · stav: funkční (fixture)

Nadpis při načtení vyjede po znacích (SplitText s maskou řádků, po intru revert na čistý text). Max. 1 na stránku.

**Parametry**

| Atribut | Výchozí | Rozsah | Jednotka | Popis |
|---|---|---|---|---|
| `data-intro-duration` | 1.1 | 0.2 – 3 | s | délka vyjetí znaku a posunu rise prvků |
| `data-intro-stagger` | 0.022 | 0 – 0.2 | s | rozestup znaků |
| `data-intro-y-percent` | 115 | 0 – 200 | % | odkud znak vyjede (yPercent výšky řádku) |
| `data-intro-rise-stagger` | 0.06 | 0 – 0.5 | s | rozestup rise prvků |
| `data-intro-fade-duration` | 0.8 | 0.1 – 3 | s | délka objevení fade prvků |
| `data-intro-fade-stagger` | 0.08 | 0 – 0.5 | s | rozestup fade prvků |
| `data-intro-fade-overlap` | 0.6 | 0 – 2 | s | o kolik dřív před koncem znaků fade začne |
| `data-intro-rise` | 14 | 0 – 80 | px | výchozí posun rise a fade prvků (CSS proměnná, jen když je vyplněno) (CSS `--intro-rise` na :root, jen když je vyplněný) |

**Role v markupu**

- `[data-intro-rise]`: prvek vidět od začátku (LCP), intro ho jen posune nahoru
- `[data-intro-fade]`: prvek se objeví po intru (opacity 0 → 1)

**Mobil (< 900 px):** stejné jako desktop

**Fallback:** reduced motion a bez JS: nadpis, rise i fade prvky vidět hned (třídu .motion přidá jen skript); zdržený skript (pomalá síť): nadpis se po 2,5 s ukáže sám (CSS pojistka, brána 18e), fade prvky až se skriptem

**Cena inicializace (1 prvek):** 21.3 / 20.8 ms (desktop 1440×900 / mobil = emulace Lighthouse 412×823; CPU 4×, medián 3 načtení; – = na tom zařízení neběží)

## hero-zoom

`data-hero-zoom` · desktop i mobil, jen bez reduced motion, hned · stav: funkční (playground)

Průlet skrz nadpis hera jako sticky scéna: nadpis se zvětšuje a rozšiřuje (osa wdth z tokenu --font-wdth), až jím divák proletí. ScrollTrigger rodič top top → bottom top, sticky drží (length − 100) svh, zbytek dojíždí s odjezdem hera.

**Parametry**

| Atribut | Výchozí | Rozsah | Jednotka | Popis |
|---|---|---|---|---|
| `data-hero-zoom-length` | 180 | 120 – 400 | svh | výška rodiče = délka efektu (sticky drží length − 100) |
| `data-hero-zoom-scale` | 3.2 | 1 – 8 | – | konečné zvětšení nadpisu (desktop) |
| `data-hero-zoom-scale-mobile` | 1.8 | 1 – 4 | – | konečné zvětšení na mobilu |
| `data-hero-zoom-scale-end` | 0.75 | 0.3 – 0.95 | – | kde na timeline (0–1) zvětšení končí a začíná mizení (opacity, blur) |
| `data-hero-zoom-wdth-end` | 0.5 | 0.1 – 1 | – | kde na timeline (0–1) dojede osa wdth na max |
| `data-hero-zoom-blur` | 8 | 0 – 24 | px | rozostření při mizení (jen desktop) |
| `data-hero-zoom-fade-end` | 0.2 | 0.05 – 0.6 | – | kde na timeline (0–1) zmizí [data-hero-zoom-fade] prvky |
| `data-hero-zoom-scrub` | 0.6 | 0 – 3 | s | zpoždění dojezdu animace za scrollem (0 = přesně se scrollem) |

**Role v markupu**

- `.zoom-sticky` (povinná): sticky obal 100svh
- `.zoom-name` (povinná): plocha přes celou obrazovku, nadpis na středu
- `[data-hero-zoom-name]` (povinná): nadpis (pevná šířka kontejneru), každý řádek = span ukotvený left 50 % + translate −50 %
- `[data-hero-zoom-fade]`: prvky, které zmizí v 0 – fade-end

**Mobil (< 900 px):** scale do scale-mobile, bez wdth a bez bluru

**Fallback:** reduced motion a bez JS: statický hero 100svh, nadpis plně čitelný (LCP)

**Cena inicializace (1 prvek):** 20.1 / 17.4 ms (desktop 1440×900 / mobil = emulace Lighthouse 412×823; CPU 4×, medián 3 načtení; – = na tom zařízení neběží)

## depth-scenes

`data-depth-scenes` · desktop i mobil, jen bez reduced motion, hned · stav: funkční (playground)

Scény z hloubky jako sticky scéna: každá přiletí z dálky, drží a odletí k divákovi; první nepřilétá, poslední neodlétá. Scéna i začíná v (1 − overlap) × step × i; výška rodiče = (1 − overlap) × step × n + 100svh; ScrollTrigger top top → bottom bottom.

**Parametry**

| Atribut | Výchozí | Rozsah | Jednotka | Popis |
|---|---|---|---|---|
| `data-depth-scenes-step` | 80 | 40 – 200 | svh | dráha jedné scény L |
| `data-depth-scenes-overlap` | 0.3 | 0.1 – 0.45 | – | podíl L na příchod i odlet (překryv sousedních scén); držení = L × (1 − 2 × overlap) |
| `data-depth-scenes-scale-from` | 0.3 | 0.05 – 1 | – | scale na začátku příchodu |
| `data-depth-scenes-scale-out` | 2.4 | 1 – 5 | – | scale na konci odletu |
| `data-depth-scenes-blur-in` | 16 | 0 – 40 | px | rozostření na začátku příchodu |
| `data-depth-scenes-blur-out` | 8 | 0 – 40 | px | rozostření na konci odletu |
| `data-depth-scenes-scrub` | 0.6 | 0 – 3 | s | zpoždění dojezdu animace za scrollem (0 = přesně se scrollem) |
| `data-depth-scenes-mobile-y` | 24 | 0 – 120 | px | mobil: odkud scéna vyjede |
| `data-depth-scenes-mobile-duration` | 0.6 | 0.1 – 2 | s | mobil: délka revealu |

**Role v markupu**

- `.scenes-sticky` (povinná): sticky obal 100svh (hlavička + scény)
- `[data-depth-scenes-item]` (povinná): jedna scéna (nadpis + 1–2 věty)
- `[data-depth-scenes-counter]`: počítadlo „01 / 03“ (aria-hidden)

**Mobil (< 900 px):** bez sticky, scény pod sebou, reveal opacity 0 → 1 a y mobile-y → 0 při top 85 %, bez bluru

**Fallback:** reduced motion a bez JS: scény pod sebou, plně čitelné

**Cena inicializace (1 prvek):** 8.7 / 13.1 ms (desktop 1440×900 / mobil = emulace Lighthouse 412×823; CPU 4×, medián 3 načtení; – = na tom zařízení neběží)

## tunnel

`data-tunnel` · desktop i mobil, jen bez reduced motion, hned · stav: funkční (fixture)

3D tunel jako sticky scéna s dojezdem: položky na zlatém úhlu, kamera jimi proletí; popisek skupiny nejbližší položky. Výška rodiče (length + 100) svh, ScrollTrigger top top → bottom top; sticky drží length, posledních 100svh dojíždí s odjezdem sekce.

**Parametry**

| Atribut | Výchozí | Rozsah | Jednotka | Popis |
|---|---|---|---|---|
| `data-tunnel-step` | 350 | 100 – 1000 | px | vzdálenost položek v ose z (desktop) |
| `data-tunnel-step-mobile` | 300 | 100 – 1000 | px | vzdálenost položek v ose z (mobil) |
| `data-tunnel-length` | 220 | 50 – 600 | svh | délka sticky části; výška rodiče = length + 100 (dojezd) |
| `data-tunnel-scrub` | 0.6 | 0 – 3 | s | zpoždění dojezdu animace za scrollem (0 = přesně se scrollem) |
| `data-tunnel-radius-min` | 18 | 0 – 50 | vw/vh | nejmenší poloměr |
| `data-tunnel-radius-max` | 42 | 5 – 60 | vw/vh | největší poloměr |
| `data-tunnel-radius-y-mobile-min` | 12 | 0 – 50 | vh | mobil: nejmenší svislý poloměr |
| `data-tunnel-radius-y-mobile-max` | 34 | 5 – 60 | vh | mobil: největší svislý poloměr |
| `data-tunnel-far` | 3500 | 1000 – 10000 | px | odkud (z) je položka vidět |
| `data-tunnel-fade-in` | 1000 | 100 – 5000 | px | náběh opacity za hranicí far |
| `data-tunnel-near` | 200 | 0 – 1000 | px | od kolika z položka mizí |
| `data-tunnel-gone` | 700 | 200 – 2000 | px | z, kde položka zmizí úplně |
| `data-tunnel-near-mobile` | 100 | 0 – 400 | px | mobil: od kolika z položka mizí |
| `data-tunnel-gone-mobile` | 400 | 100 – 400 | px | mobil: z, kde položka zmizí (≤ 400 px → scale ≤ 1,8 při perspective 900px) |

**Role v markupu**

- `[data-tunnel-sticky]` (povinná): sticky obal 100svh (střed + seznam položek); bez něj efekt vypíše chybu a sekce zůstane statická
- `[data-tunnel-z]` (povinná): položka tunelu (hodnota = skupina pro popisek)
- `[data-tunnel-label]`: popisek skupiny nejbližší položky
- `[data-tunnel-intro]`: úvodní věta, zmizí mezi 12 a 20 % sticky části

**Mobil (< 900 px):** stejná sticky scéna, kratší krok z (step-mobile), svisle menší poloměr, položky blíž než gone-mobile nejsou (scale ≤ 1,8); bez bluru

**Fallback:** reduced motion a bez JS: položky jako seznam

**Cena inicializace (1 prvek):** 3.5 / 4.6 ms (desktop 1440×900 / mobil = emulace Lighthouse 412×823; CPU 4×, medián 3 načtení; – = na tom zařízení neběží)

## assemble

`data-assemble` · desktop i mobil, jen bez reduced motion, hned · stav: funkční (fixture)

Položky přiletí z hloubky (deterministický náhodný start) a složí mřížku; sticky scéna bez dojezdu: výška rodiče (length + 100) svh, ScrollTrigger top top → bottom bottom, posledních hold timeline je držení a sekce odjíždí se složenou statickou mřížkou.

**Parametry**

| Atribut | Výchozí | Rozsah | Jednotka | Popis |
|---|---|---|---|---|
| `data-assemble-length` | 120 | 50 – 400 | svh | délka sticky části = délka efektu; výška rodiče = length + 100 |
| `data-assemble-hold` | 0.25 | 0 – 0.6 | – | podíl timeline na držení složené mřížky (na konci) |
| `data-assemble-scrub` | 0.6 | 0 – 3 | s | zpoždění dojezdu animace za scrollem (0 = přesně se scrollem) |
| `data-assemble-spread-x` | 40 | 0 – 100 | vw | vodorovný rozptyl startu |
| `data-assemble-spread-y` | 30 | 0 – 100 | vh | svislý rozptyl startu |
| `data-assemble-depth` | 3000 | 0 – 8000 | px | hloubka startu (z = −depth) |
| `data-assemble-depth-jitter` | 1000 | 0 – 4000 | px | rozptyl hloubky ± |
| `data-assemble-blur` | 6 | 0 – 24 | px | rozostření na startu |
| `data-assemble-item` | 0.5 | 0.1 – 2 | – | délka příletu položky (podíl timeline) |
| `data-assemble-group-gap` | 0.08 | 0 – 0.5 | – | posun startu další skupiny |
| `data-assemble-stagger` | 0.02 | 0 – 0.2 | – | rozestup položek ve skupině |
| `data-assemble-rule` | 0.15 | 0.05 – 1 | – | délka narýsování linky skupiny |
| `data-assemble-mobile-y` | 24 | 0 – 120 | px | mobil: odkud položky vyjedou |
| `data-assemble-mobile-stagger` | 0.03 | 0 – 0.3 | s | mobil: rozestup položek |

**Role v markupu**

- `[data-assemble-sticky]` (povinná): sticky obal 100svh (nadpis + mřížka); bez něj efekt vypíše chybu a sekce zůstane statická
- `[data-assemble-grid]`: mřížka skupin: knihovna jí dá perspective 1000px (3D prostor příletu)
- `[data-assemble-group]` (povinná): skupina položek
- `[data-assemble-item]` (povinná): položka
- `[data-assemble-rule]`: linka skupiny, narýsuje se po dosednutí první položky

**Mobil (< 900 px):** bez sticky a bez z, každá skupina vyjede při vjezdu (y mobile-y, stagger mobile-stagger)

**Fallback:** reduced motion a bez JS: statická mřížka

**Cena inicializace (1 prvek):** 23.6 / 25.6 ms (desktop 1440×900 / mobil = emulace Lighthouse 412×823; CPU 4×, medián 3 načtení; – = na tom zařízení neběží)

## scrub-words

`data-scrub-words` · desktop i mobil, jen bez reduced motion, po fonts.ready · stav: funkční (fixture)

Slova odstavce se rozsvěcují podle scrollu (SplitText words, opacity max(from, minimum pro kontrast) → 1, scrub).

**Parametry**

| Atribut | Výchozí | Rozsah | Jednotka | Popis |
|---|---|---|---|---|
| `data-scrub-words-from` | 0.14 | 0 – 1 | – | výchozí opacity slov |
| `data-scrub-words-stagger` | 0.1 | 0 – 1 | – | rozestup slov |
| `data-scrub-words-start` | `top 80%` | – | – | start ScrollTriggeru |
| `data-scrub-words-end` | `bottom 45%` | – | – | end ScrollTriggeru |
| `data-scrub-words-contrast` | `aa` | – | – | aa = výchozí opacity aspoň minimum pro kontrast WCAG AA proti pozadí (3:1 velký text, 4,5:1 ostatní; počítá se z barev a velikosti písma); pozadí není jednolitá barva → pevné minimum 0.5 + console.warn; off = jen from (audit kontrastu v Lighthouse neprojde) |

**Role v markupu**

– (efekt pracuje jen s prvkem samotným)

**Mobil (< 900 px):** stejné jako desktop

**Fallback:** reduced motion a bez JS: plný text

**Cena inicializace (1 prvek):** 8.8 / 9.8 ms (desktop 1440×900 / mobil = emulace Lighthouse 412×823; CPU 4×, medián 3 načtení; – = na tom zařízení neběží)

## horizontal

`data-horizontal` · jen desktop (≥ 900 px), jen bez reduced motion, hned · stav: funkční (playground), pin varianta na fixture /playground-pin

Vodorovný pás karet: levý sloupec (nadpis, popis, počítadlo, progress) stojí, karty jedou oknem s maskou, dokud levá hrana poslední karty nedojede do fokusu; pak držení. Dráha = levá hrana poslední karty − fokus při x 0.

**Varianty**

- `data-horizontal`: sticky scéna bez pinu (výchozí): výška sekce = dráha / (1 − hold) + 100svh, ScrollTrigger top top → bottom bottom
- `data-horizontal="pin"`: GSAP pin (jen s důvodem: synchronizace UI s timeline tam, kde sekce nesmí dostat dopočítanou výšku): délka pinu = dráha / (1 − hold)

**Parametry**

| Atribut | Výchozí | Rozsah | Jednotka | Popis |
|---|---|---|---|---|
| `data-horizontal-hold` | 0.2 | 0 – 0.6 | – | podíl CELKOVÉ délky scény na držení (obě varianty) |
| `data-horizontal-scrub` | 0.6 | 0 – 3 | s | zpoždění dojezdu animace za scrollem (0 = přesně se scrollem) |
| `data-horizontal-counter-y` | 12 | 0 – 100 | % | posun počítadla při změně roku (yPercent) |
| `data-horizontal-counter-duration` | 0.5 | 0 – 2 | s | délka animace počítadla |
| `data-horizontal-focus` | `4vw` | – | – | fokus = levá hrana okna + focus; maska na levé hraně končí ve fokusu (CSS `--focus`, jen když je vyplněný) |
| `data-horizontal-card-width` | `clamp(18rem, 26vw, 25rem)` | – | – | šířka karty (pevná → dráha se po načtení obrázků nemění) (CSS `--card-w`, jen když je vyplněný) |
| `data-horizontal-side-width` | `max(22rem, 30vw)` | – | – | šířka levého sloupce (CSS `--side-w`, jen když je vyplněný) |
| `data-horizontal-card-gap` | `clamp(2rem, 4vw, 4rem)` | – | – | mezera mezi kartami (CSS `--card-gap`, jen když je vyplněný) |

**Role v markupu**

- `.h-sticky` (povinná): sticky obal 100svh (sloupec + okno)
- `[data-horizontal-track]` (povinná): pás karet uvnitř okna (rodič = okno s maskou)
- `[data-horizontal-year]` (povinná): karta (hodnota = text počítadla)
- `[data-horizontal-counter]`: počítadlo podle aktivní karty (aria-hidden)
- `[data-horizontal-progress]`: progress posunu (scaleX)

**Mobil (< 900 px):** vypnuto: karty pod sebou, bez sticky a posunu

**Fallback:** reduced motion a bez JS: karty pod sebou

**Cena inicializace (1 prvek):** 28.6 / – ms (desktop 1440×900 / mobil = emulace Lighthouse 412×823; CPU 4×, medián 3 načtení; – = na tom zařízení neběží)

## stages

`data-stages` · desktop i mobil, i při reduced motion, hned · stav: funkční (fixture)

Sticky příběh bez pinu: aktivní panel = marker s horní hranou nejblíž horní hraně okna; neaktivní panel inert. Výšku sekce dává CSS webu (např. 3 markery po 100vh → 300vh). Běží i při reduced motion (stav obsahu).

**Parametry**

– (žádné)

**Role v markupu**

- `[data-stages-mark]` (povinná): marker etapy (absolutně, top: var(--at), 100vh)
- `[data-stages-panel]` (povinná): panel etapy
- `[data-stages-step]`: ukazatel etapy

**Mobil (< 900 px):** stejné jako desktop (layout panelů řeší CSS webu)

**Fallback:** bez JS: panely pod sebou

**Cena inicializace (1 prvek):** 4.7 / 5.9 ms (desktop 1440×900 / mobil = emulace Lighthouse 412×823; CPU 4×, medián 3 načtení; – = na tom zařízení neběží)

## rule

`data-rule` · desktop i mobil, jen bez reduced motion, hned · stav: funkční (fixture)

Linka se narýsuje zleva doprava podle scrollu (scaleX 0 → 1, scrub).

**Parametry**

| Atribut | Výchozí | Rozsah | Jednotka | Popis |
|---|---|---|---|---|
| `data-rule-start` | `top 92%` | – | – | start ScrollTriggeru |
| `data-rule-end` | `top 60%` | – | – | end ScrollTriggeru |

**Role v markupu**

– (efekt pracuje jen s prvkem samotným)

**Mobil (< 900 px):** stejné jako desktop

**Fallback:** reduced motion a bez JS: linka vidět

**Cena inicializace (1 prvek):** 15.6 / 19.5 ms (desktop 1440×900 / mobil = emulace Lighthouse 412×823; CPU 4×, medián 3 načtení; – = na tom zařízení neběží)

## reveal

`data-reveal` · desktop i mobil, jen bez reduced motion, hned · stav: funkční (playground)

Odkrytí ořezem (clip-path) podle scrollu, čistě v CSS: animation-timeline: view() v @supports, rozsah animation-range entry 10 % → cover 40 %, easing cubic-bezier(0.2, 0.7, 0.2, 1), fill both. JS jen zapíše parametry jako proměnné CSS; žádný ScrollTrigger, žádná práce na hlavním vlákně při scrollu.

> **Pozor:** nikdy na LCP obrázek v heru: ořez na začátku rozsahu skryje část LCP prvku a zdrží LCP. Prvek v první obrazovce při načtení = console.warn.

**Varianty**

- `data-reveal`: jako inset
- `data-reveal="inset"`: inset(12% 12% 12% 12% round 24px) → inset(0 0 0 0 round 0)
- `data-reveal="circle"`: circle(10% at 50% 50%) → circle(75% at 50% 50%) (75 % zakryje i rohy)
- `data-reveal="wipe"`: inset(100% 0 0 0) → inset(0 0 0 0) (zdola nahoru)

**Parametry**

| Atribut | Výchozí | Rozsah | Jednotka | Popis |
|---|---|---|---|---|
| `data-reveal-start` | 10 | 0 – 100 | % | začátek rozsahu: entry X % (prvek X % své výšky ve viewportu) (CSS `--reveal-start`, jen když je vyplněný) |
| `data-reveal-end` | 40 | 0 – 100 | % | konec rozsahu: cover X % (celý průjezd prvku oknem = 100 %) (CSS `--reveal-end`, jen když je vyplněný) |

**Role v markupu**

– (efekt pracuje jen s prvkem samotným)

**Mobil (< 900 px):** stejné jako desktop

**Fallback:** reduced motion, „Bez animací“ (klidný režim), bez JS a prohlížeč bez scroll-driven animací: clip-path none (obsah rovnou celý vidět)

**Cena inicializace (1 prvek):** 0.2 / 0.2 ms (desktop 1440×900 / mobil = emulace Lighthouse 412×823; CPU 4×, medián 3 načtení; – = na tom zařízení neběží)

## blur-in

`data-blur-in` · desktop i mobil, jen bez reduced motion, hned · stav: funkční (playground)

Nadpis se zaostří a vyjede podle scrollu, celý prvek (bez SplitText), čistě v CSS: animation-timeline: view() v @supports. Desktop: filter blur(12px) → 0, opacity 0 → 1, translate 0 16px → 0; rozsah animation-range entry 0 % → cover 30 %, easing cubic-bezier(0.2, 0.7, 0.2, 1), fill both. JS jen zapíše parametry jako proměnné CSS.

> **Pozor:** nikdy na hero / LCP prvek: opacity 0 a blur na začátku rozsahu zdrží LCP. Prvek v první obrazovce při načtení = console.warn.

**Parametry**

| Atribut | Výchozí | Rozsah | Jednotka | Popis |
|---|---|---|---|---|
| `data-blur-in-start` | 0 | 0 – 100 | % | začátek rozsahu: entry X % (CSS `--blur-in-start`, jen když je vyplněný) |
| `data-blur-in-end` | 30 | 0 – 100 | % | konec rozsahu: cover X % (CSS `--blur-in-end`, jen když je vyplněný) |

**Role v markupu**

– (efekt pracuje jen s prvkem samotným)

**Mobil (< 900 px):** bez bluru (filter na mobilu nikdy), jen opacity 0 → 1 a translate 16px → 0

**Fallback:** reduced motion, „Bez animací“ (klidný režim), bez JS a prohlížeč bez scroll-driven animací: bez animace, plně vidět

**Cena inicializace (1 prvek):** 0.6 / 0.6 ms (desktop 1440×900 / mobil = emulace Lighthouse 412×823; CPU 4×, medián 3 načtení; – = na tom zařízení neběží)

## marquee

`data-marquee` · desktop i mobil, jen bez reduced motion, hned · stav: funkční (playground)

Nekonečný vodorovný pás: obsah se zduplikuje (klony aria-hidden="true" + inert) tak, aby pás pokryl 2× šířku okna, a jede translateX přes gsap.ticker; poloha modulo délka jedné sady = smyčka bez skoku. Scroll pás zrychlí: rychlost = základ × (1 + min(|velocity| / 1000, 3)), směr podle směru scrollu, návrat k základu za 0,6 s (power2.out). Pauza mimo okno (IntersectionObserver), ve skrytém tabu, při najetí myší a při fokusu uvnitř.

**Varianty**

- `data-marquee`: jako left
- `data-marquee="left"`: pás jede doleva
- `data-marquee="right"`: pás jede doprava

**Parametry**

| Atribut | Výchozí | Rozsah | Jednotka | Popis |
|---|---|---|---|---|
| `data-marquee-speed` | 40 | 5 – 400 | px/s | základní rychlost (desktop) |
| `data-marquee-speed-mobile` | 28 | 5 – 400 | px/s | základní rychlost (mobil) |
| `data-marquee-gap` | `2.5rem` | – | – | mezera mezi položkami (i mezi sadami) (CSS `--marquee-gap`, jen když je vyplněný) |

**Role v markupu**

- `[data-marquee-track]` (povinná): seznam položek (ul / div), jeho děti se klonují

**Mobil (< 900 px):** stejné, základ 28 px/s (data-marquee-speed-mobile)

**Fallback:** reduced motion, „Bez animací“ (klidný režim) a bez JS: pás stojí, položky se zalomí do více řádků (flex-wrap), všechny vidět. WCAG 2.2.2 (pohyb déle než 5 s): mechanismus pro zastavení = přepínač „Bez animací“ v hlavičce (pás se zastaví a zalomí): web s marquee ho MUSÍ zapnout (<Base calm>, výchozí je vypnutý); navíc pauza při najetí myší a fokusu.

**Cena inicializace (1 prvek):** 4.6 / 3.8 ms (desktop 1440×900 / mobil = emulace Lighthouse 412×823; CPU 4×, medián 3 načtení; – = na tom zařízení neběží)

## stack

`data-stack` · desktop i mobil, jen bez reduced motion, hned · stav: funkční (playground)

Sticky stoh karet bez pinu: karta i drží na top = max(--stack-top, --header-h + 8 px) + i × offset. Když přijíždí karta i + 1 (její top od 'top bottom' po svůj sticky top), předchozí karta se zmenší 1 → scale a ztmaví (pseudo-prvek ::after, černá opacity 0 → dim; žádný filter). Scrub 0.5, ease none. Poslední karta zůstane plně čitelná a sekce pak normálně odjede (bez dojezdu, bez prázdné obrazovky, 0 pin-spacerů).

> **Pozor:** text karty se musí vejít do max. výšky min(80svh, 100svh − top − (n − 1) × offset − 2svh); jinak zkrátit text nebo zmenšit počet karet. Karta, která se nevejde = console.warn s indexem.

**Parametry**

| Atribut | Výchozí | Rozsah | Jednotka | Popis |
|---|---|---|---|---|
| `data-stack-top` | `12vh` | – | – | horní hrana stohu (sticky top 1. karty); vždy aspoň --header-h + 8 px (CSS `--stack-top`, jen když je vyplněný) |
| `data-stack-offset` | 16 | 0 – 48 | px | posun každé další karty dolů (desktop) |
| `data-stack-offset-mobile` | 10 | 0 – 48 | px | posun každé další karty dolů (mobil) |
| `data-stack-scale` | 0.92 | 0.8 – 1 | – | scale předchozí karty, když ji překryje další |
| `data-stack-dim` | 0.4 | 0 – 0.8 | – | opacity černého překryvu předchozí karty |

**Role v markupu**

- `[data-stack-card]` (povinná): karta stohu (min. 2), neprůhledné pozadí

**Mobil (< 900 px):** stejné, offset 10 px (data-stack-offset-mobile)

**Fallback:** reduced motion, „Bez animací“ (klidný režim) a bez JS: karty pod sebou bez sticky (třídu .stack-on dává JS)

**Cena inicializace (1 prvek):** 26.1 / 26.5 ms (desktop 1440×900 / mobil = emulace Lighthouse 412×823; CPU 4×, medián 3 načtení; – = na tom zařízení neběží)

## speed

`data-speed`="k" · jen desktop (≥ 900 px), jen bez reduced motion, hned · stav: funkční (playground)

Paralaxa: posun d = (1 − k) × výška okna, symetricky −d/2 → +d/2 během průjezdu prvku oknem (top bottom → bottom top měřeno z layoutu); ve středu průjezdu je prvek na místě.

**Parametry**

| Atribut | Výchozí | Rozsah | Jednotka | Popis |
|---|---|---|---|---|
| `data-speed="…"` | 0.85 | 0.7 – 1.3 | – | rychlost proti scrollu (< 1 pomaleji, > 1 rychleji); hodnota hlavního atributu, prázdná = výchozí |

**Role v markupu**

– (efekt pracuje jen s prvkem samotným)

**Mobil (< 900 px):** vypnuto, y 0

**Fallback:** reduced motion a bez JS: prvek stojí v layoutu

**Cena inicializace (1 prvek):** 4.3 / – ms (desktop 1440×900 / mobil = emulace Lighthouse 412×823; CPU 4×, medián 3 načtení; – = na tom zařízení neběží)

## speed-inner

`data-speed-inner` · jen desktop (≥ 900 px), jen bez reduced motion, hned · stav: funkční (playground)

Paralaxa uvnitř masky: rámeček (overflow: hidden) stojí, obrázek scale jede yPercent −y → +y při průjezdu rámečku. Rezerva na hraně = (scale − 1) / 2 − y (výchozí 1,5 % výšky; pod 1 % warn).

**Parametry**

| Atribut | Výchozí | Rozsah | Jednotka | Popis |
|---|---|---|---|---|
| `data-speed-inner-scale` | 1.15 | 1 – 1.5 | – | zvětšení obrázku v rámečku |
| `data-speed-inner-y` | 6 | 0 – 20 | % | posun obrázku ± (yPercent) |

**Role v markupu**

- `img` (povinná): obrázek v rámečku (pevné width/height, object-fit: cover)

**Mobil (< 900 px):** vypnuto: scale 1, yPercent 0

**Fallback:** reduced motion a bez JS: scale 1, yPercent 0 (scale dává jen JS)

**Cena inicializace (1 prvek):** 2.3 / – ms (desktop 1440×900 / mobil = emulace Lighthouse 412×823; CPU 4×, medián 3 načtení; – = na tom zařízení neběží)

## frames

`data-frames` · desktop i mobil, jen bez reduced motion, hned · stav: funkční (playground)

Sekvence snímků jako sticky scéna: canvas nad posterem, snímek = round(průběh × (n − 1)); stahování až 1 obrazovku před sekcí (1. snímek, každý preload-step., zbytek po batch v idle); chybí-li snímek, kreslí se nejbližší načtený.

**Parametry**

| Atribut | Výchozí | Rozsah | Jednotka | Popis |
|---|---|---|---|---|
| `data-frames-src` (povinný) | – | – | – | vzor cesty ke snímkům s {i} (frame-{i}.webp, číslo od 1, min. 3 číslice) |
| `data-frames-src-mobile` | – | – | – | vzor cesty k mobilní sadě (prázdné = desktopová sada i na mobilu) |
| `data-frames-count` | 60 | 2 – 600 | – | počet snímků sady src |
| `data-frames-count-mobile` | 60 | 2 – 600 | – | počet snímků sady src-mobile |
| `data-frames-length` | 250 | 120 – 1000 | svh | výška rodiče = délka scény |
| `data-frames-scrub` | 0.5 | 0 – 3 | s | zpoždění dojezdu animace za scrollem (0 = přesně se scrollem) |
| `data-frames-max-dpr` | 1.5 | 1 – 3 | – | strop devicePixelRatio canvasu |
| `data-frames-preload-step` | 8 | 1 – 32 | – | první průchod načítá každý n-tý snímek |
| `data-frames-batch` | 6 | 1 – 24 | – | počet snímků na jeden idle krok |

**Role v markupu**

- `[data-frames-sticky]` (povinná): sticky obal 100svh
- `[data-frames-poster]` (povinná): <picture> s posterem (1. snímek); v heru loading="eager" fetchpriority="high", jinak lazy

**Mobil (< 900 px):** jen mobilní sada (src-mobile, count-mobile), stejná sticky scéna

**Fallback:** reduced motion a bez JS: jen poster, 0 požadavků na sekvenci

**Cena inicializace (1 prvek):** 14.1 / 7.1 ms (desktop 1440×900 / mobil = emulace Lighthouse 412×823; CPU 4×, medián 3 načtení; – = na tom zařízení neběží)

## core

`data-core` (kotvy, JSON) · globální vrstva mimo registr (`src/scripts/core/`) · stav: funkční (fixture /playground-core)

Trvalý 3D objekt za obsahem (three.js, fixed canvas [data-core-canvas]), řízený kotvami data-core na sekcích: mezi kotvami plynule mění polohu, velikost, krytí, tvar (morph na stejné mřížce vrcholů) a materiál. Ve scéně je jeden materiál jednoho typu: MeshPhysicalMaterial jen když předvolba na stránce chce transmission nebo clearcoat (glass, chrome), jinak MeshStandardMaterial (matte, metal; levnější překlad shaderů → nižší TBT). Otáčení jen se scrollem (bez samovolné rotace), myš jen na desktopu. Kreslí se jen při změně, pauza ve skrytém tabu, DPR max. 1.5 mobil / 2 desktop. Markup dává komponenta CoreStage.astro. Načtení: do té doby poster 1. kotvy; po LCP + requestIdleCallback (timeout 2000 ms), nebo dřív při scrollu, když je 1. kotva do 1 obrazovky, se spustí worker (core/worker.ts), převezme canvas (OffscreenCanvas) a celá scéna včetně three.js běží mimo hlavní vlákno; po 1. snímku canvas a poster prolnou za 400 ms. Poster: tools/render-core-poster.mjs (postbuild) → public/core/<page>-desktop|mobile.webp + <page>.json s hashem ze zdrojů (scene.ts, shapes.ts, anchors.ts, CORE, 1. kotva, --core-color); hash nesedí a render selže → build vypíše „poster zastaralý“.

**Atributy canvasu**

| Atribut | Výchozí | Popis |
|---|---|---|
| `data-core-material` | `glass` | výchozí předvolba materiálu stránky (glass \| chrome \| matte \| metal); kotva ji může přepsat klíčem material |

**Klíče kotvy** (JSON v `data-core`; kotvy definovat v `src/data/*.ts`, do markupu přes `JSON.stringify`)

| Klíč | Výchozí | Rozsah | Jednotka | Popis |
|---|---|---|---|---|
| `x` | 0 | -1.2 – 1.2 | – | vodorovná poloha: podíl poloviny šířky okna (0 = střed, kladné = vpravo) |
| `y` | 0 | -1.2 – 1.2 | – | svislá poloha: podíl poloviny výšky okna (kladné = nahoru) |
| `s` | 1 | 0.1 – 3 | – | velikost (scale) |
| `o` | 1 | 0 – 1 | – | krytí (opacity) |
| `shape` | `sphere` | – | – | tvar z registru (registerShape): sphere \| superellipsoid \| superbox \| rounded-box \| vlastní; parametry tvaru jsou klíče kotvy (viz Tvary) |
| `material` | – | – | – | předvolba materiálu kotvy (glass \| chrome \| matte \| metal); prázdné = data-core-material stránky; mezi kotvami se čísla i barvy světel prolínají |
| `m` | [0.35, 0.65] | 0 – 1 | – | okno morphu tvaru na cestě K této kotvě [od, do] (podíl úseku); [0.75, 1] = tvar dojede, až je kotva doma |
| `mobile` | – | – | – | objekt {x, y, s, o} s absolutními hodnotami pro mobil; chybí = x 0, y + 0.25 (aspoň 0.55: objekt v horní části nad textem), s × 0.6, o × 0.6; překryv textu hlídá tools/probe-core.mjs |
| `at` | – | 0 – 1000 | vh | posun kotvy ve vh od začátku sekce (jen u pinnuté / sticky sekce s více kotvami) |
| `ease` | – | – | – | "linear" = úsek K této kotvě bez smoothstep (objekt jede přesně se scrollem) |
| `spin` | 1 | 0 – 1 | – | podíl otáčení se scrollem (1 = celé, 0 = objekt stojí v základním natočení −0.45 rad, jen myš); mezi kotvami se prolíná. Ploché tvary (rounded-box s malým d) dát 0, jinak se v domovské poloze mohou natočit hranou k divákovi (natočení = 0.6 rad na výšku okna od začátku stránky) |

**Předvolby materiálu** (barva = `--core-color` webu, `tint` = podíl barvy)

| Předvolba | roughness | metalness | transmission (desktop / mobil) | ior | clearcoat (desktop / mobil) | opacity (desktop / mobil) | tint | env | světla (klíč / doplněk) | barva světel (klíč / doplněk) | Popis |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `glass` | 0.06 | 0 | 1 / 0 | 1.45 | 1 / 1 | 1 / 0.82 | 0.12 | 1.1 | 40 / 25 | #ffffff / #ffffff | sklo: transmission 1 (jen desktop), ior 1.45, clearcoat; na mobilu bez transmission (clearcoat + opacity 0.82 + prostředí) |
| `chrome` | 0.12 | 1 | 0 / 0 | 1.5 | 0.6 / 0 | 1 / 1 | 0.25 | 1.25 | 60 / 40 | #ffffff / #ffffff | kov: metalness 1, roughness 0.12, silnější odrazy prostředí |
| `matte` | 0.78 | 0 | 0 / 0 | 1.5 | 0 / 0 | 1 / 1 | 0.85 | 0.55 | 70 / 30 | #ffffff / #ffffff | mat: roughness 0.78, barva webu (tint 0.85), slabé odrazy |
| `metal` | 0.14 | 0.9 | 0 / 0 | 1.5 | 0 / 0 | 1 / 1 | 1 | 1.3 | 110 / 95 | #6f8cff / #ff8fd0 | kov s barevnými světly (modré klíčové 0x6f8cff, růžové doplňkové 0xff8fd0, art direction CV apecka.com): metalness 0.9, roughness 0.2, plná barva webu (tint 1); bez transmission a clearcoatu → MeshStandardMaterial, když je na stránce jediný |

**Tvary** (registr `registerShape(name, fn)` v `src/scripts/core/shapes.ts`; všechny ze stejné mřížky vrcholů → morph mezi kotvami)

| Tvar | Parametry (klíče kotvy: výchozí, rozsah) | Popis |
|---|---|---|
| `sphere` | – | koule (výchozí) |
| `superellipsoid` | `e` 0.5 (0.1–3): exponent kolem osy y; `n` 0.5 (0.1–3): exponent od pólu k pólu | superkvadrika: e = exponent kolem osy y, n = exponent od pólu k pólu (1 = koule, < 1 hranatější, > 1 špičatější) |
| `superbox` | `w` 1.6 (0.2–2): šířka; `h` 1.6 (0.2–2): výška; `d` 1.6 (0.2–2): hloubka; `n` 8 (2–20): exponent (ostrost hran) | superelipsoid s poloosami (deska, telefon, monitor): w, h, d = rozměry (koule = 2), n = exponent (2 = elipsoid, 8–14 = kvádr s plynule zaoblenými hranami); hrany hladké i na řídké síti, pro ploché tvary lepší než rounded-box |
| `rounded-box` | `w` 1.6 (0.2–2): šířka; `h` 1.6 (0.2–2): výška; `d` 1.6 (0.2–2): hloubka; `r` 0.25 (0–1): poloměr zaoblení hran | zaoblený kvádr: w, h, d = rozměry (koule = 2), r = poloměr zaoblení (zakřivení jen v úzkém pásu hran: na řídké síti hranaté rohy, pro ploché tvary raději superbox) |

**Role v markupu**

- `[data-core-canvas]` (povinná): fixed canvas za obsahem (aria-hidden), opacity 0 do 1. snímku; data-core-material = výchozí materiál, data-core-page = název posteru
- `[data-core-poster]`: poster objektu v 1. kotvě (<picture>, desktop + mobil podle --bp-mobile, WebP ≤ 60 KB) v 1. obrazovce stránky, soubor s fetchpriority high; plochou menší než text hera (LCP = text)
- `[data-core-fallback]`: statická CSS koule na místě 1. kotvy, když poster chybí (nevyrenderoval se)
- `[data-core]` (povinná): kotva na sekci nebo markeru (JSON, pole kotev povoleno)

**Mobil (< 900 px):** každá kotva má mobilní polohu (mobile); objekt nesmí krýt čitelný text, nebo je za textem tlumený (o ≤ 0.3); bez transmission (sklo = clearcoat + opacity + prostředí)

**Fallback:** bez WebGL, softwarový render (zjistí worker před importem three.js), prohlížeč bez Worker / OffscreenCanvas, reduced motion, Save-Data, ?nogl, neplatný JSON kotev: jen poster (CSS koule [data-core-fallback], když poster chybí), chunk three se nestáhne; bez JS poster
