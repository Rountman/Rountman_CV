import { gsap, ScrollTrigger } from './core';

/**
 * Izolace efektů: každá inicializace (efekt × prvek) běží zvlášť. Chyba = console.error s názvem efektu,
 * prvek se vrátí do statického čitelného stavu (jako bez JS) a ostatní efekty běží dál.
 *
 * Jak:
 *  - inicializace běží ve vlastním gsap.context (vnořeném do kontextu matchMedia, takže se při změně breakpointu
 *    uklidí s ostatními). try/catch je UVNITŘ funkce kontextu: Context.add nemá try/finally a výjimka by
 *    nechala globální kontext GSAP přepnutý na selhaný efekt.
 *  - posluchače, které efekt přidá na window a ScrollTrigger (resize, scroll, refreshInit…), se během
 *    inicializace zaznamenají a při selhání odeberou (jinak by např. refreshInit dál nastavoval výšku sekce).
 *  - statický stav: revert všech tweenů / ScrollTriggerů inicializace, z prvku se odeberou třídy layoutu
 *    (EFFECT_CLASSES), inline výška a prvky vložené JS ([data-motion-generated]); prvek dostane
 *    data-motion-failed (CSS ho zviditelní i pod .motion, viz library.css).
 */
export type Cleanup = void | (() => void);
/** els = prvek efektu + související prvky mimo něj (např. [data-intro-fade]), které se při selhání vrátí do statického stavu */
export type Run = { name: string; els?: HTMLElement[]; run: () => Cleanup };

/** třídy, kterými efekty zapínají svůj layout (sticky, 3D…); při selhání pryč = statický stav */
const EFFECT_CLASSES = ['h-on', 'h-pinned', 'zoom-on', 'depth-on', 'tunnel-on', 'assemble-on', 'stages-on', 'frames-on', 'stack-on', 'marquee-on'];

/** Vrací cleanup inicializace, nebo undefined, když selhala (prvek je pak statický). */
export function runEffect({ name, els = [], run }: Run): Cleanup {
  const undo: (() => void)[] = [];
  const stAdd = ScrollTrigger.addEventListener;
  const winAdd = window.addEventListener;
  // zaznamenat posluchače přidané během inicializace efektu
  ScrollTrigger.addEventListener = ((type: string, cb: () => void) => {
    undo.push(() => ScrollTrigger.removeEventListener(type as 'refresh', cb));
    return stAdd.call(ScrollTrigger, type as 'refresh', cb);
  }) as typeof ScrollTrigger.addEventListener;
  window.addEventListener = function (this: Window, ...args: Parameters<Window['addEventListener']>) {
    undo.push(() => window.removeEventListener(args[0], args[1], args[2]));
    return winAdd.apply(this, args);
  } as Window['addEventListener'];

  let error: unknown = null;
  let result: Cleanup = undefined;
  const ctx = gsap.context(() => {
    try {
      result = run();
    } catch (e) {
      error = e;
    }
  });
  ScrollTrigger.addEventListener = stAdd;
  window.addEventListener = winAdd;

  if (!error) return result;
  console.error(`[motion] efekt „${name}“ selhal, jeho prvky zůstávají statické:`, error);
  try {
    ctx.revert();
  } catch {}
  undo.forEach((u) => { try { u(); } catch {} });
  for (const el of els) {
    el.classList.remove(...EFFECT_CLASSES);
    el.style.removeProperty('height');
    el.querySelectorAll('[data-motion-generated]').forEach((g) => g.remove());
    el.setAttribute('data-motion-failed', name);
  }
  return undefined;
}
