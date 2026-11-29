import * as fx from './effects';
import { frames, type FramesP } from './frameScrubber';
import { EFFECTS, type EffectSchema } from './schema';
import { readParams, clearCssVars, type Params } from './params';

/**
 * Registr efektů: schéma (schema.ts: atribut, parametry, kdy běží, needsFonts, dokumentace) + inicializace.
 * Efekt = { name, selector, needsFonts, when, params(el), init(el, params, mm) → cleanup, related }.
 * index.ts najde všechny prvky podle selektorů, seřadí je podle pozice v DOM (compareDocumentPosition)
 * a v tomto pořadí je inicializuje; každá inicializace je izolovaná (runEffect v isolate.ts).
 * Parametry: data-<efekt>-<param> podle schématu (params.ts: výchozí hodnoty, ořez + console.warn).
 *
 *  when.motion   běží jen bez reduced motion (false = i při reduced motion, např. stages = stav obsahu)
 *  when.desktop  běží jen na desktopu (≥ --bp-mobile); jinak prvek zůstane ve stavu bez JS
 */
export type Conditions = { motion: boolean; desktop: boolean; coarse: boolean };
export type Cleanup = void | (() => void);
export type Effect = {
  name: string;
  selector: string;
  needsFonts: boolean;
  when: { motion: boolean; desktop: boolean };
  params: (el: HTMLElement) => Params;
  init: (el: HTMLElement, params: Params, mm: Conditions) => Cleanup;
  /** prvky mimo el, které efekt mění (při selhání se vrátí do statického stavu spolu s el) */
  related?: (el: HTMLElement) => HTMLElement[];
};

type Impl<P> = {
  init: (el: HTMLElement, p: P, mm: Conditions) => Cleanup;
  related?: (el: HTMLElement) => HTMLElement[];
  /** kontrola kombinace parametrů (vrací text varování, nebo null) */
  check?: (p: P) => string | null;
};

const IMPL: Record<string, Impl<never>> = {
  intro: impl<fx.IntroP>({ init: (el, p) => fx.intro(el, p), related: () => [...document.querySelectorAll<HTMLElement>('[data-intro-fade], [data-intro-rise]')] }),
  'hero-zoom': impl<fx.HeroZoomP>({ init: fx.heroZoom }),
  'depth-scenes': impl<fx.DepthScenesP>({ init: fx.depthScenes }),
  tunnel: impl<fx.TunnelP>({ init: fx.tunnel }),
  assemble: impl<fx.AssembleP>({ init: fx.assemble }),
  'scrub-words': impl<fx.ScrubWordsP>({ init: (el, p) => fx.scrubWords(el, p) }),
  horizontal: impl<fx.HorizontalP>({ init: (el, p) => fx.horizontal(el, p) }),
  stages: impl<Record<string, never>>({ init: (el) => fx.stages(el) }),
  rule: impl<fx.RuleP>({ init: (el, p) => fx.rule(el, p) }),
  reveal: impl<fx.RevealP>({ init: (el) => fx.reveal(el) }),
  'blur-in': impl<fx.RevealP>({ init: (el) => fx.blurIn(el) }),
  stack: impl<fx.StackP>({ init: fx.stack }),
  marquee: impl<fx.MarqueeP>({ init: (el, p, mm) => fx.marquee(el, p, mm) }),
  speed: impl<fx.SpeedP>({ init: (el, p) => fx.speed(el, p) }),
  'speed-inner': impl<fx.SpeedInnerP>({
    init: (el, p) => fx.speedInner(el, p),
    check: (p) => {
      const margin = ((p.scale - 1) / 2) * 100 - p.y;
      return margin < 1 ? `rezerva obrázku na hraně ${margin.toFixed(1)} % výšky (< 1 %: (scale − 1) / 2 − y); hrozí mezera` : null;
    },
  }),
  frames: impl<FramesP>({ init: frames }),
};
function impl<P>(i: Impl<P>) {
  return i as unknown as Impl<never>;
}

function build(schema: EffectSchema): Effect {
  const i = IMPL[schema.name] as unknown as Impl<Params>;
  if (!i) throw new Error(`registry: efekt ${schema.name} nemá implementaci`);
  return {
    name: schema.name,
    selector: `[${schema.attr}]`,
    needsFonts: schema.needsFonts,
    when: schema.when,
    params: (el) => {
      const p = readParams(el, schema);
      const w = i.check?.(p);
      if (w) console.warn(`[motion] ${schema.name}: ${w}`);
      return p;
    },
    init: (el, p, mm) => {
      const cleanup = i.init(el, p, mm);
      return () => {
        if (cleanup) cleanup();
        clearCssVars(el, schema);
      };
    },
    related: i.related,
  };
}

export const REGISTRY: Effect[] = EFFECTS.map(build);
