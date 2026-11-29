import { gsap, SplitText, ScrollTrigger, ease, dur } from './core';
import type { Conditions } from './registry';

/**
 * Knihovna efektů. Každý efekt inicializuje JEDEN prvek: init(el, p, mm) → cleanup.
 * Kdy a v jakém pořadí se volá, řeší registr (registry.ts + index.ts: pořadí podle pozice v DOM, izolace chyb).
 * Parametry p = výchozí hodnoty z registru (b2: data-<efekt>-<param> podle schématu). Popis efektů: EFFECTS.md.
 *
 *  (data-core = 3D jádro je samostatný modul src/scripts/core/, viz jeho index.ts)
 */

type Cleanup = () => void;

/* ───── intro ───── */
export type IntroP = { duration: number; stagger: number; yPercent: number; riseStagger: number; fadeDuration: number; fadeStagger: number; fadeOverlap: number };
/** Nadpis [data-intro] vyjede po znacích (max. 1 na stránku); [data-intro-rise] vidět od začátku (LCP), jen posun;
 *  [data-intro-fade] se objeví po intru. Po intru split.revert() (čistý text). */
export function intro(title: HTMLElement, p: IntroP): Cleanup {
  const fades = gsap.utils.toArray<HTMLElement>('[data-intro-fade]');
  const rises = gsap.utils.toArray<HTMLElement>('[data-intro-rise]');
  // aria 'auto': nadpis dostane aria-label s celým textem a znaky aria-hidden → čtečka čte jméno jednou a celé
  // (aria-label je na nadpisu povolený; po intru split.revert() vrátí čistý text bez atributů)
  const split = SplitText.create(title, { type: 'lines,chars', mask: 'lines', aria: 'auto' });
  const tl = gsap.timeline({ defaults: { ease: ease.reveal } });
  tl.set(title, { autoAlpha: 1 })
    .from(split.chars, { yPercent: p.yPercent, duration: p.duration, stagger: p.stagger }, 0)
    .addLabel('chars')
    // rise: žádná opacity, jen posun; startuje spolu se jménem (text je vidět od prvního vykreslení)
    .to(rises, { y: 0, duration: p.duration, stagger: p.riseStagger, ease: ease.soft }, 0);
  if (fades.length) tl.to(fades, { autoAlpha: 1, y: 0, duration: p.fadeDuration, stagger: p.fadeStagger, ease: ease.soft }, `chars-=${p.fadeOverlap}`);
  // po intru zpět na čistý text: maska řádků (overflow: clip) by ořízla jméno při hero zoomu
  tl.add(() => split.revert());
  return () => split.revert();
}

/* ───── hero-zoom ───── */
export type HeroZoomP = { length: number; scale: number; scaleMobile: number; scaleEnd: number; wdthEnd: number; blur: number; fadeEnd: number; scrub: number };
/**
 * Průlet skrz nadpis. STICKY (ne pin): .zoom-on + výška rodiče p.length svh, uvnitř .zoom-sticky 100svh.
 * ScrollTrigger: rodič, 'top top' → 'bottom top' (přesně výška rodiče i na iOS), scrub. Sticky drží
 * (length − 100) svh, posledních 100svh animace dojíždí, zatímco sekce odjíždí.
 * Timeline 0–1: 0–scaleEnd scale 1 → scale (power2.in; mobil scaleMobile); 0–wdthEnd wdth min → max (jen desktop
 * a s tokenem --font-wdth); scaleEnd–1 opacity 1 → 0 a blur 0 → blur (blur jen desktop); [data-hero-zoom-fade] 0–fadeEnd.
 * font-variation-settings (wdth) je ne-kompozitní vlastnost (layout každý snímek): povolená jen tady.
 */
export function heroZoom(section: HTMLElement, p: HeroZoomP, mm: Conditions): Cleanup | void {
  const name = section.querySelector<HTMLElement>('[data-hero-zoom-name]');
  const fades = section.querySelectorAll<HTMLElement>('[data-hero-zoom-fade]');
  if (!name) return;
  const wdth = fontWdth();
  const desktop = mm.desktop;
  section.classList.add('zoom-on');
  section.style.height = `${p.length}svh`;
  const tl = gsap.timeline({
    defaults: { ease: ease.scrub },
    scrollTrigger: { trigger: section, start: 'top top', end: 'bottom top', scrub: p.scrub, invalidateOnRefresh: true },
  });
  tl.fromTo(name, { scale: 1 }, { scale: desktop ? p.scale : p.scaleMobile, ease: 'power2.in', duration: p.scaleEnd }, 0);
  if (desktop && wdth) {
    tl.fromTo(name, { fontVariationSettings: `'wdth' ${wdth[0]}` }, { fontVariationSettings: `'wdth' ${wdth[1]}`, duration: p.wdthEnd }, 0);
  }
  tl.fromTo(
    name,
    { opacity: 1, ...(desktop ? { filter: 'blur(0px)' } : {}) },
    { opacity: 0, ...(desktop ? { filter: `blur(${p.blur}px)` } : {}), duration: 1 - p.scaleEnd },
    p.scaleEnd,
  );
  if (fades.length) tl.fromTo(fades, { opacity: 1 }, { opacity: 0, duration: p.fadeEnd }, 0);
  return () => {
    tl.scrollTrigger?.kill();
    tl.revert();
    section.classList.remove('zoom-on');
    section.style.removeProperty('height');
  };
}

