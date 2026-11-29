# HANDOFF – apecka-cv

Web vznikl ze starteru (`.starter-version`). Přestavba osobního CV apecka.com (`Rountman_CV`) na starter.
Časy úkolů jsou z commitů a z běhů brány; **Tonyho čas doplňuje Tony.**

## Čas po úkolech
| Úkol | Commit | Začátek | Konec | Čas agenta | Tonyho čas |
|---|---|---|---|---|---|
| baseline (`npm run new -- apecka-cv --model 1 --pattern 1.3 --version efektivni`) | `b671946` | 19:20 | 19:26 | ~6 min (install 108 s, brána 4 min 25 s) | __ h |
| BRIEF, písma, tokeny, assety, plán ke schválení | – (v tomto commitu) | 19:26 | 19:35 | ~9 min | __ h |
| 1. web: obsah EN/CS, všechny sekce, 3D objekt, úpravy starteru F1–F3, brána | `31654a8` | 19:35 | 22:15 | ~2 h 40 min (z toho 3 × plná brána starteru à 32 min, 3 × brána webu à 10 min) | __ h |
| 2. hlavička podle romp bez „Bez animací“, ROMP Solutions (4. etapa Work, PDF), tvary superbox a materiál (starter F4 + F5) | (tento commit) | 22:25 | 00:45 | ~2 h 20 min (2 × plná brána starteru, check:new, 3 × brána webu, ladění tvarů a pokrytí) | __ h |

## Hotovo – úkol 2 (29.–30. 11. 2026)
- **Hlavička podle romp-solutions** (`SiteHeader.astro`, `site.css`): pás přes celou šířku, obsah na šířku stránky,
  nahoře průhledná, po 40 px scrollu (`html.is-scrolled`) tmavé rozmazané pozadí s linkou; navigace s cíli 44 px,
  jazyk bez rámečku, CTA Kontakt světlé zkosené tlačítko s posunutým obrysem (geometrie romp, barvy CV).
  **Bez přepínače „Bez animací“** (Tony): `<Base>` bez `calm`, uložený stav se nečte, animace vypne systémové
  omezení pohybu; probe calm (větev bez přepínače) OK.
- **ROMP Solutions s.r.o.** (Tony: v PekneWeby končí koncem listopadu, začíná zakládání firmy): role „Co-founder /
  Spoluzakladatel“, pro 2026 – dosud, popis = služby z webu romp-solutions; PekneWeby bře–lis 2026. Na webu jako
  **4. etapa Work** (koule = „jádro“; 3 role v jedné etapě se na mobilu 360×740 nevešly a objekt kryl text).
  Sekce Work 445vh, řízený scroll 4,7 obrazovky. Tony potvrdil 30. 11. 2026: Co-founder, od prosince 2026. V českém PDF
  role „Co-founder“ (ostatní pozice tam jsou anglicky), na české verzi webu „Spoluzakladatel“. Brána po změně PDF
  PROŠLA (TBT 68 / 92 ms).
- **PDF životopisů**: zdroje `cv/*.html` převzaté z `Rountman_CV`, doplněná role ROMP a konec PekneWeby, menší svislé
  mezery (EN se jinak nevešla na A4; původní EN už o 15 px přetékala a poslední položka byla uříznutá).
  `npm run cv:pdf` (`scripts/cv-pdf.mjs`, Chromium z Playwrightu): 1 strana, obsah celý, písmo Inter.
- **Tvary a materiál** (starter F5): síť koule s póly na ose z, slepeným švem a hustším obvodem; čip / telefon /
  prohlížeč = `superbox` (superelipsoid jako v CV, n 10 / 9 / 9) místo rounded-box → bez zubatých pruhů, zubu na
  hraně a hranatých rohů; `metal` lesklejší (roughness 0,14, env 1,3, světla 110 / 95).
- **Pokrytí okna po přidání etapy**: Projects nahoře 12vh (za poslední etapou s 1 rolí bylo prázdno), Tools
  `data-assemble` hloubka 1200 ± 500, blur 1, svislý rozptyl 55vh, group-gap 0.02, stagger 0.01 (na začátku sticky
  byl jen nadpis a popisky = 27 %).

## Hotovo – úkol 1
- **Obsah** `src/data/cv.ts` (`content.en`, `content.cs`): texty doslovně z `Rountman_CV/src/data/cv.ts` (commit
  `c176d9a`): hero, About, 6 rolí ve 3 etapách, 5 projektů, 7 skupin nástrojů, 3 studia, kontakt, UI.
  Nové texty jen tam, kde je vyžaduje starter: přepínač klidného režimu EN „Calm mode“ + vysvětlení (TODO Tony).
- **Stránky** `/` (EN) a `/cs/` (CS) z `src/components/CvPage.astro`, stejné adresy jako dosavadní web.
  Slot `head`: `hreflang` en / cs / x-default, `og:locale`, `og:image` (avatar 400×400) s rozměry a alt,
  `apple-touch-icon` (logo CV). Favicon = `RountmanLogo.jpg` vložené do `public/favicon.svg`.
