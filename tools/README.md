> Ve starteru: převzato z `D:/PROJECTS/scroll-research/tools` (analyze.mjs + tento návod). Sběrné nástroje rešerše (calibrate, collect-*, gallery, build-references) sem nepatří; zmínky o nich níže platí jen v rešerši. Výstup: `screens/<host>/`, `screens-raw/<host>/`.

# tools – ověřovací nástroje rešerše

Node 22+ (testováno 24.20), Playwright 1.65.1. Cesty pro Git Bash na Windows (`D:/PROJECTS/...`).

```bash
cd D:/PROJECTS/scroll-research/tools
npm install
npx playwright install chromium webkit
```

## analyze.mjs – analýza scroll webu

Náhrada ručních screenshotů přes Playwright MCP. Načte web, projede scroll po bodech, udělá snímky, změří heuristiky a složí kontaktní listy.

```bash
node analyze.mjs <url> [volby]
```

| Volba | Výchozí | Co dělá |
|---|---|---|
| `--modes a,b` | `desktop,mobile,reduced` | režimy: `desktop` (Chromium 1440×900), `mobile` (Chromium, emulace iPhone 13 390×844, DPR 2), `reduced`, `reduced-mobile` (prefers-reduced-motion), `webkit-mobile`, `webkit-desktop` |
| `--webkit` | ne | přidá `webkit-mobile` (WebKit (Playwright) s emulací iPhonu). Výsledek se značí „WebKit (Playwright)“, ne „Safari“ |
| `--points 0,10,…,100` | po 10 % | scroll body v % délky stránky |
| `--reduced-points` | `0,20,40,60,80,100` | body pro reduced režimy |
| `--pause ms` | 1500 (quick 1000) | čekání po každém scrollu (dojezd scrubu) |
| `--wait ms` | 3000 | čekání po načtení (preloadery) |
| `--desktop WxH` | `1440x900` | desktop viewport |
| `--device "název"` | `iPhone 13` | mobilní zařízení z `playwright.devices` (UA, touch, isMobile) |
| `--mobile WxH` | `390x844` | mobilní viewport. Pozor: profil iPhone 13 má sám 390×664 (bez lišty prohlížeče); do 26. 11. 2026 se měřilo na 390×664 |
| `--out dir` | `../screens` | kontaktní listy + `metrics.json` (do gitu) |
| `--raw dir` | `../screens-raw` | jednotlivé snímky (v `.gitignore`) |
| `--quick` | ne | rychlý sken: desktop + mobil, body 0/50/100, jeden list `quick-sheet.jpg`, `quick.json` |
| `--lighthouse` | ne | Lighthouse 13.6.0 mobil: brána = **s GPU** `--lh-runs` × (výchozí 3), medián; informativně **bez GPU** `--lh-nogpu-runs` × (výchozí 1) → body rizika `slabe_zarizeni`. Souhrn v `metrics.json` → `lighthouse`, plné reporty v `screens-raw/<domena>/lighthouse/`. U každého běhu `gpu: true/false` |
| `--load-timeout ms` | 45000 | limit na událost `load`; po vypršení se snímá dál, chyba se zapíše |
| `--no-dismiss` | ne | neklikat na cookie lištu ani vstupní bránu (jinak: nejdřív „odmítnout“, pak „přijmout“, pak „Enter / without sound“) |
| `--no-gpu` | ne | softwarový WebGL. Výchozí je GPU (na Windows ANGLE D3D11): na apecka.com 61 fps místo 14 fps |
| `--wheel-screens n` | 12 | weby bez nativního scrollu: celková dráha kolečka v obrazovkách (100 %) |
| `--mode-timeout ms` | 150000 | strop na jeden režim, zaseknutý web nezablokuje běh |
| `--fresh` | ne | přepsat `metrics.json` (jinak se nové režimy slučují s předchozími) |

**Co měří** (`metrics.json` → `runs.<režim>`): stav HTTP a blokace (Cloudflare výzva = přeskočit, nic se neobchází), délka v obrazovkách, GSAP piny (`.pin-spacer`) s pozicí v % a délkou, CSS sticky sekce, Lenis / Locomotive / ScrollSmoother, `window.gsap`, three.js (`__THREE__`), typy canvas kontextů (2d / webgl / webgl2, přes hook `getContext`), framework (Next, Nuxt, Webflow, Framer, Astro, WordPress…), písma, přenos (Chromium přes CDP, WebKit přes `request.sizes()`), LCP z PerformanceObserver (orientačně, ne Lighthouse), chyby konzole. U `desktop` navíc signatury knihoven v JS/CSS (ScrollTrigger, SplitText, three, OGL, R3F, Motion, Lottie, Rive, Spline, Unicorn Studio, CSS scroll-timeline, View Transitions) a odhad verze GSAP a three z bundlu.