/** Osa wdth písma z tokenu --font-wdth („62 125“, i s uvozovkami); chybí / prázdný / neplatný → null (jen scale). */
function fontWdth(): [number, number] | null {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--font-wdth').replace(/["']/g, '').trim();
  const [a, b] = raw.split(/[\s,]+/).map(Number);
  return raw && Number.isFinite(a) && Number.isFinite(b) && b > a ? [a, b] : null;
}

/* ───── depth-scenes ───── */
export type DepthScenesP = { step: number; overlap: number; scaleFrom: number; scaleOut: number; blurIn: number; blurOut: number; scrub: number; mobileY: number; mobileDuration: number };
/**
 * Scény z hloubky jako STICKY scéna (bez pinu). Dráha scény L = p.step svh, scéna i začíná v (1 − overlap) × L × i:
 *   příchod 0–overlap L: scale scaleFrom → 1, opacity 0 → 1, blur blurIn → 0; držení overlap–(1 − overlap) L;
 *   odlet (1 − overlap)–1 L: scale 1 → scaleOut, opacity 1 → 0, blur 0 → blurOut.
 *   První scéna NEPŘILÉTÁ (vidět při vjezdu sekce), poslední NEODLÉTÁ (čitelná, když sekce odjíždí).
 * Timeline = (1 − overlap) × L × n svh; výška rodiče = timeline + 100svh (n = 3, výchozí → 268svh);
 * ScrollTrigger: rodič, 'top top' → 'bottom bottom', scrub, bez dojezdu. [data-depth-scenes-counter] v onUpdate timeline.
 * Mobil: bez sticky, scény pod sebou, reveal opacity 0 → 1 a y mobileY → 0 (power2.out, 'top 85%'), bez bluru.
 */
export function depthScenes(section: HTMLElement, p: DepthScenesP, mm: Conditions): Cleanup | void {
  const scenes = gsap.utils.toArray<HTMLElement>('[data-depth-scenes-item]', section);
  if (!scenes.length) return;

  if (!mm.desktop) {
    // posun y jen na dětech scény, trigger (scéna) zůstane bez transformu: refresh() uprostřed tweenu by jinak
    // změřil start posunutý o rozehraný y (probe-calm: začátky triggerů ±3 px podle okamžiku refreshe)
    const tweens = scenes.flatMap((s) => {
      const fade = gsap.fromTo(s, { opacity: 0 }, {
        opacity: 1, duration: p.mobileDuration, ease: ease.soft,
        // toggleActions místo once: trigger zůstane (once ho po spuštění zabije → počet triggerů závisí na okamžiku měření)
        scrollTrigger: { trigger: s, start: 'top 85%', toggleActions: 'play none none none' },
      });
      const rise = gsap.fromTo(s.children, { y: p.mobileY }, { y: 0, duration: p.mobileDuration, ease: ease.soft, paused: true });
      fade.eventCallback('onStart', () => { rise.play(); });
      return [fade, rise];
    });
    return () => tweens.forEach((t) => { t.scrollTrigger?.kill(); t.revert(); });
  }

  const n = scenes.length;
  const L = p.step;
  const inOut = p.overlap * L; // délka příchodu i odletu
  const step = L - inOut; // začátek další scény
  const total = step * n; // svh scrollu = délka timeline
  const counter = section.querySelector<HTMLElement>('[data-depth-scenes-counter]');
  const pad = (x: number) => String(x).padStart(2, '0');
  section.classList.add('depth-on');
  section.style.height = `${total + 100}svh`;

  let current = -1;
  const tl = gsap.timeline({
    defaults: { ease: ease.scrub },
    // počítadlo podle času timeline: scéna i „vládne“ od půlky svého příchodu do půlky příchodu další
    onUpdate(this: gsap.core.Timeline) {
      const t = this.progress() * total;
      const i = gsap.utils.clamp(0, n - 1, Math.floor((t - inOut / 2) / step));
      if (i !== current && counter) {
        current = i;
        counter.textContent = `${pad(i + 1)} / ${pad(n)}`;
      }
    },
    scrollTrigger: { trigger: section, start: 'top top', end: 'bottom bottom', scrub: p.scrub, invalidateOnRefresh: true },
  });
  scenes.forEach((s, i) => {
    const t0 = i * step;
    if (i > 0) tl.fromTo(s, { autoAlpha: 0, scale: p.scaleFrom, filter: `blur(${p.blurIn}px)` }, { autoAlpha: 1, scale: 1, filter: 'blur(0px)', duration: inOut }, t0);
    if (i < n - 1) tl.to(s, { autoAlpha: 0, scale: p.scaleOut, filter: `blur(${p.blurOut}px)`, duration: inOut }, t0 + step);
  });
  tl.to({}, { duration: step - inOut }, (n - 1) * step + inOut); // držení poslední scény do konce timeline
  if (counter) counter.textContent = `${pad(1)} / ${pad(n)}`;

  return () => {
    tl.scrollTrigger?.kill();
    tl.revert();
    section.classList.remove('depth-on');
    section.style.removeProperty('height');
    if (counter) counter.textContent = `${pad(1)} / ${pad(n)}`;
  };
}

