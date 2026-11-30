# BRIEF – apecka-cv

> Přestavba osobního CV webu **apecka.com** (repo `github.com/Rountman/Rountman_CV`) na scroll-starter.
> Zdroj obsahu i vzhledu = dosavadní CV v `D:\PROJECTS\Dynamic_Webs\Rountman_CV` (jen ke čtení): `src/data/cv.ts`,
> `src/components/CvPage.astro`, `src/styles/global.css`, `BRIEF.md` (art direction D „Skleněné jádro“), `public/`.
> **Obsah jen z dosavadního CV, nic nevymýšlet;** co chybí, je označené `TODO`.

## 0. Zařazení
- **Byznys model:** 1 – CV / portfolio
- **Vzor:** 1.3 Jeden 3D objekt ve všech projektech (`scroll-research/02-patterny/1-cv-portfolio.md`)
- **Balíček / verze:** efektivni (váha po scrollu na mobilu ≤ 2 MB; dosavadní CV ~0,26 MB, cíl ≤ 1 MB)
- **Hlavní CTA a kam vede:** „Contact“ / „Kontakt“ → sekce Kontakt (velký e-mail `mailto:`); trvale v hlavičce i na mobilu

## 1. Cíl
- **Co je to za web:** osobní CV / portfolio, EN `/` + CS `/cs/` (stejné adresy jako dnes)
- **Pro koho:** tech recruiteři, klienti pro freelance zakázky
- **Hlavní akce (CTA):** napsat e-mail
- **Jak poznám úspěch:** návštěvník do 30 s ví, že jde o full-stack web developera, a najde kontakt
- **Proč přestavba:** web ze starteru = knihovna efektů, brána, budoucí `npm run starter:update`.
  Vzhled se zachovává; mění se jen to, co vyžaduje brána nebo pravidla starteru (viz §6 Odchylky).

## 2. Obsah
Texty doslovně z `Rountman_CV/src/data/cv.ts` (EN + CS), přenesené do `src/data/cv.ts`. Nepřepisovat.

| Blok | Obsah (zdroj `cv.ts`) |
|---|---|
| Osoba | Antonín Pecka · role „Full-stack web developer“ / „Full-stack webový vývojář“ · e-mail entonypecka@gmail.com · GitHub `github.com/Rountman` · LinkedIn `linkedin.com/in/antonin-pecka` |
| Hero | jméno (2 řádky) + intro: EN „Full-stack web developer. I build web applications in React and TypeScript and connect them to backends and external services.“ / CS „Full-stack webový vývojář. Stavím webové aplikace v Reactu a TypeScriptu a napojuji je na backendy a externí služby.“ |
| About | lead „Five years of hands-on development.“ / „Pět let praxe.“ (barva `--fg`) + zbytek (`--muted`) |
| Work | 7 rolí ve 4 etapách: 0 = AR aplikace (2020–2023), MIKROKLIMA (2021–2023); 1 = PMI stáž (úno–říj 2025), Blendlens (říj 2025–bře 2026); 2 = Freelance (2022–dosud), PekneWeby (bře–lis 2026); 3 = **ROMP Solutions s.r.o., spoluzakladatel (pro 2026–dosud)** – doplněno podle Tonyho 29. 11. 2026 (konec v PekneWeby koncem listopadu, zakládání firmy; popis = služby z webu romp-solutions). V etapě od nejnovější |
| Projects | Chalupuj (chalupuj.cz), MCDM (GitHub), Blendscan (bez odkazu), ARAdventure (GitHub), UHK HelicopterAR (GitHub); u každého popis a stack |
| Tools | 7 skupin dovedností (Languages, Web, Data, Mobile, Games & XR, Desktop & embedded, Workflow) + lead |
| Studies | FIM UHK magistr (2025–dosud), FIM UHK bakalář (2022–2025, práce v Unreal Engine), SPŠE a VOŠ Pardubice (2018–2022) + lead |
| Contact | lead „Open to collaborations. Write to me:“ / „Jsem otevřený spolupráci. Napište mi:“ + e-mail, GitHub, LinkedIn, CV PDF (EN `Antonin_Pecka_CV_EN.pdf`, CS `Antonin_Pecka_CV.pdf`) + patička © a „Zpět nahoru“ |
| UI | navigace Work / Projects / Contact, přepínač CZ / EN, „Scroll“ – vše z `cv.ts` `ui` |

**Nové texty, které vyžaduje starter (ne obsah CV):** jen popis přepínače jazyka pro `aria-label` (z CV: „Česká
verze“ / „English version“). Přepínač „Bez animací“ (klidný režim) web nemá (Tony, 29. 11.): animace vypne systémové
omezení pohybu.

