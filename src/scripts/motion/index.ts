import { gsap, ScrollTrigger } from './core';
import { initLenis } from './lenis';
import { runEffect, type Cleanup } from './isolate';
import { REGISTRY, type Conditions, type Effect } from './registry';
import { MQ, headerH } from '../bp';
import { isCalm } from '../calm';

/**
 * Jediný vstupní bod. Rozhoduje o reduced motion a mobilu (gsap.matchMedia), efekty samy o sobě nic nevědí.
 *  1. najde všechny prvky podle selektorů z registru (registry.ts) a filtruje podle `when`
 *  2. seřadí je podle pozice v DOM (compareDocumentPosition) → sticky výšky a piny se počítají shora dolů
 *  3. inicializuje je v tomto pořadí, každou izolovaně (runEffect: chyba = console.error + statický prvek)
 *     mezi efekty se předá hlavní vlákno (yieldTask: scheduler.yield / setTimeout 0) → každý efekt = krátká úloha
 *  4. ScrollTrigger.refresh() až po všech; efekty s needsFonts (SplitText) až po document.fonts.ready
 *  5. po fonts.ready JEDEN ScrollTrigger.refresh() pro všechny (pozice sticky a pinů s finálním písmem)
 * Přepnutí breakpointu / reduced motion: matchMedia revertne vše (cleanupy efektů) a projde 1–5 znovu.
 * Klidný režim (calm.ts, <html data-motion="calm">) = reduced motion: podmínka motion je 'not all'. Při přepnutí
 * (událost 'motion:calm') se zapamatuje sekce nejblíž horní hraně okna, vše se revertne, projde znovu (1–5)
 * a po posledním refresh se stránka vrátí na tu sekci se stejným odstupem od horní hrany.
 * ?probe: window.__motion = { gsap, ScrollTrigger, inits, starts, timing } pro ověřovací nástroje (tools/probe-*.mjs);
 * inits[].ms = čas inicializace prvku (bez čekajícího layoutu, ten je v inits[].layout), timing = refresh / fonts.ready + refresh / Lenis v ms (tools/probe-cost.mjs).
 */
/**
 * Předání hlavního vlákna mezi efekty: scheduler.yield() (Chrome 129+, pokračování má přednost před jinými
 * úlohami), jinak setTimeout(0) (WebKit, Firefox). Každý efekt je tak vlastní krátká úloha → TBT.
 */