- **Písma** Syne 600/800 + Geist 400/500 (Fontsource, latin + latin-ext), záložní metriky Capsize, preload Syne 800.
- **Tokeny** paleta CV (`#0B0D12`, `#E8EAF0`, `#A9B0BF`, linky, duhové barvy jen v objektu a progress baru),
  `--core-color: #DFE3FF`.
- **Hlavička** (`SiteHeader.astro`): pruh přes šířku jako CV, „AP“, Work · Projects (na mobilu skryté),
  CTA Kontakt, CZ/EN (`LangSwitch`), klidný režim (`CalmToggle`). Jazyk podle adresy (Base předává jen calmLabel).
- **Sekce a efekty** (plán BRIEF §7):
  - Hero: `data-intro` na jménu (v 1. snímku skryté, vyjede po znacích; CSS pojistka 2,5 s), intro `data-intro-rise`,
    3 kružnice, `data-scroll-hint`; objekt koule (kotva x 0, y 0,12, s 1,25; mobil s 0,5).
  - About: text bez efektu, objekt vpravo. Na mobilu bez 110vh (pokrytí okna).
  - Work: `data-stages` (330vh, markery 0 / 115 / 230vh), objekt `rounded-box` čip → telefon → prohlížeč se
    `spin: 0` (stojí čelem), mobil objekt nahoře a text dole.
  - Projects: seznam, podtržení odkazu při hoveru a fokusu.
  - Tools: `data-assemble` (length 120, hloubka 1500 ± 600, blur 3), desktop 4 sloupce, obsah sticky nahoře.
  - Studies, Contact (bez min. 100svh, na konci je vidět i spodek Studies).
  - `data-scroll-progress` (duhový gradient), `data-core` předvolba `metal` (MeshStandardMaterial).
- **Úpravy starteru vyvolané tímto webem** (starter, commity F1 `c773311`, F2 `250dd92`, F3 `befbd01`;
  plná brána starteru vždy PROŠLA; do webu přes `npm run starter:update --apply`):
  - F1: jádro má jen jeden typ materiálu (MeshStandard, když stránka nechce transmission / clearcoat), předvolba
    `metal` (barevná světla CV `#6f8cff` / `#ff8fd0`), `<slot name="head" />` v `Base.astro`.
  - F2: klíč kotvy `spin` (ploché tvary se jinak se scrollem natočily hranou: telefon ~86°).
  - F3: CSS pojistka nadpisu `data-intro` (brána 18e: se zdrženým skriptem bylo jméno po 3 s skryté).
- **Odchylky od vzhledu CV** (vyžaduje brána nebo starter): breakpoint 800 → 900 px; hlavička s klidným režimem;
  Tools sticky místo pinu, mřížka 4 sloupce na desktopu, menší odsazení Projects / Studies; kontakt bez celé
  obrazovky; About na mobilu bez 110vh; objekt bez iridescence (jen MeshStandard), otáčí se jen se scrollem;
  bez WebGL poster místo CSS koule; LCP = jméno po intru (~2,0 s místo ~0,75 s), protože jméno nemá být v 1. snímku.

## Měření
Výstup `npm run gate` (`screens/localhost/gate.md`): Lighthouse 13.6 mobil s GPU (medián 3), TBT vs. rozpočet,
LCP prvek, chyby konzole, CLS při scrollu, bez JS, váha po scrollu na mobilu, rozpočet scrollu, preloader. GPU: ano.

| Úkol | Perf · A11y · BP · SEO | TBT / rozpočet | LCP | Váha mobil | Rozpočet scrollu | Brána |
|---|---|---|---|---|---|---|
| 1. web `/` | 99 · 100 · 100 · 100 | 0 / 150 ms (běhy 0 / 0 / 68) | 1999 ms `div.hero-row > h1` | 285 KB / 2 MB | piny 0/2, řízený 3,5/10 obr., délka 9,56 obr. | PROŠLO |
| 1. web `/cs/` | 99 · 100 · 100 · 100 | 1 / 150 ms (běhy 1 / 0 / 91) | 2011 ms `div.hero-row > h1` | 306 KB / 2 MB | piny 0/2, řízený 3,5/10 obr., délka 9,56 obr. | PROŠLO |
| 2. `/` | 99 · 100 · 100 · 100 | 77 / 150 ms (běhy 71 / 77 / 78) | 2108 ms `div.hero-row > h1` | 286 KB / 2 MB | piny 0/2, řízený 4,7/10 obr., délka 10,61 obr. | PROŠLO |
| 2. `/cs/` | 98 · 100 · 100 · 100 | 84 / 150 ms (běhy 88 / 84 / 79) | 2134 ms `div.hero-row > h1` | 307 KB / 2 MB | piny 0/2, řízený 4,7/10 obr., délka 10,61 obr. | PROŠLO |