## 3. Art direction: D „Skleněné jádro“ (beze změny z CV)
- **Koncept:** jeden 3D objekt provází celou stránku; v sekci Work se přetaví podle etapy kariéry:
  koule → čip → telefon → okno prohlížeče. Barvu na stránce nese jen objekt (a 2px progress bar).
- **Paleta** (`tokens.css`): pozadí `#0B0D12`, text `#E8EAF0` (16,2 : 1), ztlumený `#A9B0BF` (8,9 : 1),
  linky `rgba(232,234,240,.14)` / `.32`, kružnice `.08`. Duhové `#7FD6E8`, `#9C8CFF`, `#F2A7D8`, `#FFE3A3` jen
  v objektu a progress baru. Barva objektu `--core-color: #DFE3FF`.
- **Písma** (`src/config/fonts.ts`, Fontsource `@fontsource/syne`, `@fontsource/geist`, latin + latin-ext,
  záložní metriky Capsize): Syne 600/800 = jméno, nadpisy, role, projekty, e-mail; Geist 400/500 = text,
  navigace, metadata. Osa `wdth` žádná.
- **Rozvržení a typografie:** jako CV (`global.css` → `site.css`): jméno vlevo dole `clamp(64px, 11vw, 168px)`,
  3 soustředné kružnice, About 22ch Syne 600, Work dva sloupce (text vlevo, objekt vpravo), Projects nadpis vlevo +
  seznam vpravo, Tools mřížka skupin, Studies tabulka, Contact e-mail na 1 řádek přes celou šířku.
- **3D objekt:** efekt `data-core` ze starteru (ne kopie kódu z CV). Tvary z registru starteru: koule = `sphere`,
  čip / telefon / prohlížeč = `superbox` (superelipsoid s poloosami jako v CV: čip 0,95 × 0,95 × 0,14, telefon
  0,58 × 1,15 × 0,12, prohlížeč 1,45 × 0,92 × 0,1, n 10 / 9 / 9; přepočet do rozsahu `w/h/d ≤ 2` a dorovnání přes `s`);
  4. etapa (ROMP) = koule. Materiál: předvolba `metal` (MeshStandardMaterial, metalness 0,9, roughness 0,14, světla CV).
- **Nechci:** rýsovací mřížku, kobalt, Archivo, neonový akcent na textu, glassmorphism karty, all-caps labely,
  šipky za odkazy.

## 4. Storyboard
Kotvy objektu: x, y = podíl poloviny šířky / výšky okna (y + nahoru), s = scale, o = opacity; mezi kotvami
smoothstep (starter: 0,2–0,8). Detailní plán ve slovníku je v §7.

| Sekce | Co se děje | Rozsah scrollu | Objekt (desktop · mobil) |
|---|---|---|---|
| Hero | jméno vlevo dole, intro vpravo, 3 kružnice, nápověda „Scroll“ | 100svh, bez pinu | x 0, y 0,12, s 1,25, o 1, koule · menší, nahoře (poster plochou menší než text) |
| About | velký text vlevo (22ch) | ~110vh, bez pinu | x 0,55, y 0, s 0,75, o 0,9 · za textem tlumený |
| Work | **hlavní moment**, `data-stages`: sticky 100vh v sekci 445vh, 4 etapy po 115vh, panel s 1–2 rolemi, ukazatel kroků | sticky 3,45 obrazovky | x 0,5: čip → telefon → prohlížeč → koule · nahoře, text dole |
| Projects | nadpis vlevo, seznam vpravo | bez pinu | x −0,68, y −0,38, s 0,45, o 0,8 · tlumený |
| Tools | `data-assemble`: skupiny přiletí z hloubky a složí mřížku | sticky 120svh (sekce 220svh) | vpravo nahoře nad mřížkou, o 0,25, po sticky zmizí |
| Studies | klidný seznam | bez pinu | mimo obraz |
| Contact | e-mail přes celou šířku, odkazy, patička | min. 100svh | x 0, y 0,05, s 1,5, o 0,22 za textem |

Hlavní moment: Work (objekt se přetaví po etapách) · Součet pinů: 0 (max. 2) · Řízený scroll celkem: ~4,65 obrazovky
(max. 10) · Délka stránky ~11 obrazovek.

## 5. Assety
- `public/Antonin_Pecka_CV.pdf` (CS), `public/Antonin_Pecka_CV_EN.pdf` (EN) – generované z `cv/*.html` (`npm run cv:pdf`);
  29. 11. 2026 doplněna role ROMP Solutions, PekneWeby do 11/2026, menší svislé mezery (EN se jinak nevešla na A4).