const yieldTask = (): Promise<void> => {
  const sch = (globalThis as unknown as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  return sch?.yield ? sch.yield() : new Promise((r) => setTimeout(r, 0));
};
type Pair = { effect: Effect; el: HTMLElement };
type ProbeInfo = {
  inits: { name: string; ok: boolean; i: number; ms: number; layout?: number }[];
  starts: { beforeFonts?: number[]; afterFonts?: number[] };
  timing: { refresh?: number; fontsRefresh?: number; lenis?: number; sync?: number; wall?: number };
};

export function initMotion() {
  const probe: ProbeInfo | null = new URLSearchParams(location.search).has('probe') ? { inits: [], starts: {}, timing: {} } : null;
  if (probe) Object.assign(window, { __motion: { gsap, ScrollTrigger, ...probe } });
  const starts = () => ScrollTrigger.getAll().map((t) => Math.round(t.start));

  // na finální font čekají jen efekty s needsFonts (SplitText měří znaky / slova); refresh po fontech pro všechny
  const fontsReady = document.fonts.ready;

  let mm: ReturnType<typeof gsap.matchMedia>;
  /** zavolá se po posledním refresh (po fonts.ready) aktuálního průchodu */
  let settled: (() => void) | null = null;
  const setup = () => {
    mm = gsap.matchMedia();
    mm.add({ motion: isCalm() ? 'not all' : MQ.motion, desktop: MQ.desktop, coarse: MQ.coarse }, (ctx) => {
      const c = ctx.conditions as Conditions;
      document.documentElement.classList.toggle('motion', c.motion);
      // na místě (window.__motion drží stejné pole a objekt)
      if (probe) { probe.inits.length = 0; delete probe.starts.beforeFonts; delete probe.starts.afterFonts; for (const k of Object.keys(probe.timing)) delete probe.timing[k as keyof ProbeInfo['timing']]; }
      const now = () => (probe ? performance.now() : 0);
      const t0 = now();

      // 1 + 2: dvojice (efekt, prvek) v pořadí DOM
      const pairs: Pair[] = REGISTRY
        .filter((e) => (!e.when.motion || c.motion) && (!e.when.desktop || c.desktop))
        .flatMap((effect) => [...document.querySelectorAll<HTMLElement>(effect.selector)].map((el) => ({ effect, el })));
      pairs.sort((a, b) => (a.el === b.el ? 0 : a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));

      const cleanups: Cleanup[] = [];
      let alive = true;
      /** inicializace jednoho prvku; ctx.add() ji zaregistruje do matchMedia kontextu i po await (revert při změně) */
      const initOne = ({ effect, el }: Pair) => ctx.add(() => {
        let ok = true;
        // ?probe: čekající layout (po předchozí úloze) dokončit předem, ať cena efektu neobsahuje cizí přepočet
        const tl0 = now();
        if (probe) void document.documentElement.offsetHeight;
        const ts = now();
        const cleanup = runEffect({
          name: effect.name,
          els: [el, ...(effect.related?.(el) ?? [])],
          run: () => effect.init(el, effect.params(el), c),
        });
        // runEffect při selhání vrací undefined a zapíše console.error; pro probe rozlišit podle data-motion-failed
        if (el.getAttribute('data-motion-failed') === effect.name) ok = false;
        cleanups.push(cleanup);
        probe?.inits.push({ name: effect.name, ok, i: pairs.findIndex((p) => p.el === el && p.effect === effect), ms: +(now() - ts).toFixed(2), layout: +(ts - tl0).toFixed(2) });
      });
      /** efekty v pořadí DOM, mezi nimi předání hlavního vlákna (každý efekt = vlastní krátká úloha, TBT) */
      const start = async (list: Pair[]) => {
        for (let i = 0; i < list.length; i++) {
          if (i > 0) { await yieldTask(); if (!alive) return false; }
          initOne(list[i]);
        }
        return alive;
      };
      const refresh = (key: 'refresh' | 'fontsRefresh') => ctx.add(() => {
        const tr = now();
        ScrollTrigger.refresh();
        if (probe) probe.timing[key] = +(now() - tr).toFixed(2);
      });

      // Lenis: globální vrstva (ne efekt prvku); desktopová šířka A přesný ukazatel (dotykový iPad ho nedostane)
      const tl = now();
      if (c.motion && c.desktop && !c.coarse) cleanups.push(runEffect({ name: 'lenis', run: () => initLenis({ anchorOffset: -headerH() }) }));
      if (probe) probe.timing.lenis = +(now() - tl).toFixed(2);

      (async () => {
        // 3 + 4: první efekt (hero) hned v této úloze, další každý ve své; refresh až po všech
        if (!(await start(pairs.filter((p) => !p.effect.needsFonts)))) return;
        await yieldTask();
        if (!alive) return;
        refresh('refresh');
        if (probe) {
          probe.timing.sync = +(probe.inits.reduce((a, i) => a + i.ms, 0) + (probe.timing.refresh ?? 0)).toFixed(2);
          probe.timing.wall = +(now() - t0).toFixed(2);
          probe.starts.beforeFonts = starts();
        }
        // 5: efekty s needsFonts + jeden refresh pro všechny
        await fontsReady;
        if (!alive) return;
        await yieldTask();
        if (!alive || !(await start(pairs.filter((p) => p.effect.needsFonts)))) return;
        await yieldTask();
        if (!alive) return;
        refresh('fontsRefresh');
        if (probe) probe.starts.afterFonts = starts();
        const done = settled;
        settled = null;
        done?.();
      })();

      return () => {
        alive = false;
        cleanups.forEach((fn) => fn && fn());
      };
    });
  };
  setup();

  // klidný režim: revert + nový průchod, návrat na sekci u horní hrany okna
  addEventListener('motion:calm', () => {
    const anchor = nearestSection();
    mm.revert();
    settled = () => {
      if (!anchor) return;
      const d = anchor.el.getBoundingClientRect().top - anchor.top;
      if (Math.abs(d) > 1) window.scrollTo(0, window.scrollY + d);
      ScrollTrigger.update();
    };
    setup();
  });
}

/** sekce (přímý potomek main) nejblíž horní hraně okna a její odstup od ní */
function nearestSection() {
  let best: { el: HTMLElement; top: number } | null = null;
  for (const child of document.querySelectorAll<HTMLElement>('main > *')) {
    // pin-spacer (obal GSAP pinu) revert odstraní z DOM → měřit sekci uvnitř
    const el = child.classList.contains('pin-spacer') ? (child.firstElementChild as HTMLElement) : child;
    const top = el.getBoundingClientRect().top;
    if (!best || Math.abs(top) < Math.abs(best.top)) best = { el, top };
  }
  return best;
}