Úkol 2: bez GPU `/` 99 (TBT 67), `/cs/` 98 (TBT 84). CLS 0, 0 chyb, bez JS 0 skrytých, preloader OK, sitemap 2 URL.
Probe OK; invariants 37 varování, min. desktop 32,5 %, mobil 46,7 / 42,6 %. Doba brány 9 min 30 s.
Neprošlý běh před tím: pokrytí po konci Work 26,8 % a začátek Tools 17,2 % (opraveno výše); v tom běhu `/cs/` TBT
medián **133 ms** – rezerva pod 150 ms je u češtiny menší, než ukazují ostatní běhy (TBT kolísá 0–133 ms).

- Bez GPU: `/` Perf 99 (TBT 76 ms), `/cs/` Perf 99 (TBT 0 ms); práh `nogpuPerfMin` 80.
- CLS při scrollu 0 všude, 0 chyb konzole, bez JS 0 skrytých, preloader 18e OK, sitemap 2 URL, robots.txt OK.
- Probe: registry, cls, header, calm, fonts OK; invariants OK, 30 varování pokrytí (30–50 %), min. desktop 32,5 %,
  mobil 46,7 % (EN) / 40,5 % (CS). Snímky `screens/localhost/probe-invariants-*.jpg`.
- **TBT kolísá:** mediány tří plných bran webu 75 / 88, 95 / 89 a 0 / 1 ms; nejhorší jednotlivý běh 95 ms → rezerva
  ~55 ms pod 150. Rozpočet v `gate.config.json` nechán 150 ms (starter by pro 3D dovolil 200).
- Váha po scrollu 285–306 KB (dosavadní CV ~260 KB): three.js chunk po LCP, poster 12 / 7 KB, písma.
- **Neprošlé běhy po cestě** (opraveno, ne zamlčeno): 1. brána: preloader 18e (jméno skryté, skript zdržený) →
  F3; pokrytí okna u Tools 13–25 % → 4 sloupce, menší hloubka startu. 2. brána: pokrytí u Studies / kontaktu 17–25 %
  a CS mobil 26,7 % → padding Tools jen bez sticky, kontakt bez 100svh, About na mobilu bez 110vh.
- Doba `npm run gate` webu: 10 min 18 s (build 4 s, měření 5 min 3 s, probe 5 min 4 s).
- Build s `SITE_URL=https://apecka.com BASE_PATH=/` ověřit před pushem (viz Zbývá).

### Kandidáti do starteru
- **`data-assemble` počáteční krytí:** položky startují z opacity 0, takže na začátku sticky části je jen nadpis a
  popisky (pokrytí ~17–27 %, záleží, jestli na ten okamžik padne krok měření). Návrh: parametr počátečního krytí /
  start s posunem, nebo kontrola začátku sticky v probe-invariants.
- **Tvary s poloosami:** `superellipsoid` ve starteru nemá rozměry os; CV mělo superelipsoidy (0,95 × 0,95 × 0,14,
  n = 14) s ostrými hranami. `rounded-box` s malým `d` vypadá na mobilu „polštářovitě“. Návrh: `w/h/d` i pro
  superellipsoid. Nešlo složit z existujících tvarů.
- **SiteHeader dostane jazyk z Base:** Base předává jen `calmLabel`, takže web pozná jazyk z adresy a vysvětlení
  klidného režimu (`systemText`) nejde poslat přes Base. Návrh: Base předá `lang` / props hlavičce.
- **Kontrola 18e i pro fixtures s `data-intro`:** fixture tuhle kontrolu nemají, chybu odhalil až tento web.
- **`npm run starter:update` vrací do webu `@fontsource-variable/archivo`** (testovací písmo playgroundu), i když ho
  web odebral. Návrh: písmo playgroundu jako devDependency starteru, ne závislost webu.

## Zbývá
- **Nasazení** (každý krok jen po výslovném potvrzení Tonyho):
  1. ✓ 29. 11. 22:20: v `Rountman_CV` větev `starter-rebuild` (commit `4e4cf83` nad `c176d9a`), obsah = tento web
     (`31654a8`); `cv/` (zdroje PDF) ponecháno, `reference/`, `README.md`, `public/CNAME`, `robots.txt`, `sitemap.xml` pryč.
  2. ✓ V té větvi `npm ci`, `npm run check` (0 chyb), build s `SITE_URL=https://apecka.com BASE_PATH=/` (canonical,
     hreflang, sitemap, robots na apecka.com); build s `BASE_PATH=/repo/` bez odkazu mimo base.
  3. ✓ Push `starter-rebuild` (bez force; `main` beze změny na `c176d9a`). PR a merge do main dělá Tony.
  4. Tony **před merge**: proměnné `SITE_URL=https://apecka.com`, `BASE_PATH=/` (workflow bez nich sestaví canonical
     na localhost), Pages → Source: GitHub Actions, doména apecka.com zůstává. Pak merge a kontrola běhu v Actions.
  5. Po deployi: canonical, `/robots.txt`, `/sitemap-index.xml` a Lighthouse na https://apecka.com → sem.
- 3D na skutečném iPhonu neověřené (Playwright WebKit nemá OffscreenCanvas → poster).
- LCP ~2,0 s je cena za skryté jméno v 1. snímku; zkrácení intra (`data-intro-duration`) by ho snížilo.
