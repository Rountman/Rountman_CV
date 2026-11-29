import { ScrollTrigger } from '../motion/core';
import { createAnchors, AnchorError, type Target } from './anchors';
import { CORE, type MaterialPreset } from '../motion/schema';
import { MQ } from '../bp';
import { isCalm } from '../calm';

/**
 * 3D jádro: jeden 3D objekt za obsahem, řízený kotvami data-core (anchors.ts, EFFECTS.md → core).
 * Tento modul je lehký (bez three.js): kotvy a validace, rozhodnutí poster / 3D, posílání stavu do workeru.
 * Markup dává komponenta CoreStage.astro:
 *
 *  <canvas data-core-canvas data-core-material="glass">   fixed canvas za obsahem (aria-hidden), zpočátku opacity 0
 *  <div data-core-poster> <picture>…</picture> </div>       poster 1. kotvy (tools/render-core-poster.mjs), v heru
 *  [data-core-fallback]                                    CSS koule, když poster chybí
 *
 * Jen poster (three.js se nestáhne): reduced motion, klidný režim (calm.ts), Save-Data, ?nogl, prohlížeč bez Worker / OffscreenCanvas,
 * WebGL nedostupné nebo softwarové (zjistí worker.ts ještě před importem three.js), neplatný JSON kotev.
 * Jinak: po LCP (PerformanceObserver) + requestIdleCallback (timeout 2000 ms) – nebo dřív, když uživatel
 * začne scrollovat a první kotva je do 1 obrazovky – se spustí worker, převezme canvas (transferControlToOffscreen)
 * a celá scéna (three.js, kompilace, PMREM, tvary) běží mimo hlavní vlákno. Po prvním snímku workeru třída
 * core-live: canvas opacity 0 → 1 a poster 1 → 0 za 400 ms.
 * Hlavní vlákno posílá jen cíl kotvy pro aktuální scroll (max. 1× za snímek, jen při změně).
 * Klidný režim / reduced motion za běhu: zapnutí = worker pryč, jen poster; vypnutí = nový canvas (převzetí do
 * OffscreenCanvas je jednosměrné, starý canvas už kreslit nejde) a 3D naběhne znovu.
 *
 * ?probe: window.__core = { homes(), info() (Promise), state } pro tools/probe-core.mjs
 * ?poster: režim pro render posteru (třída core-poster-mode, bez čekání na LCP, povolené softwarové WebGL)
 */

/** Sdílený stav (pro probe). */
export type CoreState = {
  mobile: boolean;
  reduce: boolean;
  target: () => Target;
  live: boolean;
  /** důvod, proč běží jen poster (null = 3D běží nebo se načítá) */
  posterOnly: string | null;
};

type FromWorker =
  | { type: 'caps'; ok: boolean; reason?: string }
  | { type: 'frame' }
  | { type: 'info'; id: number; info: unknown }
  | { type: 'error'; message: string };

const params = new URLSearchParams(location.search);

/** Save-Data (Chrome / Android): navigator.connection.saveData */
const saveData = () => !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
const canOffscreen = () => typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined'
  && 'transferControlToOffscreen' in HTMLCanvasElement.prototype;

/** po LCP (první záznam) → idle; bez LCP API (Safari < 26) po load + snímku. Pojistka 4 s. */
function afterLcp(fn: () => void) {
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    if ('requestIdleCallback' in window) requestIdleCallback(fn, { timeout: 2000 });
    else setTimeout(fn, 200);
  };
  if (PerformanceObserver.supportedEntryTypes?.includes('largest-contentful-paint')) {
    const po = new PerformanceObserver(() => { po.disconnect(); requestAnimationFrame(() => setTimeout(go, 0)); });
    po.observe({ type: 'largest-contentful-paint', buffered: true });
  } else if (document.readyState === 'complete') requestAnimationFrame(() => setTimeout(go, 0));
  else addEventListener('load', () => requestAnimationFrame(() => setTimeout(go, 0)), { once: true });
  setTimeout(go, 4000);
  return go;
}

