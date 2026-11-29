# Projekt: apecka-cv

Web vzniklý ze `scroll-starter` (`.starter-version`). **Nejdřív čti `BRIEF.md`**, stav práce je v `HANDOFF.md`.

## Web (patří webu, starter:update na to nesahá)
- Tokeny podle BRIEF: `src/styles/tokens.css`; písma: `src/config/fonts.ts`; styly webu: `src/styles/site.css`; obsah: `src/data/*.ts`
- Osobní CV apecka.com, přestavba `Rountman_CV` (repo `github.com/Rountman/Rountman_CV`, doména apecka.com).
  **Obsah jen z dosavadního CV, nic nevymýšlet** (`src/data/cv.ts`, texty doslovně); co chybí = `TODO`.
- Stránky: `/` (EN) a `/cs/` (CS), obě z `src/components/CvPage.astro`; obsah a kotvy 3D objektu `src/data/cv.ts`
  (`content.en` / `content.cs`, `core`). Hlavička `SiteHeader.astro` bere jazyk z adresy (Base předává jen calmLabel).
- Efekty: `data-intro` (jméno v heru, v 1. snímku skryté; LCP = intro `data-intro-rise`), `data-stages` (Work, sekce
  445vh, 4 markery 0 / 115 / 230 / 345vh nesou kotvy: čip, telefon, prohlížeč = `superbox`, ROMP = koule), `data-assemble` (Tools, length 120, parametry kvůli pokrytí okna v `CvPage.astro`), `data-core` (předvolba `metal` =
  MeshStandardMaterial s barevnými světly CV, tvary sphere + superbox), `data-scroll-progress`, `data-scroll-hint`,
  `LangSwitch`. Hlavička podle romp-solutions, **bez přepínače „Bez animací“** (`<Base>` bez `calm`). Slot `head` v Base: hreflang, og:locale, rozměry og:image, apple-touch-icon.
- 3D scéna: jeden typ materiálu (MeshStandard), žádné MeshPhysical, vlastní shadery ani ořezové roviny (romp-solutions:
  překlad shaderů blokoval TBT > 300 ms). Pod sekcí s `content-visibility` žádný ScrollTrigger.
- TBT na tomto stroji kolísá: měřit víc běhů, rozpočet v `gate.config.json` nechán 150 ms (ne 200 pro 3D).
- Brána: `npm run check` + `npm run gate` (stránky a verze v `gate.config.json`); commit až po PROŠLO
- Nasazení: větev `starter-rebuild` v `Rountman_CV`, push a každý krok jen po výslovném potvrzení Tonyho (HANDOFF → Zbývá).

## Aktualizace ze starteru
Spouští se ze starteru: `npm run starter:update -- <cesta k webu>` (výpis změn) → `--apply` → ve webu `npm install`
→ `npm run gate` → commit. Update přepisuje jen knihovnu a blok pravidel níže; `astro.config.mjs` a `tsconfig.json`
jen ukáže jako diff (sloučí agent webu).

<!-- starter:begin -->
## Pravidla knihovny (blok ze starteru)
> Blok spravuje starter: `npm run starter:update` ho ve webu přepíše, ve webu ho needituj (pravidla webu patří nad
> blok). Příkazy `check:*`, stránky `/playground*` a katalog `/` existují jen ve starteru; ve webu platí
> `npm run check`, `npm run gate:quick` (iterace) a `npm run gate` (brána před commitem).

## Začni tady
1. Přečti **`BRIEF.md`** (zadání webu: model, vzor, CTA, obsah, art direction, storyboard) a **`HANDOFF.md`** (stav, čísla z brány, „Zbývá“), pak tento blok a `EFFECTS.md`.
2. Efekty **jen z `EFFECTS.md` ve stavu „funkční“**. Parametry jen jako `data-<efekt>-<param>` s hodnotou v rozsahu ze schématu (EFFECTS.md uvádí výchozí hodnotu, rozsah a jednotku; mimo rozsah efekt ořízne a vypíše `console.warn`, to se nepoužívá). Role v markupu (`data-<efekt>-<role>`, povinné sticky obaly) podle EFFECTS.md.
3. Plán sekcí a efektů ve slovníku (trigger → rozsah → z → do → easing → mobil → fallback; u pinu důvod; součet pinů a řízeného scrollu) a **počkej na schválení**.

## Nový efekt vzniká ve starteru, ne ve webu
- **Ve webu se nový efekt smí jen prototypovat** v `src/site-effects/<název>.ts` (+ styly ve stránce nebo `site.css`): funkce s cleanupem, reduced motion i klidný režim (`MQ.reduce`, `isCalm()` z `src/scripts/calm.ts`) = žádný pohyb a obsah čitelný, mobil a bez JS čitelné, jen `transform` / `opacity` / `filter`. Importuje ho stránka, ne registr. **Nikdy do `src/scripts/`, `src/lib/` ani `library.css`** (`npm run starter:update` je přepíše); `src/site-effects/` update nechává.
- Do `HANDOFF.md` webu poznámka **„kandidát do starteru: <název>“** (co dělá ve slovníku, kde je, čísla z brány, proč nešel složit z existujících efektů).
- Do knihovny se dostane jen přes starter: funkce v `effects.ts` + schéma (`schema.ts`, `schema.docs.ts`) + registr + sekce na `/playground` nebo fixture + probe + plná brána starteru → `npm run starter:update` do webu → prototyp ve webu smazat a stránku přepnout na atribut.