**Limity heuristik:** knihovny v bundlu bez globálních proměnných poznám jen podle textu; minifikace může verzi skrýt. Vnitřní scroll kontejnery (Locomotive v4 apod.) se hledají automaticky (`innerScroller: true`). Weby s virtuálním scrollem (wheel → transform bez scrollbaru) se posouvají kolečkem (`scrollMode: wheel`); % pak znamená podíl dráhy `--wheel-screens`, ne délky stránky. `distinctShots` / `shotsExpected` říká, kolik snímků se opravdu liší (1 z N = web se nepohnul). **WebKit:** režim kolečka běží jen v Chromiu (`wheelMode` vyžaduje engine chromium), takže web s virtuálním scrollem se ve WebKitu (Playwright) nepohne a jeho snímky ukazují jen první stav (zjištěno na carterogunsola.com, 26. 11.); mobilní WebKit v Playwrightu kolečko podle všeho nepodporuje vůbec [Likely]. Mobil v Chromiu se u těchto webů ovládá kolečkem, ne dotykem. **Vnitřní kontejner nenalezen:** když web scrolluje v kontejneru, který `FIND_SCROLLER` nenajde, přepne se na kolečko a s výchozí dráhou 12 obrazovek projde jen část stránky (forgeautomotive.co.uk mobil: 41 %, s `--wheel-screens 18` 61 %); délku pak brát z WebKitu. **Video ve WebKitu:** `request.sizes()` nezapočítá stažená videa (white-desert.com: chybí 4,3 MB videa hera), váha WebKitu je u webů s videem podhodnocená [Likely]. **Požadavky mimo stránku** (worker, `blob:`) Chromium přes CDP nevidí (terminal-industries.com: 409 snímků sekvence) → v CSV je vedle Playwrightu i váha z Lighthouse. **Detektor zakrytí** hledá dialogové vrstvy; cookie box bez role dialogu nebo s nízkým z-indexem nepozná (sondaven.com) → ruční kontrola snímků zůstává povinná. **Web Audio ve WebKitu:** Playwright WebKit na Windows nemá `AudioContext`; weby, které ho bez pojistky vyžadují, spadnou (floema.com: stránka 404 na všech snímcích). **UA iPhonu:** mobilní emulace posílá UA iPhonu, takže weby můžou poslat jiné assety než Androidu i Lighthouse (era-residence.com: HEVC .mov 4 × 8–10 MB místo WebM). **Krátká dráha kolečka:** u virtuálního scrollu s mnoha sekcemi výchozích 12 obrazovek nestačí (likova.space desktop: ~15 % obsahu); zvýšit `--wheel-screens` a ověřit na posledním snímku.

## calc.mjs – NÁKLAD v Kč a POMĚR

Parametry v `../config.json` (sazba, hodiny CV, riziková přirážka, násobky efektů).

```bash
node calc.mjs                                         # přepočítá references.csv
node calc.mjs --one "B:2 C:1" --risk 3 --direct 4000 --dopad 4.2
node calc.mjs --pair "B:2" "B:2 D:1" --e-dopad 3.9 --p-dopad 4.4 --e-risk 1 --p-risk 4 --p-direct 6000
```

`NÁKLAD = hodiny × SAZBA × (1 + R) + přímé náklady`, `POMĚR = DOPAD / (NÁKLAD v tis. Kč)`, `hodiny = násobek × hodiny CV`.

## batch.mjs, mosaic.mjs, build-references.mjs, collect-*.mjs

```bash
node batch.mjs ../sources/candidates.txt --concurrency 3 -- --quick --fresh   # analyze.mjs pro seznam URL; víc než 3 souběžně zkresluje těžké WebGL weby
node mosaic.mjs ../screens-raw/_mosaics/m1.jpg host1 host2                     # rychlé listy pod sebe
node build-references.mjs                                                      # candidates + sources + quick.json + notes.mjs → references.csv
node collect-awwwards.mjs ../sources/x.json <url výpisu> --pages 2             # kandidáti z Awwwards
node collect-links.mjs ../sources/y.json <url> --detail "regex" --max 15       # kandidáti z ostatních galerií
```

## gallery.mjs – výběrová galerie

`node gallery.mjs` → `review/vyber.html` (statická; snímky odkazuje z `../screens-raw/`, ty jsou mimo git). Filtr ★ ○ – ✕, zaškrtávání s počítadlem / 40 a kopírování vybraných ID (výběr jen v `localStorage` prohlížeče).

## probe.mjs – dostupnost zdrojů

`node probe.mjs <url> …` vypíše HTTP stav, titulek a známky bot ochrany. Nic neobchází.