/* ───── tunnel ───── */
export type TunnelP = { length: number; step: number; stepMobile: number; scrub: number; radiusMin: number; radiusMax: number; radiusYMobileMin: number; radiusYMobileMax: number; far: number; fadeIn: number; near: number; gone: number; nearMobile: number; goneMobile: number };
/** popis prvku do chybových hlášek (#id, jinak tag.třída) */
const describe = (el: HTMLElement) => (el.id ? `#${el.id}` : `${el.tagName.toLowerCase()}${el.classList[0] ? '.' + el.classList[0] : ''}`);
/**
 * 3D tunel jako STICKY SCÉNA S DOJEZDEM: .tunnel-on + výška rodiče (length + 100) svh, uvnitř [data-tunnel-sticky]
 * (sticky, 100svh, perspective 900px). ScrollTrigger: rodič, 'top top' → 'bottom top', scrub; sticky drží `length`,
 * posledních 100svh animace dojíždí s odjezdem sekce (stejné mapování jako dřív pin + 100 % dojezd, ale bez pinu).
 * Položka i leží na úhlu i × 137.5° (zlatý úhel), poloměr radiusMin–radiusMax vw/vh (mobil svisle radiusYMobile*),
 * z = −i × krok. Kamera = proxy camZ; v onUpdate se píše translate3d jen viditelným položkám (z mezi −far a gone),
 * opacity náběh v −far … −(far − fadeIn) a doběh v near … gone. Mobil: step-mobile a gone-mobile (z ≤ 400 px
 * → scale ≤ 900 / 500 = 1,8 podle pravidel mobilu), bez bluru (tunel blur nepoužívá).
 * Chybí-li [data-tunnel-sticky]: výjimka → runEffect vypíše 1 console.error a sekce zůstane statická.
 */
export function tunnel(section: HTMLElement, p: TunnelP, mm: Conditions): Cleanup | void {
  const items = gsap.utils.toArray<HTMLElement>('[data-tunnel-z]', section);
  if (!items.length) return;
  const sticky = section.querySelector<HTMLElement>('[data-tunnel-sticky]');
  if (!sticky) throw new Error(`chybí [data-tunnel-sticky] v sekci ${describe(section)}`);
  const label = section.querySelector<HTMLElement>('[data-tunnel-label]');
  const STEP = mm.desktop ? p.step : p.stepMobile;
  const RX = [p.radiusMin, p.radiusMax], RY = mm.desktop ? [p.radiusMin, p.radiusMax] : [p.radiusYMobileMin, p.radiusYMobileMax]; // vw, vh
  const FAR = -p.far, FAR_IN = -(p.far - p.fadeIn);
  const NEAR = mm.desktop ? p.near : p.nearMobile, GONE = mm.desktop ? p.gone : p.goneMobile;

  const pts = items.map((el, i) => {
    const a = (i * 137.5 * Math.PI) / 180;
    const t = (i * 0.618034) % 1; // rovnoměrně rozprostřený poloměr, nic přesně uprostřed
    const rx = RX[0] + (RX[1] - RX[0]) * t, ry = RY[0] + (RY[1] - RY[0]) * t;
    return { el, x: Math.cos(a) * rx, y: Math.sin(a) * ry, z: -i * STEP, group: el.dataset.tunnelZ ?? '', shown: false };
  });

  section.classList.add('tunnel-on');
  section.style.height = `${p.length + 100}svh`;
  const introEl = section.querySelector<HTMLElement>('[data-tunnel-intro]');
  const cam = { z: 0 };
  let group = '';
  const render = () => {
    let nearest = pts[0], nearestD = Infinity;
    for (const q of pts) {
      const rel = q.z + cam.z;
      const d = Math.abs(rel);
      if (d < nearestD) { nearestD = d; nearest = q; }
      const visible = rel > FAR && rel < GONE;
      if (!visible) {
        if (q.shown) { q.el.style.visibility = 'hidden'; q.shown = false; }
        continue;
      }
      const o = rel < FAR_IN ? (rel - FAR) / (FAR_IN - FAR) : rel > NEAR ? 1 - (rel - NEAR) / (GONE - NEAR) : 1;
      if (!q.shown) { q.el.style.visibility = 'visible'; q.shown = true; }
      q.el.style.opacity = o.toFixed(3);
      q.el.style.transform = `translate(-50%, -50%) translate3d(${q.x.toFixed(2)}vw, ${q.y.toFixed(2)}vh, ${rel.toFixed(1)}px)`;
    }
    if (label && nearest.group !== group) {
      group = nearest.group;
      label.textContent = group;
    }
  };

  const tl = gsap.timeline({
    defaults: { ease: ease.scrub },
    onUpdate: render,
    scrollTrigger: { trigger: section, start: 'top top', end: 'bottom top', scrub: p.scrub, invalidateOnRefresh: true },
  });
  // kamera musí dojet tak daleko, aby i poslední položka (z = −(n−1) × krok) prošla za GONE;
  // nezávisí na délce scrollu (length), ta mění jen rychlost
  tl.to(cam, { z: (items.length - 1) * STEP + GONE + 200, duration: 1 }, 0);
  // úvodní věta: viditelná prvních 12 % sticky části, do 20 % zmizí (časy v podílu celé animace)
  const stickyShare = p.length / (p.length + 100);
  if (introEl) tl.to(introEl, { opacity: 0, duration: 0.08 * stickyShare }, 0.12 * stickyShare);
  render();

  return () => {
    tl.scrollTrigger?.kill();
    tl.revert();
    section.classList.remove('tunnel-on');
    section.style.removeProperty('height');
    introEl?.style.removeProperty('opacity');
    if (label) label.textContent = '';
    items.forEach((el) => { el.style.removeProperty('visibility'); el.style.removeProperty('opacity'); el.style.removeProperty('transform'); });
  };
}