## Stack
- Astro 7.4 (statický build → GitHub Pages), TypeScript, čisté CSS: tokeny `src/styles/tokens.css` (web), knihovna `src/styles/library.css` (**ve webu needitovat**), styly webu `src/styles/site.css` (hlavička, layout sekcí; stránky mohou mít vlastní `<style>`)
- GSAP 3.15 (ScrollTrigger, SplitText; od 3.13 zdarma i komerčně, omezení licence se týká jen no-code nástrojů konkurujících Webflow), Lenis 1.3, three 0.187 (jen `data-core`, vlastní lazy chunk)
- Obsah jen v `src/data/*.ts`, nikdy natvrdo v komponentách
- **Písmo není součást stacku: vybírá ho BRIEF každého webu.** Self-host (Fontsource, latin + latin-ext), písma webu v **`src/config/fonts.ts`** (`FONTS`, `PRELOAD`, `FALLBACKS`, import `?url`; patří webu), `@font-face` a preload z nich skládá `Base.astro` (generátor `src/lib/fonts.ts`). Žádné externí fonty.
  - **Postup pro písmo z briefu:** (1) Fontsource balíček + importy `?url`, pole `FONTS` a `PRELOAD` v `src/config/fonts.ts`; (2) `npm run fonts:metrics -- <balíček | soubor písma>` (Capsize: `@capsizecss/unpack` metriky ze souboru, `@capsizecss/metrics` Arial / Helvetica, `@capsizecss/core` → `size-adjust`, `ascent-override`, `descent-override`, `line-gap-override`) → objekt do `FALLBACKS` v `src/config/fonts.ts` (generátor vypíše záložní `@font-face` vždy, když jsou metriky zadané); (3) záložní rodinu dát v `tokens.css` hned za písmo z briefu; (4) probe `fonts` v bráně (ve starteru `npm run check:fonts`; písmo zdržené o 3 s): `clsLoad` ≤ 0,05 a začátky triggerů po `fonts.ready` + refresh = běh bez zdržení. Záložní písmo napodobí metriky, ne osu `wdth` (zúžený nadpis zůstane při výměně posun).
  - **Archivo Variable ve starteru je jen testovací písmo playgroundu** (osa `wdth` 62–125 kvůli testu `data-hero-zoom`). Na webu ho nahraď písmem z BRIEF.
  - `data-hero-zoom` s animací `wdth` jen když písmo z BRIEF má osu `wdth`: token `--font-wdth: <min> <max>` v `tokens.css` (playground `62 125`); prázdný nebo chybějící token = varianta jen se scale (žádný test přes `CSS.supports`, ten osu písma nepozná).
- **`Base.astro` slot `head`:** vlastní značky webu do `<head>` (hreflang alternativ jazyků, `og:locale`, rozměry `og:image`): `<link slot="head" rel="alternate" hreflang="en" href={…} />`. `rel="alternate"` mimo `<head>` vyhledávače ignorují.
- **Jeden 3D runtime** (three.js, lazy po LCP / idle). Rive / Lottie / R3F / Spline jen s důvodem v BRIEF.

## Mobilní hranice (jeden token)
- `--bp-mobile: 900px` v `src/styles/tokens.css` = `BP_MOBILE` v `src/scripts/bp.ts` (dotazy `MQ.desktop`, `MQ.mobile`, `MQ.coarse`, `MQ.motion`, `MQ.reduce`). Sdílí ho CSS, `gsap.matchMedia()` (`motion/index.ts`) i `core/index.ts`.
- V `@media` nejde `var()`: piš `(min-width: 900px)` / `(max-width: 899.98px)`. `npm run check:bp` (běží jako `prebuild`) hlídá shodu; záměrná jiná šířka jen s komentářem `bp-ok` a důvodem.
- **Hlavička webu** (`SiteHeader.astro` v `Base.astro`, šablona webu): fixed vpravo nahoře, bez vlivu na layout; sloty `logo`, `nav`, `cta` (jedno CTA webu, i `LangSwitch`) + volitelný přepínač „Bez animací“ = klidný režim (`CalmToggle.astro`, knihovna; jen s `<Base calm>`, výchozí bez něj: animace pak vypne jen systémové omezení pohybu a uložený stav se nečte). Token **`--header-h`** (výška hlavičky + 8 px, v px) = horní bezpečná zóna: sticky scény (hero-zoom, depth-scenes, tunnel, assemble, frames, horizontal, stages, stack) mají obsah pod ní (`padding-top`), `scroll-padding-top`, Lenis `anchorOffset = −headerH()` (`bp.ts`), `data-stack`: `--stack-top ≥ --header-h + 8 px`. Hlavička nesmí krýt stojící text (první obrazovka, sticky / pin) > 5 % jeho plochy: probe `header` v bráně (ve starteru `npm run check:header`)
- 900 px je jen pro layout. **Lenis běží jen při desktopové šířce a přesném ukazateli**; `(hover: none) and (pointer: coarse)` ho vypíná bez ohledu na šířku (iPad na šířku má nativní momentum scroll).