- `public/RountmanAvatar.jpg` (400×400) – jako v CV jen `og:image`.
- `public/RountmanLogo.jpg` (300×300) – favicon CV; `public/favicon.svg` = toto logo vložené do SVG (Base.astro
  ze starteru odkazuje na `favicon.svg`).
- 3D objekt generovaný (three.js), poster 1. kotvy renderuje starter (`public/core/`). Žádné další obrázky.
- `public/CNAME`, `robots.txt`, `sitemap.xml` z CV se nepřenáší: robots a sitemap generuje starter, doménu nastavuje
  GitHub Pages (deploy přes Actions).

## 6. Technické
- **Hosting:** GitHub Pages přes Actions (workflow starteru), `SITE_URL=https://apecka.com`, `BASE_PATH=/`,
  vlastní doména apecka.com v *Settings → Pages*. EN `/`, CS `/cs/`.
- **Cíle:** Lighthouse mobil s GPU Perf ≥ 90, A11y / BP / SEO ≥ 95; TBT rozpočet s 3D 200 ms, **cíl ≤ 150 ms
  s rezervou** (TBT na tomto stroji kolísá, měřit víc běhů); váha po scrollu na mobilu ≤ 1 MB.
- **3D scéna (poučení z romp-solutions):** jeden typ materiálu, žádné vlastní shadery ani ořezové roviny.
- **Pod sekcí s `content-visibility` žádný ScrollTrigger** (jinak probe calm / header hlásí změnu délky stránky).
- **Mobil (< 900 px, token starteru):** objekt nahoře nebo tlumený za textem, Work text dole, Tools bez sticky.
- **Reduced motion / klidný režim:** objekt jen poster, Work etapy fungují (stav obsahu) bez přechodů, Tools
  statická mřížka, nápověda bez animace.
- **Bez JS:** všechen obsah pod sebou, objekt = poster.
- **Odchylky od CV, které vyžaduje starter nebo brána:** breakpoint 800 → 900 px; hlavička ze starteru (+ přepínač
  romp-solutions, CTA Kontakt trvale na mobilu, cíle 44×44 px, bez přepínače „Bez animací“); Tools sticky místo pinu (pin s dojezdem dával CLS ~1);
  objekt se otáčí jen se scrollem (CV: samovolná rotace 0,15 rad/s); bez WebGL = poster místo CSS koule;
  kotva Tools končí v rozsahu `y ≤ 1,2` (CV y 2,5) a zmizí přes opacity.

## 7. Plán sekcí a efektů (ke schválení, 2026-11-29)
Slovník: trigger → rozsah → z → do → easing → mobil (< 900 px) → fallback (reduced / klidný režim / bez JS).
Efekty jen ze stavu „funkční“ v EFFECTS.md. Žádný GSAP pin. Jediný moment při načtení = objekt (poster → 3D prolnutí 400 ms).