/** Deterministické pseudonáhodné číslo 0–1 (mulberry32), seed = index položky. */
function seeded(seed: number) {
  let t = (seed + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/* ───── assemble ───── */
export type AssembleP = { length: number; hold: number; scrub: number; spreadX: number; spreadY: number; depth: number; depthJitter: number; blur: number; item: number; groupGap: number; stagger: number; rule: number; mobileY: number; mobileStagger: number };
/**
 * Sestavení z hloubky jako STICKY SCÉNA BEZ DOJEZDU: .assemble-on + výška rodiče (length + 100) svh, uvnitř
 * [data-assemble-sticky] (sticky 100svh). ScrollTrigger: rodič, 'top top' → 'bottom bottom', scrub: mřížka je
 * složená a statická, když sekce odjíždí (končí čitelně). Položky startují na translate3d(±spreadX vw,
 * ±spreadY vh, −depth ± depthJitter px), opacity 0, blur a dosednou na své místo; pořadí po skupinách (posun
 * groupGap), uvnitř skupiny stagger. Sestavení zabere (1 − hold) timeline, posledních `hold` je držení.
 * Perspektivu dává [data-assemble-grid] (CSS knihovny). Mobil: bez sticky a bez z, každá skupina vyjede při vjezdu.
 * Chybí-li [data-assemble-sticky]: výjimka → runEffect vypíše 1 console.error a sekce zůstane statická.
 */
export function assemble(section: HTMLElement, p: AssembleP, mm: Conditions): Cleanup | void {
  const groups = gsap.utils.toArray<HTMLElement>('[data-assemble-group]', section);
  if (!groups.length) return;

  if (!mm.desktop) {
    const tweens = groups.map((g) =>
      gsap.from(g.querySelectorAll('[data-assemble-item]'), {
        y: p.mobileY, opacity: 0, duration: dur.reveal, stagger: p.mobileStagger, ease: ease.reveal,
        scrollTrigger: { trigger: g, start: 'top 85%', once: true },
      }),
    );
    return () => tweens.forEach((t) => { t.scrollTrigger?.kill(); t.revert(); });
  }

  if (!section.querySelector('[data-assemble-sticky]')) throw new Error(`chybí [data-assemble-sticky] v sekci ${describe(section)}`);
  section.classList.add('assemble-on');
  section.style.height = `${p.length + 100}svh`;
  const tl = gsap.timeline({
    scrollTrigger: { trigger: section, start: 'top top', end: 'bottom bottom', scrub: p.scrub, invalidateOnRefresh: true },
  });

  let n = 0;
  groups.forEach((g, gi) => {
    const items = gsap.utils.toArray<HTMLElement>('[data-assemble-item]', g);
    const rule = g.querySelector<HTMLElement>('[data-assemble-rule]');
    const t0 = gi * p.groupGap;
    items.forEach((el, j) => {
      const i = n++;
      const r = (k: number) => seeded(i * 4 + k) * 2 - 1; // −1…1
      tl.fromTo(
        el,
        {
          x: () => (r(0) * p.spreadX * window.innerWidth) / 100,
          y: () => (r(1) * p.spreadY * window.innerHeight) / 100,
          z: -p.depth + r(2) * p.depthJitter,
          opacity: 0,
          filter: `blur(${p.blur}px)`,
        },
        { x: 0, y: 0, z: 0, opacity: 1, filter: 'blur(0px)', duration: p.item, ease: 'power3.out' },
        t0 + j * p.stagger,
      );
    });
    if (rule) tl.fromTo(rule, { scaleX: 0 }, { scaleX: 1, duration: p.rule, ease: ease.soft }, t0 + p.item);
  });

  // držení: sestavení = (1 − hold) timeline, zbytek prázdný krok
  const built = tl.duration();
  tl.to({}, { duration: (built / (1 - p.hold)) - built });

  return () => {
    tl.scrollTrigger?.kill();
    tl.revert();
    section.classList.remove('assemble-on');
    section.style.removeProperty('height');
  };
}

/* ───── scrub-words ───── */
export type ScrubWordsP = { from: number; stagger: number; start: string; end: string; contrast: string };
/** relativní jas sRGB barvy (WCAG) */
const luminance = ([r, g, b]: number[]) => {
  const c = [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const rgba = (css: string) => (css.match(/[\d.]+/g) ?? []).map(Number).concat([1]).slice(0, 4);
/**
 * Nejmenší opacity textu, se kterou splní kontrast WCAG AA proti pozadí (3:1 velký text ≥ 24 px nebo ≥ 18,66 px
 * tučně, jinak 4,5:1). Pozadí = první předek s neprůhlednou barvou; obrázek, přechod nebo poloprůhledná barva
 * cestou = pozadí není jednolité → null (volající použije pevné minimum 0,5 a vypíše warn).
 */
function minContrastOpacity(el: HTMLElement): number | null {
  const cs = getComputedStyle(el);
  const fg = rgba(cs.color);
  let bg: number[] | null = null;
  for (let a: HTMLElement | null = el; a; a = a.parentElement) {
    const s = getComputedStyle(a);
    if (s.backgroundImage !== 'none') return null;
    const c = rgba(s.backgroundColor);
    if (c[3] === 0) continue;
    if (c[3] < 1) return null;
    bg = c;
    break;
  }
  bg ??= [255, 255, 255, 1]; // nikde barva → plátno prohlížeče
  const size = parseFloat(cs.fontSize), weight = parseInt(cs.fontWeight, 10) || 400;
  const need = size >= 24 || (size >= 18.66 && weight >= 700) ? 3 : 4.5;
  const lb = luminance(bg);
  const ratio = (alpha: number) => {
    const mix = fg.slice(0, 3).map((v, k) => v * alpha + bg![k] * (1 - alpha)); // opacity se skládá v sRGB
    const lm = luminance(mix);
    return (Math.max(lm, lb) + 0.05) / (Math.min(lm, lb) + 0.05);
  };
  if (ratio(1) < need) return 1; // ani plný text nesplní (barvy webu) → bez ztlumení
  let lo = 0, hi = 1;
  for (let k = 0; k < 20; k++) { const mid = (lo + hi) / 2; if (ratio(mid) >= need) hi = mid; else lo = mid; }
  return Math.min(1, hi + 0.01); // malá rezerva na zaokrouhlení
}
/**
 * Slova odstavce se rozsvěcují podle scrollu (opacity from → 1, scrub). contrast="aa" (výchozí): výchozí opacity
 * = max(from, minimum pro kontrast WCAG AA proti pozadí); pozadí není jednolitá barva → pevné minimum 0,5
 * + console.warn s názvem sekce. contrast="off" = jen from (audit kontrastu v Lighthouse neprojde).
 * Bez JS a při reduced motion plný text.
 */
export function scrubWords(el: HTMLElement, p: ScrubWordsP): Cleanup {
  let from = p.from;
  if (p.contrast !== 'off') {
    if (p.contrast !== 'aa') console.warn(`[motion] scrub-words: data-scrub-words-contrast="${p.contrast}" neznámé (aa | off) → aa`);
    let min = minContrastOpacity(el);
    if (min === null) {
      const sec = el.closest('section, header, footer') as HTMLElement | null;
      console.warn(`[motion] scrub-words: pozadí ${sec ? describe(sec) : describe(el)} není jednolitá barva → minimum opacity 0.5`);
      min = 0.5;
    }
    from = Math.max(from, min);
  }
  // aria 'none': slova zůstanou čitelným textem (aria-label na <p> není povolený); span = platné uvnitř <p>
  const split = SplitText.create(el, { type: 'words', aria: 'none', tag: 'span' });
  const tw = gsap.fromTo(
    split.words,
    { opacity: from },
    { opacity: 1, stagger: p.stagger, ease: ease.scrub, scrollTrigger: { trigger: el, start: p.start, end: p.end, scrub: true } },
  );
  return () => { tw.scrollTrigger?.kill(); tw.revert(); split.revert(); };
}

/* ───── horizontal ───── */
export type HorizontalP = { hold: number; scrub: number; counterY: number; counterDuration: number };
/**
 * Vodorovný pás. Výchozí = STICKY scéna bez pinu (07 §3): sekce dostane .h-on a výšku dráha / (1 − hold) + 100svh,
 * uvnitř .h-sticky (sticky). ScrollTrigger bez pinu: sekce, 'top top' → 'bottom bottom', scrub.
 * Timeline: x 0 → −dráha v 0 až (1 − hold), pak držení. hold = podíl CELKOVÉ délky scény (obě varianty).
 * data-horizontal="pin" = varianta s GSAP pinem: délka pinu = dráha / (1 − hold).
 * Dráha = levá hrana poslední karty − fokus (levá hrana okna + padding-left tracku) při x 0, ne scrollWidth.
 * Výška se nastavuje v refreshInit (před měřením všech triggerů), jinak by se triggery pod sekcí spočítaly
 * ze staré výšky. Karty mají pevnou šířku (--card-w) a obrázky pevné width/height → dráha se po načtení nemění.
 * [data-horizontal-counter] = data-horizontal-year aktivní karty (levá hrana nejblíž fokusu), [data-horizontal-progress] = scaleX posunu.
 */
export function horizontal(section: HTMLElement, p: HorizontalP): Cleanup | void {
  const track = section.querySelector<HTMLElement>('[data-horizontal-track]');
  const win = track?.parentElement;
  if (!track || !win) return;
  const cards = gsap.utils.toArray<HTMLElement>('[data-horizontal-year]', track);
  const counter = section.querySelector<HTMLElement>('[data-horizontal-counter]');
  const bar = section.querySelector<HTMLElement>('[data-horizontal-progress]');
  const pinned = section.dataset.horizontal === 'pin'; // varianta s GSAP pinem (viz níže)
  const hold = p.hold;
  const move = 1 - hold; // podíl celkové délky scény, ve kterém pás jede

  section.classList.add('h-on');
  section.classList.toggle('h-pinned', pinned);

  const focusX = () => win.getBoundingClientRect().left + parseFloat(getComputedStyle(track).paddingLeft);
  let distance = 0;
  /** dráha při x 0: aktuální posun tracku se odečte, takže jde měřit kdykoli (i uprostřed scény) */
  const measure = () => {
    const last = cards[cards.length - 1];
    const x = Number(gsap.getProperty(track, 'x'));
    distance = last ? Math.max(0, last.getBoundingClientRect().left - x - focusX()) : 0;
    // sticky: výška sekce = dráha / (1 − hold) + 100svh; pin: end níže
    if (!pinned) section.style.height = `calc(${(distance / move).toFixed(1)}px + 100svh)`;
  };
  measure();
  ScrollTrigger.addEventListener('refreshInit', measure);

  let current = '';
  const sync = (progress: number) => {
    if (bar) bar.style.transform = `scaleX(${Math.min(1, progress / move)})`;
    if (!cards.length) return;
    const focus = focusX();
    let best = cards[0];
    let bestD = Infinity;
    for (const c of cards) {
      const d = Math.abs(c.getBoundingClientRect().left - focus);
      if (d < bestD) { bestD = d; best = c; }
    }
    cards.forEach((c) => c.classList.toggle('is-active', c === best));
    const y = best.dataset.horizontalYear ?? '';
    if (counter && y !== current) {
      const first = current === '';
      current = y;
      counter.textContent = y;
      if (!first) gsap.fromTo(counter, { yPercent: p.counterY, opacity: 0.4 }, { yPercent: 0, opacity: 1, duration: p.counterDuration, ease: ease.soft, overwrite: true });
    }
  };

  const st: ScrollTrigger.Vars = pinned
    ? {
        // GSAP pin jen s data-horizontal="pin". Důvod: synchronizace UI s timeline (počítadlo, aktivní karta, progress)
        // s délkou držení z atributu tam, kde sekce nesmí dostat dopočítanou výšku (např. obsah pod ní je
        // laděný na pevnou výšku sekce). Jinak vždy sticky varianta (07 §3: pin = position: fixed,
        // pinSpacing, pořadí pinů, refresh po načtení písem a obrázků)
        trigger: section,
        start: 'top top',
        end: () => '+=' + distance / move,
        pin: true,
        scrub: p.scrub,
        invalidateOnRefresh: true,
      }
    : { trigger: section, start: 'top top', end: 'bottom bottom', scrub: p.scrub, invalidateOnRefresh: true };
  // onUpdate na timeline (ne na ScrollTriggeru): běží i během scrub dojezdu, počítadlo sedí s tím, co je vidět
  const tl = gsap.timeline({
    onUpdate(this: gsap.core.Timeline) { sync(this.progress()); },
    scrollTrigger: st,
  });
  tl.fromTo(track, { x: 0 }, { x: () => -distance, ease: ease.scrub, duration: move })
    .to({}, { duration: hold }); // prázdný krok: držení na poslední kartě
  sync(0);

  return () => {
    ScrollTrigger.removeEventListener('refreshInit', measure);
    tl.scrollTrigger?.kill();
    tl.revert();
    section.classList.remove('h-on', 'h-pinned');
    section.style.removeProperty('height');
    cards.forEach((c) => c.classList.remove('is-active'));
    if (bar) bar.style.removeProperty('transform');
    if (counter && cards[0]) counter.textContent = cards[0].dataset.horizontalYear ?? '';
  };
}

/* ───── stages ───── */
/**
 * Sticky příběh bez pinu (CSS sticky): .stages-on (výšku sekce dává CSS webu). Etapy = [data-stages-mark]
 * (absolutně v sekci, 100vh); aktivní = marker s horní hranou nejblíž horní hraně okna. Aktivní [data-stages-panel]
 * a [data-stages-step] dostanou .is-active, neaktivní panel inert. Běží i při reduced motion (stav obsahu).
 */
export function stages(section: HTMLElement): Cleanup | void {
  const marks = gsap.utils.toArray<HTMLElement>('[data-stages-mark]', section);
  const panels = gsap.utils.toArray<HTMLElement>('[data-stages-panel]', section);
  const steps = gsap.utils.toArray<HTMLElement>('[data-stages-step]', section);
  if (!marks.length) return;
  section.classList.add('stages-on');
  let current = -1;
  const update = () => {
    let best = 0, bestD = Infinity;
    marks.forEach((m, i) => {
      const d = Math.abs(m.getBoundingClientRect().top);
      if (d < bestD) { bestD = d; best = i; }
    });
    if (best === current) return;
    current = best;
    panels.forEach((q, i) => {
      q.classList.toggle('is-active', i === best);
      q.toggleAttribute('inert', i !== best); // neaktivní panel není vidět → ani pro klávesnici a čtečku
    });
    steps.forEach((q, i) => q.classList.toggle('is-active', i === best));
  };
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  update();
  return () => {
    removeEventListener('scroll', update);
    removeEventListener('resize', update);
    section.classList.remove('stages-on');
    panels.forEach((q) => { q.classList.remove('is-active'); q.removeAttribute('inert'); });
    steps.forEach((q) => q.classList.remove('is-active'));
  };
}

/* ───── rule ───── */
export type RuleP = { start: string; end: string };
/** Linka se narýsuje zleva doprava podle scrollu (scaleX 0 → 1, scrub). */
export function rule(el: HTMLElement, p: RuleP): Cleanup {
  const tw = gsap.fromTo(
    el,
    { scaleX: 0 },
    { scaleX: 1, ease: ease.scrub, transformOrigin: 'left center', scrollTrigger: { trigger: el, start: p.start, end: p.end, scrub: true } },
  );
  return () => { tw.scrollTrigger?.kill(); tw.revert(); };
}

/* ───── reveal ───── */
export type RevealP = { start: number; end: number };
/**
 * Odkrytí ořezem: celé v CSS (library.css, animation-timeline: view() v @supports). Parametry zapíše registr jako
 * --reveal-start / --reveal-end (jen vyplněné). Tady jen kontrola: prvek v první obrazovce při načtení = nejspíš
 * LCP v heru → console.warn (ořez by zdržel LCP).
 */
export function reveal(el: HTMLElement): void {
  warnFirstScreen(el, 'reveal');
}
/** CSS scroll-driven efekty (reveal, blur-in) nepatří na LCP: prvek v první obrazovce při načtení = console.warn */
function warnFirstScreen(el: HTMLElement, name: string) {
  const top = el.getBoundingClientRect().top + window.scrollY;
  if (top < window.innerHeight) console.warn(`[motion] ${name}: ${describe(el)} je v první obrazovce (možná LCP v heru) – data-${name} na LCP prvek nepatří`);
}

/* ───── blur-in ───── */
/** Zaostření nadpisu: celé v CSS (library.css, animation-timeline: view() v @supports); tady jen kontrola LCP. */
export function blurIn(el: HTMLElement): void {
  warnFirstScreen(el, 'blur-in');
}

/* ───── stack ───── */
export type StackP = { top: string; offset: number; offsetMobile: number; scale: number; dim: number };
/**
 * Sticky stoh karet (bez pinu). JS přidá .stack-on, každé kartě --i (index) a sekci --stack-n (počet) a
 * --stack-offset (desktop / mobil); sticky top a max. výšku počítá CSS (library.css). Předchozí karta: scale a
 * --stack-shade (opacity ::after) podle příjezdu další karty: trigger karta i + 1, 'top bottom' → její sticky top,
 * scrub 0.5, ease none. Karta s obsahem vyšším než max. výška = console.warn s indexem.
 */
export function stack(el: HTMLElement, p: StackP, mm: Conditions): Cleanup {
  const cards = [...el.querySelectorAll<HTMLElement>('[data-stack-card]')];
  if (cards.length < 2) throw new Error('data-stack potřebuje aspoň 2 [data-stack-card]');
  el.classList.add('stack-on');
  el.style.setProperty('--stack-n', String(cards.length));
  el.style.setProperty('--stack-offset', `${mm.desktop ? p.offset : p.offsetMobile}px`);
  cards.forEach((c, i) => c.style.setProperty('--i', String(i)));
  // mezera za kartou: další karta je na spodní hraně okna právě ve chvíli, kdy karta dosedne na svůj sticky top
  // (jinak se karta kratší než okno začne zmenšovat dřív, než dosedne). Přirozené pozice bez sticky (.stack-measure).
  const gaps = () => {
    cards.forEach((c) => { c.style.marginBottom = ''; });
    el.classList.add('stack-measure');
    const tops = cards.map((c) => c.offsetTop);
    el.classList.remove('stack-measure');
    const vh = window.innerHeight;
    cards.slice(0, -1).forEach((c, i) => {
      const st = parseFloat(getComputedStyle(c).top) || 0;
      c.style.marginBottom = `${Math.max(0, Math.round(vh - st - (tops[i + 1] - tops[i])))}px`;
    });
  };
  gaps();
  ScrollTrigger.addEventListener('refreshInit', gaps);
  const overflow = () => cards.forEach((c, i) => {
    if (c.scrollHeight > c.clientHeight + 1) console.warn(`[motion] stack: karta ${i} (${describe(el)}) se nevejde do max. výšky (${c.scrollHeight} > ${c.clientHeight} px) – zkrátit text nebo zmenšit počet karet`);
  });
  const tweens = cards.slice(1).map((next, k) => gsap.fromTo(
    cards[k],
    { scale: 1, '--stack-shade': 0 },
    {
      scale: p.scale,
      '--stack-shade': p.dim,
      ease: 'none',
      transformOrigin: '50% 0%',
      scrollTrigger: {
        trigger: next,
        start: 'top bottom',
        // sticky top další karty (computed top = px), ne 'top top'
        end: () => `top ${parseFloat(getComputedStyle(next).top) || 0}px`,
        scrub: 0.5,
        invalidateOnRefresh: true,
      },
    },
  ));
  ScrollTrigger.addEventListener('refresh', overflow);
  overflow();
  return () => {
    ScrollTrigger.removeEventListener('refresh', overflow);
    ScrollTrigger.removeEventListener('refreshInit', gaps);
    tweens.forEach((t) => { t.scrollTrigger?.kill(); t.revert(); });
    cards.forEach((c) => { c.style.marginBottom = ''; });
    el.classList.remove('stack-on');
    el.style.removeProperty('--stack-n');
    el.style.removeProperty('--stack-offset');
    cards.forEach((c) => c.style.removeProperty('--i'));
  };
}

/* ───── marquee ───── */
export type MarqueeP = { speed: number; speedMobile: number; gap: string };
/**
 * Nekonečný pás. JS přidá .marquee-on (nowrap, overflow clip), za původní položky [data-marquee-track] přidá klony
 * (aria-hidden, inert, data-motion-generated), dokud pás nepokryje 2× šířku okna + 1 sadu. Perioda = posun 1. klonu
 * proti 1. originálu (i s mezerou) → translateX = −(poloha mod perioda): smyčka bez skoku. gsap.ticker; rychlost
 * = základ × f × s, scroll nastaví f = 1 + min(|v| / 1000, 3) a s = směr scrollu, obojí se vrátí na 1 za 0,6 s.
 * Pauza: mimo okno (IO), skrytý tab, hover, fokus uvnitř. ?probe: data-marquee-period, data-marquee-v (px/s).
 */
export function marquee(el: HTMLElement, p: MarqueeP, mm: Conditions): Cleanup | void {
  const track = el.querySelector<HTMLElement>('[data-marquee-track]');
  if (!track) throw new Error('data-marquee potřebuje [data-marquee-track]');
  const originals = [...track.children] as HTMLElement[];
  if (!originals.length) return;
  const dir = el.getAttribute('data-marquee') === 'right' ? -1 : 1; // 1 = doleva
  const base = mm.desktop ? p.speed : p.speedMobile;
  el.classList.add('marquee-on');
  const clones: HTMLElement[] = [];
  const addSet = () => originals.forEach((o) => {
    const c = o.cloneNode(true) as HTMLElement;
    c.setAttribute('aria-hidden', 'true');
    c.setAttribute('data-motion-generated', '');
    c.inert = true;
    track.appendChild(c);
    clones.push(c);
  });
  let period = 0;
  const layout = () => {
    if (!clones.length) addSet();
    // zlomkové px (offsetLeft zaokrouhluje → skok 1 px při přetočení)
    period = clones[0].getBoundingClientRect().left - originals[0].getBoundingClientRect().left;
    while (period > 0 && track.scrollWidth < 2 * window.innerWidth + period) addSet();
    el.dataset.marqueePeriod = String(period);
  };
  layout();

  let pos = 0, visible = true, hover = false, focus = false;
  const boost = { f: 1, s: 1 };
  const setX = gsap.quickSetter(track, 'x', 'px');
  const probe = new URLSearchParams(location.search).has('probe');
  const tick = (_t: number, deltaMs: number) => {
    if (!visible || hover || focus || document.hidden || period <= 0) { if (probe) el.dataset.marqueeV = '0'; return; }
    const v = base * boost.f * boost.s * dir; // px/s, kladné = doleva
    pos = (((pos + v * Math.min(deltaMs, 100) / 1000) % period) + period) % period;
    setX(-pos);
    if (probe) el.dataset.marqueeV = v.toFixed(1);
  };
  gsap.ticker.add(tick);
  // ?probe: poloha těsně před konec periody → probe ověří přetočení smyčky bez skoku
  if (probe) Object.assign(el, { __marqueeSetPos: (v: number) => { pos = v; } });

  const st = ScrollTrigger.create({
    trigger: el, start: 'top bottom', end: 'bottom top',
    onUpdate(self) {
      const vel = self.getVelocity();
      if (!vel) return;
      boost.f = 1 + Math.min(Math.abs(vel) / 1000, 3);
      boost.s = vel < 0 ? -1 : 1;
      gsap.to(boost, { f: 1, s: 1, duration: 0.6, ease: 'power2.out', overwrite: true });
    },
  });
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
  io.observe(el);
  const on = (t: string, fn: () => void) => { el.addEventListener(t, fn); return () => el.removeEventListener(t, fn); };
  const offs = [
    on('mouseenter', () => { hover = true; }), on('mouseleave', () => { hover = false; }),
    on('focusin', () => { focus = true; }), on('focusout', () => { focus = el.contains(document.activeElement); }),
  ];
  const onResize = () => layout();
  ScrollTrigger.addEventListener('refreshInit', onResize);

  return () => {
    gsap.ticker.remove(tick);
    gsap.killTweensOf(boost);
    st.kill();
    io.disconnect();
    offs.forEach((f) => f());
    ScrollTrigger.removeEventListener('refreshInit', onResize);
    clones.forEach((c) => c.remove());
    gsap.set(track, { clearProps: 'transform' });
    el.classList.remove('marquee-on');
    delete el.dataset.marqueePeriod;
    delete el.dataset.marqueeV;
  };
}

/* ───── speed ───── */
export type SpeedP = { k: number };
/**
 * Paralaxa. Průjezd prvku oknem ('top bottom' → 'bottom top' z pozice v LAYOUTU), scrub, ease none, jen y.
 * d = (1 − k) × innerHeight, y −d/2 → +d/2: ve středu průjezdu je prvek na své pozici v layoutu.
 * k > 1 → d < 0 → směr se otočí sám.
 */
export function speed(el: HTMLElement, p: SpeedP): Cleanup {
  const d = () => (1 - p.k) * window.innerHeight;
  // ScrollTrigger by měřil prvek i s jeho vlastním y (počáteční −d/2) a střed průjezdu by se posunul o d/2
  const top = () => el.getBoundingClientRect().top + window.scrollY - Number(gsap.getProperty(el, 'y'));
  const tw = gsap.fromTo(
    el,
    { y: () => -d() / 2 },
    {
      y: () => d() / 2,
      ease: ease.scrub,
      scrollTrigger: {
        trigger: el,
        start: () => top() - window.innerHeight, // = 'top bottom'
        end: () => top() + el.offsetHeight, // = 'bottom top'
        scrub: true,
        invalidateOnRefresh: true,
      },
    },
  );
  return () => { tw.scrollTrigger?.kill(); tw.revert(); };
}

/* ───── speed-inner ───── */
export type SpeedInnerP = { scale: number; y: number };
/**
 * Paralaxa uvnitř masky: rámeček (overflow: hidden) stojí, <img> scale p.scale jede yPercent −y → +y při průjezdu
 * rámečku. Rezerva na hraně = (scale − 1) / 2 − y (výchozí 7,5 % − 6 % = 1,5 % výšky). Scale nastavuje jen JS.
 */
export function speedInner(frame: HTMLElement, p: SpeedInnerP): Cleanup | void {
  const img = frame.querySelector<HTMLElement>('img');
  if (!img) return;
  const tw = gsap.fromTo(
    img,
    { scale: p.scale, yPercent: -p.y },
    { yPercent: p.y, ease: ease.scrub, scrollTrigger: { trigger: frame, start: 'top bottom', end: 'bottom top', scrub: true } },
  );
  return () => { tw.scrollTrigger?.kill(); tw.revert(); };
}

export { ScrollTrigger };