## Knihovna efektů (`src/scripts/motion/`)
Efekty se zapínají data-atributy. **Nové efekty nevymýšlej, dokud to jde složit z existujících.** Nový efekt (jen ve starteru, viz výše) = funkce `init(el, params, mm) → cleanup` v `effects.ts` (jeden prvek) + runtime schéma v `src/scripts/motion/schema.ts` (atribut, varianty, parametry s výchozí hodnotou, rozsahem, jednotkou a cssVar, kdy běží) + texty v `schema.docs.ts` (popisy parametrů a variant, role v markupu, mobil, fallback, stav; klient ho neimportuje, gen-effects-doc hlídá, že popis nechybí ani nepřebývá) + implementace v registru `registry.ts` (`init`, případně `related`, `check`) + sekce na `/playground` + řádek v tabulce níže. Konvence atributů: hlavní atribut = efekt, hodnota = varianta nebo prázdná (výjimka `data-speed="k"`); parametr = `data-<efekt>-<param>`, mimo rozsah ořez + `console.warn`; `cssVar` jen když je atribut vyplněný (tokeny webu mají přednost). `schema.ts` i `schema.docs.ts` jen s mazatelnými typy (Node je čte bez buildu). Ruční pořadí volání neexistuje: `index.ts` inicializuje prvky v pořadí DOM.
**Prompt / stránka smí použít jen efekt ve stavu „funkční“.** Ostatní až po opravě (roadmapa `scroll-research/08-dalsi-postup.md` §1).

Stavy: **funkční (playground)** = JS + CSS + sekce na `/playground`, změřeno · **funkční (fixture)** = JS + CSS + sekce na testovací stránce (`/playground-rest`, `/playground-pin`), změřeno · **funkční, bez playgroundu** = JS i CSS jsou, na playgroundu zatím není · **chybí CSS** = JS je, CSS / markup chybí · **nikdy nenasazeno** = žádná stránka efekt neměla · **neověřeno** = bez kódu.

**Popis, parametry (výchozí hodnoty, rozsahy, jednotky), varianty, role v markupu, mobil a fallback každého efektu: [EFFECTS.md](EFFECTS.md)** – generuje ho `tools/gen-effects-doc.mjs` ze `src/scripts/motion/schema.ts` + `schema.docs.ts` (prebuild, `npm run docs:effects`). Čísla efektů se uvádějí jen tam, ne v tomto souboru.

