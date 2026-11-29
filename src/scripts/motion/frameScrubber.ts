import { gsap } from './core';
import type { Conditions } from './registry';

/**
 * Sekvence snímků řízená scrollem jako STICKY scéna (bez pinu).
 *
 * HTML (poster je vždy vidět; canvas vloží až JS a překryje poster, jakmile je vykreslený 1. snímek):
 *   <section data-frames data-frames-src="/frames/x/desktop/frame-{i}.webp" data-frames-src-mobile="/frames/x/mobile/frame-{i}.webp"
 *            data-frames-count="90" data-frames-count-mobile="60" data-frames-length="250">
 *     <div class="frames-sticky" data-frames-sticky>
 *       <picture class="frames-poster" data-frames-poster>
 *         <source media="(max-width: 899.98px)" srcset="/frames/x/mobile/poster.webp" width="720" height="1280">
 *         <img src="/frames/x/desktop/poster.webp" width="1280" height="720" alt="…" loading="lazy">
 *       </picture>
 *       …overlay texty (normální HTML)…
 *     </div>
 *   </section>
 *   Poster v heru (LCP): loading="eager" fetchpriority="high", jinak lazy.
 *
 * Rozsah: JS přidá .frames-on a výšku rodiče data-frames-length svh (výchozí 250), uvnitř .frames-sticky 100svh.
 * Parametry a výchozí hodnoty: schema.ts → EFFECTS.md.
 *   ScrollTrigger: rodič, 'top top' → 'bottom bottom', scrub 0.5; snímek = round(průběh × (n − 1)).
 * Načítání: až 1 obrazovku před sekcí (IntersectionObserver, rootMargin '100% 0px'); 1. snímek, pak každý 8.,
 *   pak zbytek po 6 v idle. Mobil (< 900 px, matchMedia) stahuje jen mobilní sadu. Chybí-li snímek, kreslí se
 *   nejbližší načtený.
 * Canvas: DPR max 1.5, kreslí se jen při změně snímku (rAF), object-fit cover. Cleanup uvolní obrázky a canvas.
 * Reduced motion a bez JS: jen poster (funkce se nevolá), canvas nevznikne, žádný snímek sekvence se nestáhne.
 * Snímky: npm run frames -- video.mp4 (scripts/extract-frames.mjs), testovací sada scripts/gen-demo-frames.mjs.
 */
export type FramesP = { src: string; srcMobile: string; count: number; countMobile: number; length: number; scrub: number; maxDpr: number; preloadStep: number; batch: number };
export function frames(section: HTMLElement, p: FramesP, mm: Conditions): (() => void) | void {
  {
    const sticky = section.querySelector<HTMLElement>('[data-frames-sticky]') ?? section;
    const mobile = !mm.desktop; // sada podle breakpointu (matchMedia v registru)
    const pattern = (mobile && p.srcMobile) || p.src;
    if (!pattern) return;
    const count = mobile && p.srcMobile ? p.countMobile : p.count;
    const length = p.length;
    const pad = Math.max(3, String(count).length);
    const src = (i: number) => pattern.replace('{i}', String(i + 1).padStart(pad, '0'));

    section.classList.add('frames-on');
    section.style.height = `${length}svh`;

    const canvas = document.createElement('canvas');
    canvas.className = 'frames-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.setAttribute('data-motion-generated', ''); // při selhání efektu ho runEffect odstraní
    // hned za poster: v pořadí vrstev nad posterem, pod overlay texty
    const poster = sticky.querySelector('[data-frames-poster]');
    if (poster) poster.after(canvas); else sticky.prepend(canvas);
    const ctx = canvas.getContext('2d')!;
    const dpr = Math.min(window.devicePixelRatio || 1, p.maxDpr);

    const images: (HTMLImageElement | undefined)[] = new Array(count);
    let wanted = 0; // snímek podle scrollu
    let drawn = -1; // skutečně vykreslený (nejbližší načtený)
    let raf = 0;
    let alive = true;

    const nearestLoaded = (i: number) => {
      for (let d = 0; d < count; d++) {
        for (const k of [i - d, i + d]) {
          const img = images[k];
          if (img?.complete && img.naturalWidth) return k;
        }
      }
      return -1;
    };
    const draw = () => {
      raf = 0;
      const k = nearestLoaded(wanted);
      if (k < 0 || (k === drawn && canvas.dataset.size === `${canvas.width}x${canvas.height}`)) return;
      const img = images[k]!;
      // object-fit: cover
      const s = Math.max(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight);
      const w = img.naturalWidth * s, h = img.naturalHeight * s;
      ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
      drawn = k;
      canvas.dataset.frame = String(k); // pro ověřovací nástroje
      canvas.dataset.size = `${canvas.width}x${canvas.height}`;
      if (!canvas.classList.contains('is-ready')) canvas.classList.add('is-ready'); // až teď překryje poster
    };
    const schedule = () => { if (!raf && alive) raf = requestAnimationFrame(draw); };

    const load = (i: number) => {
      if (images[i] || !alive) return;
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => { if (Math.abs(i - wanted) < Math.abs(drawn - wanted) || drawn < 0) schedule(); };
      img.src = src(i);
      images[i] = img;
    };

    // progresivní preload: 1. snímek, každý 8., zbytek po 6 v idle
    const order: number[] = [];
    for (let i = 0; i < count; i += p.preloadStep) order.push(i);
    for (let i = 0; i < count; i++) if (i % p.preloadStep) order.push(i);
    let k = 0;
    let idleId = 0;
    const idle = (cb: () => void) =>
      'requestIdleCallback' in window ? requestIdleCallback(cb) : (setTimeout(cb, 16) as unknown as number);
    const pump = () => {
      for (let n = 0; n < p.batch && k < order.length; n++) load(order[k++]);
      if (k < order.length && alive) idleId = idle(pump);
    };
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        load(order[k++]); // 1. snímek hned
        idleId = idle(pump);
      },
      { rootMargin: '100% 0px' }, // 1 obrazovka před sekcí
    );
    io.observe(section);

    const resize = () => {
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
      schedule();
    };
    resize();
    addEventListener('resize', resize);

    const state = { p: 0 };
    const tween = gsap.to(state, {
      p: 1,
      ease: 'none',
      // function + this: onUpdate běží už při vytvoření tweenu, kdy konstanta `tween` ještě neexistuje (TDZ)
      onUpdate(this: gsap.core.Tween) {
        const f = Math.round(this.progress() * (count - 1));
        if (f !== wanted) { wanted = f; schedule(); }
      },
      scrollTrigger: { trigger: section, start: 'top top', end: 'bottom bottom', scrub: p.scrub, invalidateOnRefresh: true },
    });

    return () => {
      alive = false;
      io.disconnect();
      if (raf) cancelAnimationFrame(raf);
      if ('cancelIdleCallback' in window) cancelIdleCallback(idleId); else clearTimeout(idleId);
      tween.scrollTrigger?.kill();
      tween.kill();
      removeEventListener('resize', resize);
      images.forEach((img) => { if (img) { img.onload = null; img.src = ''; } });
      images.length = 0;
      canvas.width = canvas.height = 0;
      canvas.remove();
      section.classList.remove('frames-on');
      section.style.removeProperty('height');
    };
  }
}