export function initCore() {
  let canvas = document.querySelector<HTMLCanvasElement>('[data-core-canvas]')!;
  if (!canvas || !document.querySelector('[data-core]')) return;
  const root = document.documentElement;
  const probe = params.has('probe');
  const posterMode = params.has('poster');
  if (posterMode) root.classList.add('core-poster-mode');

  const mqMobile = matchMedia(MQ.mobile);
  const mqReduce = matchMedia(MQ.reduce);
  let anchors: ReturnType<typeof createAnchors> | null = null;
  const state: CoreState = {
    mobile: mqMobile.matches,
    reduce: mqReduce.matches,
    target: () => anchors!.target(posterMode ? 0 : window.scrollY, state.mobile),
    live: false,
    posterOnly: null,
  };
  const pending = new Map<number, (v: unknown) => void>();
  let worker: Worker | null = null;
  const core: Record<string, unknown> = { state, homes: () => anchors?.homes() ?? [] };
  if (probe || posterMode) Object.assign(window, { __core: core });

  /** jen poster: canvas pryč (bez JS a bez 3D zůstane poster, případně CSS koule) */
  const posterOnly = (reason: string) => {
    state.posterOnly = reason;
    worker?.terminate();
    worker = null;
    root.classList.remove('core-live');
    root.classList.add('no-gl');
  };

  try {
    anchors = createAnchors(canvas.dataset.coreMaterial || 'glass');
  } catch (e) {
    if (!(e instanceof AnchorError)) throw e;
    console.error(`[core] ${e.message} → jen poster, bez 3D`);
    posterOnly('anchors');
    return;
  }
  if (!anchors.count) return;
  const A = anchors;

  /** důvod, proč teď nesmí běžet 3D (null = smí) */
  const blockReason = () => (posterMode
    ? (!canOffscreen() ? 'no-offscreen' : null)
    : params.has('nogl') ? 'nogl' : state.reduce ? 'reduced-motion' : isCalm() ? 'calm' : saveData() ? 'save-data' : !canOffscreen() ? 'no-offscreen' : null);
  const initial = blockReason();
  if (initial) posterOnly(initial);

  // stav do workeru: max. 1× za snímek, jen při změně
  let mx = 0, my = 0;
  let raf = 0;
  let lastSent = '';
  const send = () => {
    raf = 0;
    if (!worker) return;
    const msg = {
      type: 'state',
      t: state.target(),
      yaw: posterMode ? 0 : window.scrollY / Math.max(1, window.innerHeight),
      mx, my,
      mobile: state.mobile,
      w: window.innerWidth,
      h: window.innerHeight,
      dpr: window.devicePixelRatio || 1,
      visible: !document.hidden,
    };
    const key = JSON.stringify(msg);
    if (key === lastSent) return;
    lastSent = key;
    worker.postMessage(msg);
  };
  const wake = () => { if (!raf) raf = requestAnimationFrame(send); };
  const remeasure = () => { A.measure(); wake(); };

  A.measure();
  addEventListener('resize', remeasure);
  ScrollTrigger.addEventListener('refresh', remeasure);
  document.fonts?.ready.then(remeasure);
  mqMobile.addEventListener('change', (e) => { state.mobile = e.matches; remeasure(); });

  let booted = false;
  /** po vypnutí klidného režimu / reduced motion: nový canvas a znovu 3D (když nic jiného nebrání) */
  const restart = () => {
    if (posterMode || (state.posterOnly !== 'calm' && state.posterOnly !== 'reduced-motion')) return;
    const why = blockReason();
    if (why) { state.posterOnly = why; return; }
    const fresh = canvas.cloneNode(false) as HTMLCanvasElement;
    canvas.replaceWith(fresh);
    canvas = fresh;
    state.posterOnly = null;
    state.live = false;
    booted = false;
    lastSent = '';
    root.classList.remove('no-gl');
    boot();
  };
  const block = (why: string) => { if (!state.posterOnly || state.posterOnly === 'calm' || state.posterOnly === 'reduced-motion') posterOnly(why); };
  mqReduce.addEventListener('change', (e) => { state.reduce = e.matches; if (e.matches) block('reduced-motion'); else restart(); });
  addEventListener('motion:calm', () => { if (isCalm()) block('calm'); else restart(); });

  const boot = () => {
    if (booted || state.posterOnly) return;
    booted = true;
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'core' });
    worker = w;
    w.onerror = (e) => { console.warn('[core] worker selhal → jen poster', e.message); posterOnly('worker-error'); };
    w.onmessage = (e: MessageEvent<FromWorker>) => {
      const m = e.data;
      if (m.type === 'caps') {
        if (!m.ok) { posterOnly(m.reason || 'no-webgl'); return; }
        const off = canvas.transferControlToOffscreen();
        const presets: MaterialPreset[] = A.materials.map((n) => CORE.materials[n] ?? CORE.materials.glass);
        const color = getComputedStyle(root).getPropertyValue('--core-color').trim() || '#ffffff';
        w.postMessage({ type: 'init', canvas: off, shapes: A.shapes, presets, color, poster: posterMode }, [off]);
        lastSent = '';
        send();
      } else if (m.type === 'frame') {
        state.live = true;
        root.classList.add('core-live');
        if (posterMode) Object.assign(core, { posterReady: true, pose: state.target() });
      } else if (m.type === 'info') {
        pending.get(m.id)?.(m.info);
        pending.delete(m.id);
      } else if (m.type === 'error') {
        console.warn('[core] scéna selhala → jen poster', m.message);
        posterOnly('scene-error');
      }
    };
    w.postMessage({ type: 'caps', poster: posterMode });
  };

  addEventListener('scroll', wake, { passive: true });
  addEventListener('pointermove', (e) => {
    if (state.mobile || !matchMedia('(pointer: fine)').matches) return;
    mx = e.clientX / window.innerWidth - 0.5;
    my = e.clientY / window.innerHeight - 0.5;
    wake();
  }, { passive: true });
  document.addEventListener('visibilitychange', wake);

  if (probe) {
    let id = 0;
    core.info = () => new Promise((resolve) => {
      if (!worker || !state.live) { resolve(null); return; }
      pending.set(++id, resolve);
      worker.postMessage({ type: 'info', id });
    });
  }

  if (posterMode) { boot(); return; }
  afterLcp(boot);
  // dřív: uživatel scrolluje a první kotva je do 1 obrazovky (rootMargin 100 %)
  const first = document.querySelector<HTMLElement>('[data-core]')!;
  let near = false;
  const io = new IntersectionObserver(([en]) => { near = en.isIntersecting; }, { rootMargin: '100% 0px' });
  io.observe(first);
  const onScroll = () => { if (near) { removeEventListener('scroll', onScroll); io.disconnect(); boot(); } };
  addEventListener('scroll', onScroll, { passive: true });
}