| Atribut | Stav | Dokumentace |
|---|---|---|
| `data-intro` (+ `data-intro-fade`, `data-intro-rise`) | funkční (fixture `/playground-rest`); nadpis skrytý do startu intra, CSS pojistka: po 2,5 s vidět i se zdrženým skriptem (18e) | [EFFECTS.md#intro](EFFECTS.md#intro) |
| `data-hero-zoom` | funkční (playground); vyžaduje token `--font-wdth` pro animaci šířky | [EFFECTS.md#hero-zoom](EFFECTS.md#hero-zoom) |
| `data-depth-scenes` | funkční (playground) | [EFFECTS.md#depth-scenes](EFFECTS.md#depth-scenes) |
| `data-tunnel` (+ povinný `data-tunnel-sticky`) | funkční (fixture `/playground-rest`); sticky s dojezdem | [EFFECTS.md#tunnel](EFFECTS.md#tunnel) |
| `data-assemble` (+ povinný `data-assemble-sticky`) | funkční (fixture `/playground-rest`); sticky bez dojezdu | [EFFECTS.md#assemble](EFFECTS.md#assemble) |
| `data-scrub-words` | funkční (fixture `/playground-rest`) | [EFFECTS.md#scrub-words](EFFECTS.md#scrub-words) |
| `data-horizontal`, `data-horizontal="pin"` | funkční (playground); pin varianta na fixture `/playground-pin` | [EFFECTS.md#horizontal](EFFECTS.md#horizontal) |
| `data-stages` | funkční (fixture `/playground-rest`) | [EFFECTS.md#stages](EFFECTS.md#stages) |
| `data-rule` | funkční (fixture `/playground-rest`) | [EFFECTS.md#rule](EFFECTS.md#rule) |
| `data-reveal` (`inset` výchozí, `circle`, `wipe`) | funkční (playground); čisté CSS scroll-driven (`animation-timeline: view()` v `@supports`), **nikdy na LCP obrázek v heru** | [EFFECTS.md#reveal](EFFECTS.md#reveal) |
| `data-blur-in` | funkční (playground); čisté CSS scroll-driven, celý prvek (bez SplitText), desktop blur + opacity + posun, mobil bez bluru, **nikdy na hero / LCP** | [EFFECTS.md#blur-in](EFFECTS.md#blur-in) |
| `data-marquee` (`left` výchozí, `right`; + povinný `data-marquee-track`) | funkční (playground); nekonečný pás (klony `aria-hidden` + `inert`, `gsap.ticker`, zrychlení scrollem), pauza mimo okno / skrytý tab / hover / fokus; WCAG 2.2.2: zastavení = přepínač „Bez animací“, web s marquee ho musí zapnout (`<Base calm>`) | [EFFECTS.md#marquee](EFFECTS.md#marquee) |
| `data-stack` (+ povinné `data-stack-card`) | funkční (playground); sticky stoh karet bez pinu, předchozí karta scale + černý překryv (bez filtru), text karty ≤ max. výška | [EFFECTS.md#stack](EFFECTS.md#stack) |
| `data-speed="k"` | funkční (playground) | [EFFECTS.md#speed](EFFECTS.md#speed) |
| `data-speed-inner` | funkční (playground) | [EFFECTS.md#speed-inner](EFFECTS.md#speed-inner) |
| `data-frames` | funkční (playground) | [EFFECTS.md#frames](EFFECTS.md#frames) |
| `data-core` (+ `-core-canvas`, `-core-material`, `-core-poster`, `-core-fallback`) | funkční (fixture `/playground-core`); mimo registr (`src/scripts/core/`): trvalý 3D objekt za obsahem řízený kotvami (JSON validovaný `CORE` v `schema.ts`), předvolby materiálu glass / chrome / matte / metal (barva `--core-color`, barvy světel, prolnutí mezi kotvami, na mobilu bez transmission; jeden materiál: `MeshPhysicalMaterial` jen když předvolba na stránce chce transmission / clearcoat, jinak `MeshStandardMaterial`), registr tvarů `registerShape()` (sphere, superellipsoid, superbox, rounded-box na stejné mřížce → morph; ploché tvary = superbox, síť s póly na ose z a slepeným švem), otáčení jen se scrollem (klíč kotvy `spin` 0–1, ploché tvary 0 = stojí čelem), kreslí jen při změně; markup `CoreStage.astro`; poster 1. kotvy (`render-core-poster.mjs` v postbuild, hash ze zdrojů, soubor s `fetchpriority` podle `lcp`, plochou menší než text hera); po LCP + idle worker s OffscreenCanvas (three.js mimo hlavní vlákno, TBT ~0); jen poster bez WebGL / softwarově / reduced motion / Save-Data | `core/index.ts`, `anchors.ts`, `shapes.ts`, `worker.ts`, `scene.ts` |
| Přepínač „Bez animací“ = klidný režim (volitelný: `<Base calm>`, `<html data-motion="calm">`) | funkční (stránky starteru ho mají zapnutý; web jen když ho potřebuje, povinně s `data-marquee`); mimo registr (`scripts/calm.ts`, `components/SiteHeader.astro`): stav v localStorage, calm = reduced motion (registr revertne a znovu inicializuje efekty, návrat na sekci u horní hrany okna, Lenis vypnutý, core jen poster); systémový reduce = tlačítko zapnuté a neaktivní s vysvětlením; bez JS skryté | `calm.ts` |
| `data-scroll-progress` | funkční (playground); mimo registr (`scripts/chrome.ts`) | `chrome.ts` |
| `data-scroll-hint` | funkční, bez playgroundu; mimo registr | `chrome.ts` |
| `data-lang-switch` | funkční (fixture `/playground-rest`, hlavička); mimo registr; komponenta `LangSwitch.astro`: `aria-label` = „<viditelný text> – <popis>“ (WCAG 2.5.3), cíl 44×44 px | `chrome.ts`, `LangSwitch.astro` |

**Neověřeno (bez kódu):** WebGL shader, sekvence snímků z AI videa. Prompt je smí použít jen s plným popisem ve slovníku (trigger → rozsah → z → do → easing → mobil → fallback), ne odkazem na atribut.
**Plánované atributy** (`08` §1 c): žádné (blok c hotový).

Pomocné: `seeded()` (mulberry32), motion tokeny `ease` / `dur` (`motion/core.ts`), `initLenis({ anchorOffset })`, `restoreHash()` (skok na kotvu až po sticky a pinech).

## Motion pravidla
- Easing: reveal `power4.out`, měkké `power2.out`, scrub `none`. Délky: micro 0.3 s, reveal 1.1 s, stagger 0.02–0.06
- **CSS scroll-driven animace:** jen longhandy (`animation-name`, `animation-duration: auto`, `animation-timeline: var(--x, view())`, `animation-range`). Minifikátor (Lightning CSS) jinak sloučí vše do zkratky `animation: … view()`, kterou prohlížeč zahodí (timeline ve zkratce nejde nastavit). Vždy v `@supports (animation-timeline: view())` a jen při `html.motion`; bez podpory, bez JS a v reduced motion je obsah rovnou celý vidět
- **`data-reveal` a `data-blur-in` nikdy na LCP / hero** (ořez, opacity 0 a blur na začátku rozsahu zdrží LCP); prvek v první obrazovce = `console.warn`
- Animuj jen `transform`, `opacity`, `filter`. Nikdy width/height/top/left. **Jediná výjimka: `font-variation-settings 'wdth'` u nadpisu v `data-hero-zoom`** – ne-kompozitní vlastnost (layout každý snímek), povolená jen tady. Daň: Chrome počítá posun viditelného obdélníku rostoucího textu jako layout shift (playground: CLS při průjezdu 0,02–0,06 podle kroku scrollu, práh 0,1); řádky proto vždy ukotvit `left: 50%; translate: -50% 0` (centrovaný text v širokém bloku dával víc)
- Jeden orchestrovaný moment při načtení. Žádné fade-up na každé sekci
- **Rozpočet CLS (≤ 0,1 při scrollu): `data-hero-zoom` sám spotřebuje ~0,06** (wdth mění layout, změřeno 0,007–0,063 podle kroku scrollu). Na stránce s hero-zoomem musí být všechny ostatní efekty bez posunů layoutu: jen `transform` / `opacity` / `filter`, výšky sticky scén nastavené dřív, než je uživatel uvidí (třída + výška při initu, v `refreshInit`), obrázky s pevným `width` / `height`
- **Výchozí LCP = text hera:** text v heru plošně větší než poster 3D objektu (`CoreStage`, kotva hera s menším `s`). Lighthouse (simulace pomalého 4G) počítá poster jako obrázek: LCP 2,2–2,4 s i jako data URI, text 0,76 s (HANDOFF C1 – 0). Objekt jako dominanta hera jen jako výslovná výjimka v `BRIEF.md` s podmínkou Lighthouse LCP ≤ 2,5 s. LCP prvek hlídá `npm run check:core`
- **Hero: LCP = text (nebo obrázek) hera, nikdy opacity 0**, žádný preloader bez důvodu (jen plná verze, pojistka 3 s, bez JS žádný)
- 3D / absolutní / sticky rozvržení efektu zapíná až JS třídou (`.depth-on`, `.tunnel-on`, `.stages-on`, …); bez JS zůstává normální tok
- UI navázané na scroll animaci (počítadla, aktivní stav, progress) aktualizuj v `onUpdate` timeline (`function () { this.progress() }`), ne v ScrollTriggeru
- **Registr efektů** (`motion/registry.ts` + `index.ts`): všechny prvky podle selektorů z registru se seřadí podle pozice v DOM (`compareDocumentPosition`) a inicializují v tomto pořadí; sticky výšky a piny se tak počítají shora dolů. `when.motion` / `when.desktop` určují, kdy efekt běží (jinak prvek zůstane ve stavu bez JS). Efekty s `needsFonts` (SplitText) až po `document.fonts.ready`; pak **jeden** `ScrollTrigger.refresh()` pro všechny. Přepnutí breakpointu: matchMedia revertne vše a projde znovu (`npm run check:registry` hlídá stejný počet triggerů a pin-spacerů na 1440 → 390 → 1440 px)
- **Izolace efektů:** každá inicializace (efekt × prvek) běží přes `runEffect()` (`motion/isolate.ts`): chyba jednoho efektu = `console.error` s názvem, jeho prvky se vrátí do statického čitelného stavu (revert tweenů a ScrollTriggerů, odebrané posluchače window / ScrollTrigger přidané při initu, třídy layoutu z `EFFECT_CLASSES`, inline výška, prvky s `data-motion-generated`, prvek dostane `data-motion-failed`), ostatní efekty běží. Nový efekt: třídu layoutu přidat do `EFFECT_CLASSES`, prvky vložené JS označit `data-motion-generated`. Vrstvy v `Base.astro` (chrome, motion, core…) mají každá vlastní try/catch. Ověřeno vloženou výjimkou v `horizontal()`: 1 chyba v konzoli, pás pod sebou, ostatní efekty a jejich probe OK
- Každý efekt vrací cleanup (revert) a registruje se v `initMotion()` → `gsap.matchMedia()`:
  - `prefers-reduced-motion: reduce` → žádné animace, obsah viditelný a čitelný (stav obsahu jako `data-stages` smí běžet)
  - mobil (< 900 px) → bez Lenisu, bez paralaxy, vodorovné pásy pod sebou, bez `filter: blur` (jen scale + opacity), scale max. 1.8
- Důležitý text (jména, ceny, CTA) je vždy HTML, nikdy zapečený v obrázku nebo canvasu
- **Kotvy 3D jádra (`data-core`) se definují v `src/data/*.ts`** (typovaně) a do markupu jdou jen přes `JSON.stringify` – ručně psaný JSON v atributu ne. Neplatný JSON = 1 `console.error` a jen poster.
- Video a 3D jen po LCP; video / sekvence snímků načítat až 1 obrazovku před sekcí (`IntersectionObserver`, `rootMargin: '100% 0px'`), mobil vlastní menší verze, poster. Sada snímků: mobil ≤ 4 MB, desktop ≤ 12 MB; brána 18b (≤ 6 MB po scrollu na mobilu, efektivní verze ≤ 2 MB) platí pro celý web, playbookových ~15 MB už ne
- Pozor na `onUpdate` s odkazem na vlastní tween (`const t = gsap.to(…, { onUpdate: () => t.progress() })`): GSAP volá `onUpdate` už při vytvoření → TDZ výjimka shodí celý `initMotion()`. Vždy `onUpdate(this: gsap.core.Tween) { this.progress() }`
- WebGL: `failIfMajorPerformanceCaveat: true` + odmítnutý softwarový renderer (SwiftShader, llvmpipe) → jen poster; jeden sdílený kontext. 3D scéna běží ve workeru na OffscreenCanvas (`core/worker.ts` zjistí WebGL dřív, než stáhne three.js): vytvoření prvního kontextu (start GPU procesu) blokovalo hlavní vlákno 450–780 ms v Lighthouse. Vlastní tvar (`registerShape`) patří do `core/shapes.ts`, protože se počítá ve workeru. **Ve 3D scéně jeden materiál jednoho typu, žádné vlastní shadery ani ořezové roviny:** každý další program = překlad shaderů v GPU procesu, který v Lighthouse blokuje i hlavní vlákno (romp-solutions: TBT až 390 ms). Jádro samo volí `MeshStandardMaterial`, když žádná předvolba na stránce nechce transmission ani clearcoat (`matte`, `metal`); `glass` / `chrome` = `MeshPhysicalMaterial`
- **Poster 3D jádra se commituje** (`public/core/`). `npm run build` ho v postbuild přerenderuje jen při změně hashe, který se počítá ze zdrojů: celé `core/scene.ts`, `core/shapes.ts`, `core/anchors.ts`, objekt `CORE` ze `schema.ts`, 1. kotva a materiál stránky, `--core-color` (ruční verze není; změna barvy v `tokens.css` = nový render sám). `CORE_POSTER=skip` přeskočí, `node tools/render-core-poster.mjs --force` vynutí. Poster v 1. obrazovce (`lcp`) jako soubor s `loading="eager"` a `fetchpriority="high"`

### Sticky vs. pin (`07` §3, bod 19)
- **Dvě sticky scény s obsahem uprostřed hned za sebou = v přechodu skoro prázdná obrazovka** (konec první je nahoře, začátek druhé dole). Mezi ně patří běžný obsah. Hlídá `npm run check:invariants` (`tools/probe-invariants.mjs`, v bráně webu i starteru).
- **Práh prázdné obrazovky (pokrytí okna obsahem):** v každém kroku ½ obrazovky od začátku do konce stránky (a na konci každé sticky sekce), desktop 1440×900 i mobil 390×844: snímek okna se skrytou hlavičkou, okno pod `--header-h` v pruzích po 16 px; pruh je obsah, když aspoň 0,5 % jeho pixelů má místní kontrast (rozdíl jasu se sousedním pixelem) > 16 z 255. **Jednolitá barva ani hladký přechod (barevná plocha, gradient, rozmazaný obrázek, karta s plným pozadím) se nepočítají.** Pokrytí = podíl výšky okna v pruzích s obsahem: **< 30 % chyba, 30–50 % varování se snímkem (`screens/localhost/probe-invariants-*.jpg`), ≥ 50 % OK.** Opravuje se obsahem (text, obrázky s detailem, víc položek), ne barevným pozadím ani změnou prahu. Typické chyby: krátký konec stránky, řídká scéna (pár slov v tunelu), hero se samotným nadpisem, sticky scéna s obsahem uprostřed při vjezdu, hladké zástupné obrázky.
- Dále: horizontal do fokusu, depth-scenes / assemble / stack celé v držení, frames 3 různé snímky, reduced = poster.
- **Výchozí je sticky scéna:** rodič s výškou = délka scény (`vh` / `svh`, případně dopočítaná JS v `ScrollTrigger.addEventListener('refreshInit', …)`), uvnitř `position: sticky; top: 0` (povinný obal, např. `[data-tunnel-sticky]`; když chybí, efekt vyhodí chybu a sekce zůstane statická), rodič bez svislého paddingu; animace přes ScrollTrigger **bez pinu** nebo CSS `animation-timeline: view()` v `@supports`. Dva pojmenované vzory:
  - **„sticky s dojezdem“** (atmosféra: `data-hero-zoom`, `data-tunnel`): rodič `(length + 100)svh`, ScrollTrigger `trigger: rodič, start: 'top top', end: 'bottom top'`; sticky drží `length`, posledních 100svh animace dojíždí, zatímco sekce odjíždí (obsah nemusí být na konci čitelný).
  - **„sticky bez dojezdu“** (končí čitelným stavem: `data-assemble`, `data-depth-scenes`, `data-frames`, `data-horizontal`; `data-stack` je sticky na kartách, poslední karta čitelná a sekce odjede): rodič `(length + 100)svh`, `end: 'bottom bottom'`; animace skončí, než sekce začne odjíždět, a sekce odjede s finálním statickým stavem.
- Předek sticky prvku nesmí mít `overflow: hidden` / `auto` (rozbije sticky); ořez jen `overflow: clip` nebo na vnitřním okně.
- **GSAP pin jen tam, kde sticky nestačí**, a s důvodem v komentáři u kódu i v promptu: (1) vodorovný pás s přesnou délkou z obsahu a držením, kde sticky nejde, (2) synchronizace UI s labely timeline (počítadla, aktivní karta, ukazatel kapitol), (3) vyskočení z rodiče s `overflow: hidden` nebo změna pořadí vrstev.
- Pin přepíná prvek na `position: fixed`: uvnitř rodiče s `transform` nefunguje bez `pinReparent`, změna obsahu nad pinem posune vše pod ním, po načtení písem a obrázků `ScrollTrigger.refresh()`.
- **Sekvence scén (`data-depth-scenes`, `data-frames`, `data-stages`) začíná i končí čitelným stavem:** první scéna bez příchodu (vidět už při vjezdu sekce), poslední bez odletu (čitelná, když sekce odjíždí); u `data-frames` poster / 1. snímek na začátku a poslední snímek zůstane, u `data-stages` aktivní první panel na začátku a poslední na konci. Prázdná sticky obrazovka na začátku nebo na konci = chyba.
- **Past (CV):** u pinu s dojezdem (`pinWithTail` v CV) se poslední scéna drží napůl mimo okno (dojezd 100 % připadne na její držení) → poslední scéna bez odletu, „sticky bez dojezdu“. Stejně tak první scéna s příchodem od `top top` nechá při vjezdu sekce prázdnou sticky obrazovku → první scéna vidět od začátku.
- **Past: pin s pinWithTail (tunnel, assemble v CV) = CLS ~1 na začátku i konci pinu při scrollu, Lighthouse to nezachytí. Pin pásu bez problému, příčina neověřena. Výchozí sticky.** (Ve starteru jsou tunnel i assemble od B2a sticky: CLS 0; `npm run check:cls` měří CLS po sekcích při plynulém scrollu.)
- Pin (jen `data-horizontal="pin"`) nesmí po odpinování nechat prázdnou obrazovku: délku dává jen end / pinSpacing.

### Rozpočet scrollu (`07` §4)
- **Max. 2 GSAP piny na stránku, součet ≤ 30 % délky stránky; řízený scroll celkem (piny + sticky scény) ≤ 10 obrazovek na desktopu.** Délka stránky podle modelu (lokální služba ~10–15 obrazovek) [hypotéza]. Oba limity měří `tools/analyze.mjs` (`afterScroll.pins`, `afterScroll.sticky`, `screens`).
- **Rozpočet scrollu neplatí pro `/playground` a testovací fixtures** (`/playground-*`): jsou to katalog efektů, ne web. **Brána 18a–f na ně platí.**

## Brána 18a–f (hotovo = čísla, ne „vypadá to dobře“)
| # | Kritérium | Práh | Jak ověřit |
|---|---|---|---|
| 18a | Lighthouse 13.6 mobil **s GPU** | Performance **≥ 90** (medián 3 běhů), A11y / BP / SEO **≥ 95**; běh bez GPU jen informativní (cíl ≥ 80; u 3D jádra `/playground-core` povinný ≥ 80), zapsat GPU ano / ne | `npm run check:motion` → `metrics.json` → `lighthouse` |
| TBT | **Rozpočet TBT** (Lighthouse mobil s GPU, medián) | stránky bez 3D **≤ 150 ms**, s 3D jádrem **≤ 200 ms** | `npm run check:gate` (`TBT_BUDGET` v `tools/gate-summary.mjs`) |
| 18b | **Váha po celém scrollu na mobilu** | efektivní verze **≤ 2 MB**, plná **≤ 6 MB** | `runs.mobile.transferKB.afterScroll` (skript scrolluje 0 → 100 %), **ne Lighthouse** |
| 18c | **Video a sekvence snímků** | až 1 obrazovku před sekcí, mobil vlastní menší verze | síťový záznam (`transferKB.requests`) |
| 18d | **LCP prvek** | obsah hera (text / obrázek), ne preloader ani skrytý prvek | report Lighthouse `largest-contentful-paint-element` + `runs.*.lcp.el` |
| 18e | **Preloader** | jen plná verze s canvasem / 3D, po 3 s obsah viditelný, bez JS žádný | test bez GPU, bez JS, se zpožděným assetem |
| 18f | **Konzole** | 0 chyb na desktopu i mobilu; assety z vlastní domény | `runs.desktop.errors`, `runs.mobile.errors` |
| CLS | **CLS při scrollu** 0 → 100 % (posuny s `hadRecentInput = false`) | součet **≤ 0,1** v každém režimu | `runs.*.cls.scroll` (`sum`, `maxWindow`, nejhorší zdroje); WebKit (bez Layout Instability API) a bez JS = neměřeno |
| pokrytí | **Pokrytí okna obsahem** (každý krok ½ obrazovky, desktop + mobil) | **< 30 % chyba**, 30–50 % varování se snímkem, ≥ 50 % OK | `probe-invariants` (viz Sticky vs. pin) |
| rozpočet | **Rozpočet scrollu** (jen typ web) | GSAP piny ≤ 2, piny + sticky ≤ 10 obrazovek na desktopu | `analyze.mjs` → `afterScroll` |
| sitemap | **Sitemap a robots.txt** | stránky s `noindex` mimo sitemap, ostatní v ní; `robots.txt` s řádkem `Sitemap` | `npm run gate` (po buildu) |
| bez JS | **Obsah bez JS** | veškerý text a obrázky v `<main>` vidět (opacity > 0, ne `visibility: hidden`, má box); vynechá `.visually-hidden`, `[aria-hidden="true"]`, `[hidden]`, `<dialog>` bez `open`, zavřené menu (`aria-controls` prvku s `aria-expanded="false"`) a vypíše je | režimy `nojs`, `nojs-mobile` → `runs.nojs*.visibility` |

Navíc: kontaktní listy (`screens/localhost/sheet-*.jpg`) bez prázdných obrazovek a překryvů; reduced motion čitelný.

## Postup práce
1. `BRIEF.md` + `HANDOFF.md` → plán ve slovníku → **schválení** (viz Začni tady)
2. Stav **jednu sekci / jeden úkol po druhém**
3. **Iterace: `npm run gate:quick`** (build + snímky + Lighthouse 1× jen na změněných stránkách, nebo `-- /cesta`). **Neplatí jako brána pro commit.**
4. **Před každým commitem úkolu: `npm run check` a `npm run gate` (musí projít)** = jedna brána: build → kontrola sitemap a `robots.txt` → vlastní statický server nad `dist/` (`tools/static-server.mjs`) → `analyze` na všech stránkách z **`gate.config.json`** (`type: web | fixture`, režimy, Lighthouse) → všechny probe z configu (web: `registry`, `cls`, `header`, `calm`, `fonts`, `invariants`) → tabulka po stránkách a kritériích + **PROŠLO / NEPROŠLO**, exit 0 / 1, `screens/localhost/gate.md`. Typ **web** má navíc rozpočet scrollu (GSAP piny ≤ 2, piny + sticky ≤ 10 obrazovek na desktopu, délka stránky), preloader 18e (`tools/probe-preloader.mjs`: assety zdržené o 5 s, po 3 s je vidět obsah hera; preloader = prvek `[data-preloader]`, bez JS žádný) a váhu po scrollu na mobilu podle `version` (efektivni ≤ 2 MB, plna ≤ 6 MB). **Nová stránka webu = nový řádek v `gate.config.json`** (`type: web`, `version` z BRIEF) a v `--pages` obecných probe.
5. **`HANDOFF.md` po každém úkolu:** co je hotovo (sekce, efekty, soubory), čísla z brány (Perf · A11y · BP · SEO, TBT / rozpočet, LCP prvek, CLS při scrollu, váha po scrollu, rozpočet scrollu, pokrytí okna min. a počet varování), doba běhu `npm run gate`, čas agenta (začátek – konec, minuty) a pole **„Tonyho čas: __ h“** (vyplní Tony). Kandidáti do starteru a „Zbývá“ tamtéž.
6. Commit po každém hotovém úkolu (jen když brána prošla).
7. **Nevratné kroky jen po výslovném potvrzení:** `git push` (i první), založení / přepnutí GitHub Pages a proměnných repozitáře, změna DNS a domény, mazání souborů mimo git (assety, jiné složky v `D:\PROJECTS\`), `--force`, přepis historie.
8. „Omezení nástroje“ (Playwright WebKit: Web Audio, kolečko, kodeky, OffscreenCanvas) odlišuj od chyby webu

## Design pravidla
- Tokeny (barvy, písma, škála) jen v `tokens.css`; hodnoty dává BRIEF
- Odvážnost na jednom místě, zbytek klidný
- Vyhni se generickým AI tellům: krémové pozadí + terakota, all-caps eyebrow labely, `→` za každým odkazem, stejné zakulacené karty se stínem, zástupné kontakty, šablonová řada čísel
- Jedno CTA trvale v mobilní hlavičce; cookie lišta s „Odmítnout“, ≤ ~15 % výšky mobilu

## Deploy (GitHub Pages)
- Workflow `.github/workflows/deploy.yml` (knihovna; checkout v7, setup-node v7 / Node 24, upload-pages-artifact v5, deploy-pages v5): push do `main` → `npm ci` → `npm run check` → `npm run build` s proměnnými repozitáře `SITE_URL` a `BASE_PATH` → deploy. Chyba typů nebo buildu deploy zastaví.
- **Postup** (ruční kroky dělá Tony, agent jen po potvrzení):
  1. Tony: prázdný repozitář na GitHubu (bez README a licence).
  2. Agent: `git remote add origin <adresa>`; **po potvrzení** `git push -u origin main`.
  3. Tony: *Settings → Pages → Build and deployment → Source: GitHub Actions*.
  4. Tony: *Settings → Secrets and variables → Actions → Variables*: `SITE_URL` (produkční adresa, `https://domena.cz` nebo `https://<user>.github.io/<repo>`), `BASE_PATH` (vlastní doména nebo `<user>.github.io` → `/`, projektová stránka → `/<repo>/`).
  5. Výsledek deploye v záložce *Actions*; po změně proměnných *Run workflow*.
  6. Doména (Tony): DNS `A` na `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153` (+ `AAAA` `2606:50c0:8000::153` … `8003::153`), `www` jako `CNAME` na `<user>.github.io`; *Pages → Custom domain*, po vydání certifikátu **Enforce HTTPS**; doménu ověřit v nastavení účtu (*Pages → Verified domains*). Pak `SITE_URL=https://domena.cz`, `BASE_PATH=/` a workflow znovu. Soubor `CNAME` netřeba (nasazuje Actions).
- **`BASE_PATH`:** odkazy a assety přes `withBase()` (`src/lib/url.ts`) nebo `import.meta.env.BASE_URL`, nikdy natvrdo `/…`. Ověřit buildem `SITE_URL=https://example.cz BASE_PATH=/repo/ npx astro build` (v Git Bash s `MSYS_NO_PATHCONV=1`, jinak z `/repo/` udělá cestu Windows).
- **Sitemap:** `@astrojs/sitemap` v `astro.config.mjs` → `sitemap-index.xml` + `sitemap-0.xml` s adresami ze `SITE_URL` + `BASE_PATH`. Stránky s `noindex` (prop `noindex` v `Base.astro` = meta robots) vynechá filtr `tools/sitemap-noindex.mjs` podle HTML v `dist/`, žádný ruční seznam. Soukromá akce = `noindex: true` v `src/data/site.ts`. Brána kontroluje: stránka s `noindex` v sitemap není, ostatní stránky z `gate.config.json` v ní jsou.
- **`robots.txt`:** generuje `src/pages/robots.txt.ts` (`User-agent: *`, `Allow: /`, `Sitemap: <SITE_URL><BASE_PATH>sitemap-index.xml`); `public/robots.txt` nevytvářet. Brána kontroluje řádek `Sitemap`.
- Po deployi: canonical a `og:url` na produkční doméně, `/robots.txt` a `/sitemap-index.xml` na doméně, Lighthouse na produkční adrese → `HANDOFF.md`.
<!-- starter:end -->