| # | Sekce | Efekt ve slovníku |
|---|---|---|
| – | Hlavička | `SiteHeader` (šablona) **podle romp-solutions** (Tony, 29. 11.): pás přes celou šířku, obsah na šířku stránky, „AP“ vlevo, vpravo Work · Projects · CZ/EN (`LangSwitch` bez rámečku) · **Contact (CTA, světlé zkosené tlačítko)**; nahoře průhledná, po 40 px scrollu (`html.is-scrolled`) tmavé rozmazané pozadí s linkou (CSS přechod 0,3 s). Bez přepínače „Bez animací“. Mobil: AP + CZ + Contact (Work/Projects skryté, cíle 44×44). `data-scroll-progress` 2px duhová lišta: scroll stránky → 0–100 % → scaleX 0 → 1 → bez easingu → stejné → bez JS skrytá. |
| 1 | Hero | Bez scroll efektu. LCP = `h1` jméno (preload Syne 800). Objekt: `data-core` kotva {x 0, y 0,12, s 1,25, o 1, sphere}, poster s `lcp`. Mobil {x 0, y 0,55, s ≤ 0,55, o 0,6} – poster plochou menší než text (ověří LCP prvek v bráně, případně zmenším). `data-scroll-hint`: scroll > 40 px → opacity 1 → 0 (CSS 0,5 s) → stejné → reduced bez animace kapky. Kružnice statické CSS. |
| 2 | About | Bez efektu na textu (žádný fade-up). Objekt: přechod hero → about = scroll mezi domovy kotev → smoothstep 0,2–0,8 → {x 0,55, y 0, s 0,75, o 0,9} → mobil {x 0, y 0,55, s 0,45, o 0,25} za textem → fallback poster hera. |
| 3 | **Work** (hlavní moment) | `data-stages`: sekce 445vh, `.work-sticky` sticky 100vh, 4 markery (`data-stages-mark`) na 0 / 115 / 230 / 345vh → aktivní panel = marker nejblíž horní hraně okna → panel opacity 0 / y 16 px → 1 / 0 (CSS: odchod 0,2 s, příchod 0,45 s se zpožděním 0,2 s) + krok `data-stages-step` → mobil stejné, text dole → reduced: přepíná se bez přechodu; bez JS všechny role pod sebou. Objekt: kotvy na markerech: čip `superbox` {w 1,9, h 1,9, d 0,28, n 10} s 0,95 (m [0,75, 1] = čip dojede se sticky) → telefon {w 1,01, h 2, d 0,21, n 9} s 1,15 → prohlížeč {w 2, h 1,27, d 0,14, n 9} s 1,38 → koule s 0,95 (ROMP); ploché tvary `spin: 0` (stojí čelem); x 0,5, o 1; tvar morphuje přímo se scrollem → mobil {x 0, y 0,62, s 0,45–0,65, o 0,8} nad textem → fallback poster. |
| 4 | Projects | Bez scroll efektu; hover / fokus odkazu podtržení 0 → 100 % (CSS 0,35 s, jen `background-size`). Objekt {x −0,68, y −0,38, s 0,45, o 0,8} → mobil {o 0,2} tlumený za seznamem. |
| 5 | Tools | `data-assemble` (sticky bez dojezdu): sekce 220svh (`length` 120), `data-assemble-sticky` 100svh → položky z deterministického startu (±40vw, ±30vh, z −1500 ± 600 px, blur 3 px; upraveno po bráně kvůli pokrytí okna) → do mřížky (desktop 4 sloupce = 2 řady, CV 1 řada), skupiny po 0,08, stagger 0,02, linky skupin `data-assemble-rule` → scrub 0,6 s, posledních 25 % držení → mobil bez sticky: skupina vyjede y 24 px při vjezdu → reduced / bez JS statická mřížka. Objekt: kotvy `at` 0 / 120 {x 0,7, y 0,5, s 0,3, o 0,25} → `at` 220 {y 1,2, o 0, ease linear} (CV y 2,5 je mimo rozsah starteru) → mobil {x 0, y 0,55, s 0,25, o 0,15}. |
| 6 | Studies | Bez efektu (klidný seznam). Objekt není vidět (o 0 z Tools). |
| 7 | Contact | Bez efektu. Objekt {x 0, y 0,05, s 1,5, o 0,22} za textem (mobil stejné krytí ≤ 0,3). E-mail Syne 800 `min(4,5vw, 70px)` na 1 řádek, mobil zalomení jen před „@“. |

**Rozpočet scrollu:** piny 0 / 2 · řízený scroll Work 3,45 + Tools 1,2 = **~4,65 / 10 obrazovek** · délka ~11 obrazovek.
Mezi dvěma sticky scénami (Work, Tools) je běžný obsah (Projects). `content-visibility` jen na Studies a Contact
(pod nimi žádný ScrollTrigger), a jen když to bude potřeba kvůli TBT.

**Otevřené otázky (rozhoduje Tony):**
1. **Materiál objektu.** `data-core` ve starteru kreslí vždy `MeshPhysicalMaterial` (jeden materiál, jeden program),
   světla bílá, bez iridescence. Tvoje pravidlo z romp-solutions říká jen MeshStandard.
   - A) beze změny starteru: předvolba `chrome` (kov, barva `#DFE3FF`), na desktopu clearcoat 0,6. Objekt bude
     stříbrný bez duhových / modro-růžových odlesků. Rychlé, starter se nemění.
   - **B) (doporučuji)** nejdřív úkol ve starteru: scéna použije `MeshStandardMaterial`, když žádná předvolba na
     stránce nechce transmission / clearcoat; nová předvolba (kov podle CV: metalness 0,9, roughness 0,2,
     env 1,1) s barevnými světly z CV `#6F8CFF` / `#FF8FD0` → modro-růžové odlesky jako dnes, bez iridescence
     (ta MeshPhysical vyžaduje). Plná brána starteru (~32 min), pak `starter:update` do webu.
2. **hreflang / og:image / og:locale.** `Base.astro` (knihovna) nemá slot do `<head>`; dnešní CV má
   `rel="alternate" hreflang` pro EN/CS, `og:locale` a rozměry `og:image`. Návrh: ve stejném úkolu ve starteru přidat
   `<slot name="head" />` do `Base.astro`. Jinak web tyto značky ztratí.
