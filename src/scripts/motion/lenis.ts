import Lenis from 'lenis';
import { gsap, ScrollTrigger } from './core';

/**
 * Smooth scroll propojený s GSAP tickerem (kanonický setup z README Lenisu).
 * anchorOffset: posun kotev v px (záporný = nad cíl), např. −výška fixní navigace.
 */
export function initLenis({ anchorOffset = 0 }: { anchorOffset?: number } = {}) {
  const lenis = new Lenis({ lerp: 0.1 });
  lenis.on('scroll', ScrollTrigger.update);
  const tick = (t: number) => lenis.raf(t * 1000);
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);

  // kotvy (#kontakt) přes Lenis, ať neskáčou
  const onClick = (e: MouseEvent) => {
    const a = (e.target as Element | null)?.closest<HTMLAnchorElement>('a[href^="#"]');
    const id = a?.getAttribute('href');
    if (!id || id === '#') return;
    const el = document.querySelector(id);
    if (!el) return;
    e.preventDefault();
    lenis.scrollTo(el as HTMLElement, { offset: anchorOffset });
  };
  document.addEventListener('click', onClick);

  return () => {
    document.removeEventListener('click', onClick);
    gsap.ticker.remove(tick);
    lenis.destroy();
  };
}
