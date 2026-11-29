// Analýza scroll webu: screenshoty podle scrollu, JS heuristiky, reduced motion, WebKit, Lighthouse.
// Náhrada za ruční screenshoty přes Playwright MCP, stejná metodika. Návod: tools/README.md
//
//   node tools/analyze.mjs <url> [volby]
//
// Výstup (výchozí):
//   screens/<domena>/metrics.json, sheet-<mod>.jpg   (kontaktní listy, do gitu)
//   screens/<domena>/quick.json, quick-sheet.jpg     (režim --quick)
//   screens/<domena>/lighthouse-mobile.json          (--lighthouse)
//   screens-raw/<domena>/<mod>/NNN.jpg               (jednotlivé snímky, v .gitignore)
import { chromium, webkit, devices } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const has = (k) => args.includes('--' + k);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d; };
const url = args.find((a) => /^https?:\/\//.test(a));
if (!url || has('help')) {
  console.log(readFileSync(join(here, 'README.md'), 'utf8'));
  process.exit(url ? 0 : 1);
}

const QUICK = has('quick');
const OUT = resolve(opt('out', join(here, '..', 'screens')));
const RAW = resolve(opt('raw', join(here, '..', 'screens-raw')));
const PAUSE = Number(opt('pause', QUICK ? 1000 : 1500));
const WAIT = Number(opt('wait', QUICK ? 3000 : 3000)); // čekání po načtení (preloadery)
const POINTS = (opt('points', QUICK ? '0,50,100' : '0,10,20,30,40,50,60,70,80,90,100')).split(',').map(Number);
const WHEEL_SCREENS = Number(opt('wheel-screens', 12)); // weby bez scrollbaru: celková dráha kolečka v obrazovkách
const REDUCED_POINTS = (opt('reduced-points', '0,20,40,60,80,100')).split(',').map(Number);
let MODES = (opt('modes', QUICK ? 'desktop,mobile' : 'desktop,mobile,reduced')).split(',');
if (has('webkit') && !MODES.includes('webkit-mobile')) MODES.push('webkit-mobile');
const [DW, DH] = opt('desktop', '1440x900').split('x').map(Number);
const MOBILE_DEVICE = opt('device', 'iPhone 13'); // UA, touch, isMobile; viewport přepisuje --mobile (výchozí 390x844)
const DISMISS = !has('no-dismiss');
const LIGHTHOUSE = has('lighthouse');
const LH_RUNS = Number(opt('lh-runs', 3)); // brána: mobil s GPU, medián ze 3 běhů
const LH_NOGPU_RUNS = Number(opt('lh-nogpu-runs', 1)); // informativní „slabé zařízení“ (bez GPU) → riziko R, ne brána
const LH_NO_SEO = has('no-seo'); // fixtures s noindex: SEO se do brány nepočítá
const LOAD_TIMEOUT = Number(opt('load-timeout', 45000));
const LABEL = opt('label', ''); // např. film → runs['desktop-film'], sheet-desktop-film.jpg, screens-raw/<domena>/desktop-film/
const host = new URL(url).hostname.replace(/^www\./, '');
const dir = join(OUT, host);
mkdirSync(dir, { recursive: true });

/** Režimy: engine, viewport, reduced motion. Mobil = emulace zařízení (UA, touch, DPR 2 kvůli velikosti snímků). */
const MODE_DEF = {
  desktop: { engine: 'chromium', ctx: () => ({ viewport: { width: DW, height: DH }, deviceScaleFactor: 1 }) },
  mobile: { engine: 'chromium', ctx: () => mobileCtx() },
  reduced: { engine: 'chromium', ctx: () => ({ viewport: { width: DW, height: DH }, deviceScaleFactor: 1, reducedMotion: 'reduce' }), points: () => REDUCED_POINTS },
  'reduced-mobile': { engine: 'chromium', ctx: () => ({ ...mobileCtx(), reducedMotion: 'reduce' }), points: () => REDUCED_POINTS },
  'webkit-mobile': { engine: 'webkit', ctx: () => mobileCtx() },
  'webkit-desktop': { engine: 'webkit', ctx: () => ({ viewport: { width: DW, height: DH }, deviceScaleFactor: 1 }) },
  // bez JS (Chromium): obsah musí být vidět bez skriptů (kontrola VISIBILITY, brána „bez JS“)
  nojs: { engine: 'chromium', ctx: () => ({ viewport: { width: DW, height: DH }, deviceScaleFactor: 1, javaScriptEnabled: false }), points: () => REDUCED_POINTS },
  'nojs-mobile': { engine: 'chromium', ctx: () => ({ ...mobileCtx(), javaScriptEnabled: false }), points: () => REDUCED_POINTS },
};
function mobileCtx() {
  const d = { ...devices[MOBILE_DEVICE] };
  delete d.defaultBrowserType; // engine určuje režim (mobile = Chromium, webkit-mobile = WebKit)
  // Playwright „iPhone 13“ má viewport 390×664 (odečtená lišta prohlížeče); zadání a playbook chtějí 390×844 → přepsat
  const [mw, mh] = opt('mobile', '390x844').split('x').map(Number);
  return { ...d, viewport: { width: mw, height: mh }, screen: { width: mw, height: mh }, deviceScaleFactor: 2 };
}

const SIGS = {
  gsap: /GreenSock|gsap\.config|_gsap|"gsap"/,
  ScrollTrigger: /ScrollTrigger/,
  SplitText: /SplitText/,
  ScrollSmoother: /ScrollSmoother\.create|smooth-wrapper/,
  Flip: /Flip\.getState/,
  lenis: /lenis-smooth|lenis-scrolling|"lenis"/,
  locomotive: /has-scroll-smooth|data-scroll-container|LocomotiveScroll/,
  three: /__THREE__|WebGLRenderer/,
  ogl: /\bOGL\b/,
  r3f: /@react-three|react-three-fiber/,
  pixi: /PIXI|pixi\.js/,
  barba: /@barba\/core|barba\.init|data-barba=/,
  swup: /\bswup\b/i,
  motion: /framer-motion|motion-dom/,
  lottie: /bodymovin|lottie-web|dotlottie/i, // Webflow ji má v bundlu vždy → rozhoduje lottieDom
  rive: /@rive-app|rive\.wasm/,
  spline: /@splinetool|splinecode/,
  unicorn: /unicornStudio|unicorn\.studio/i,
  theatre: /@theatre\/core/,
  cssScrollTimeline: /animation-timeline\s*:\s*(?:view|scroll|--)/,
  viewTransitions: /@view-transition\s*\{|view-transition-name\s*:/,
};

// zachytí typy kontextů canvasu (2d / webgl / webgl2) bez vedlejších efektů
const INIT = `(() => {
  const orig = HTMLCanvasElement.prototype.getContext;
  window.__ctx = {};
  HTMLCanvasElement.prototype.getContext = function (t, ...r) {
    const c = orig.call(this, t, ...r);
    if (c) { window.__ctx[t] = (window.__ctx[t] || 0) + 1; }
    return c;
  };
})();`;

/** Hlavní scroller: dokument, nebo největší vnitřní prvek s overflow (Locomotive v4, vlastní kontejnery). */
const FIND_SCROLLER = `(() => {
  const d = document.scrollingElement || document.documentElement;
  if (d.scrollHeight > innerHeight * 1.2) return null;
  let best = null, bestH = 0;
  for (const el of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(el);
    if (!/(auto|scroll)/.test(cs.overflowY)) continue;
    if (el.scrollHeight > el.clientHeight * 1.2 && el.clientHeight > innerHeight * 0.6 && el.scrollHeight > bestH) { best = el; bestH = el.scrollHeight; }
  }
  if (best) best.setAttribute('data-analyze-scroller', '');
  return best ? (best.id || best.className.toString().slice(0, 40) || best.tagName) : null;
})()`;

/**
 * Bez JS: veškerý text a obrázky v <main> musí být vidět (efektivní opacity > 0.05, visibility != hidden,
 * prvek má box). Vynechané (záměrně skryté): .visually-hidden, [aria-hidden="true"], [hidden], <dialog> bez open,
 * zavřené menu (cíl aria-controls ovládacího prvku s aria-expanded="false"). Vynechané kořeny se vypíšou.
 */
const VISIBILITY = () => {
  const main = document.querySelector('main') || document.body;
  const label = (el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).filter((c) => !c.startsWith('astro-')).slice(0, 2).join('.') : '');
  const RULES = [
    ['.visually-hidden', 'visually-hidden'], ['[aria-hidden="true"]', 'aria-hidden'], ['[hidden]', 'hidden'], ['dialog:not([open])', 'dialog bez open'],
  ];
  const skipped = [];
  const roots = new Set();
  for (const [sel, why] of RULES) for (const el of main.querySelectorAll(sel)) { roots.add(el); skipped.push({ el: label(el), why, text: (el.textContent || '').trim().slice(0, 40) }); }
  for (const b of document.querySelectorAll('[aria-expanded="false"][aria-controls]')) {
    const m = document.getElementById(b.getAttribute('aria-controls'));
    if (m && main.contains(m)) { roots.add(m); skipped.push({ el: label(m), why: 'zavřené menu (' + label(b) + ' aria-expanded=false)', text: (m.textContent || '').trim().slice(0, 40) }); }
  }
  const isSkipped = (el) => [...roots].some((r) => r.contains(el));
  const hidden = [];
  let checked = 0;
  for (const el of main.querySelectorAll('*')) {
    const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!text && el.tagName !== 'IMG') continue;
    if (isSkipped(el)) continue;
    checked++;
    let op = 1;
    for (let a = el; a && a !== document.documentElement; a = a.parentElement) op *= parseFloat(getComputedStyle(a).opacity);
    const vis = getComputedStyle(el).visibility;
    const box = el.getClientRects().length > 0;
    if (op < 0.05 || vis === 'hidden' || !box) hidden.push({ el: label(el), opacity: +op.toFixed(2), visibility: vis, box, text: (el.textContent || el.getAttribute('alt') || '').trim().slice(0, 40) });
  }
  return { checked, hidden, skipped };
};

/** CLS při scrollu: jen posuny bez nedávného vstupu (hadRecentInput = false); součet a největší okno relace (1 s / 5 s). */
const CLS_START = () => {
  // WebKit Layout Instability API nemá → null (neměřeno), ne falešná nula
  if (!PerformanceObserver.supportedEntryTypes?.includes('layout-shift')) { window.__clsScroll = null; return false; }
  const st = (window.__clsScroll = { sum: 0, n: 0, entries: [] });
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) {
        if (e.hadRecentInput) continue;
        st.sum += e.value; st.n++;
        st.entries.push({ v: e.value, t: e.startTime, src: (e.sources || []).slice(0, 3).map((x) => (x.node?.nodeName || '?') + (x.node?.className && typeof x.node.className === 'string' ? '.' + x.node.className.split(' ')[0] : '')) });
      }
    }).observe({ type: 'layout-shift' });
    return true;
  } catch { window.__clsScroll = null; return false; }
};
const CLS_READ = () => {
  const st = window.__clsScroll;
  if (!st) return null;
  let max = 0, cur = 0, first = -1, prev = -1;
  for (const e of st.entries) {
    if (prev < 0 || e.t - prev > 1000 || e.t - first > 5000) { cur = 0; first = e.t; }
    cur += e.v; prev = e.t; max = Math.max(max, cur);
  }
  return { sum: +st.sum.toFixed(4), maxWindow: +max.toFixed(4), shifts: st.n, top: [...st.entries].sort((a, b) => b.v - a.v).slice(0, 5).map((e) => ({ v: +e.v.toFixed(4), t: Math.round(e.t), src: e.src })) };
};

const MEASURE = () => {
  const vh = innerHeight, vw = innerWidth;
  const inner = document.querySelector('[data-analyze-scroller]');
  const H = inner ? inner.scrollHeight : document.documentElement.scrollHeight;
  const max = Math.max(1, H - vh);
  const sy = inner ? inner.scrollTop : scrollY;
  const html = document.documentElement;
  const pins = [...document.querySelectorAll('.pin-spacer')].filter((s) => !s.parentElement.closest('.pin-spacer')).map((s) => {
    const child = s.firstElementChild;
    const top = s.getBoundingClientRect().top + sy;
    const len = (s.offsetHeight - (child ? child.offsetHeight : 0)) / vh;
    return { startPct: +(100 * top / max).toFixed(1), screens: +len.toFixed(2), id: child?.id || child?.className?.toString().slice(0, 40) || '' };
  });
  const sticky = [];
  let n = 0;
  for (const el of document.querySelectorAll('body *')) {
    if (++n > 8000) break;
    const cs = getComputedStyle(el);
    if (cs.position === 'sticky' && el.parentElement) {
      const ph = el.parentElement.offsetHeight;
      if (ph > vh * 1.5) sticky.push({ startPct: +(100 * (el.parentElement.getBoundingClientRect().top + sy) / max).toFixed(1), screens: +((ph - el.offsetHeight) / vh).toFixed(2), cls: el.className?.toString().slice(0, 40) });
    }
  }
  const gen = document.querySelector('meta[name="generator"]')?.content || '';
  const attrScan = [...document.querySelectorAll('*')].slice(0, 400);
  const framework = [
    window.__NEXT_DATA__ || self.__next_f ? 'Next.js' : '',
    window.__NUXT__ || document.getElementById('__nuxt') ? 'Nuxt' : '',
    document.documentElement.dataset.wfSite || window.Webflow ? 'Webflow' : '',
    /framer/i.test(gen) || document.querySelector('[data-framer-name],#__framer-badge-container') ? 'Framer' : '',
    /astro/i.test(gen) || document.querySelector('astro-island,script[src*=".astro_astro_type_script"],link[href*="/_astro/"],script[src*="/_astro/"]') || attrScan.some((e) => [...e.attributes].some((a) => a.name.startsWith('data-astro-cid'))) ? 'Astro' : '',
    document.getElementById('___gatsby') ? 'Gatsby' : '',
    document.querySelector('[data-sveltekit-preload-data],[data-sveltekit-hydrate]') || attrScan.some((e) => /^svelte-/.test(e.className?.toString?.() || '')) ? 'Svelte' : '',
    /wordpress/i.test(gen) || document.querySelector('link[href*="wp-content"],script[src*="wp-content"]') ? 'WordPress' : '',
    /wix/i.test(gen) ? 'Wix' : '',
    /squarespace/i.test(gen) ? 'Squarespace' : '',
    document.querySelector('[data-v-app],#app[data-v-app]') ? 'Vue' : '',
  ].filter(Boolean);
  const fonts = [...document.fonts].filter((f) => f.status === 'loaded');
  return {
    vw, vh, scrollHeight: H, screens: +(H / vh).toFixed(2), innerScroller: !!inner,
    pins, pinCount: pins.length, pinScreens: +pins.reduce((a, p) => a + p.screens, 0).toFixed(2),
    sticky: sticky.slice(0, 12),
    gsapVersion: window.gsap?.version || null,
    smoothWrapper: !!document.querySelector('#smooth-wrapper,#smooth-content'),
    lenis: html.classList.contains('lenis') || !!window.lenis,
    locomotive: !!document.querySelector('[data-scroll-container]') || html.classList.contains('has-scroll-smooth'),
    three: window.__THREE__ || null,
    canvas: document.querySelectorAll('canvas').length,
    ctx: window.__ctx || {},
    video: document.querySelectorAll('video').length,
    lottieDom: document.querySelectorAll('[data-animation-type="lottie"],lottie-player,dotlottie-player,dotlottie-wc').length,
    framework, generator: gen,
    fontFaces: fonts.length, fontFamilies: [...new Set(fonts.map((f) => f.family.replace(/"/g, '')))],
    lang: html.lang, title: document.title.slice(0, 120),
    imgCount: document.images.length,
  };
};

const REJECT = /^(reject|decline|deny|refuse|opt out)( all)?( cookies)?$|^reject (&|and) enter$|^(use |allow |accept )?(only )?(strictly )?(necessary|essential)( cookies)?( only)?$|^no,? thanks$|^odmítnout( vše| všechny?)?( cookies)?$|^(pouze|jen) nezbytné( cookies)?$|^nepovolit$|^nesouhlasím$|^(alles )?weigeren$|^alleen noodzakelijke?( cookies)?$|^(tout )?refuser( tout)?$|^continuer sans accepter$|^rechazar( todo| todas)?$|^rifiuta( tutto| tutti)?$|^(alle )?ablehnen$|^nur notwendige( cookies)?$|^odbij( sve)?$/i;
const ACCEPT = /^(accept|allow|agree|i agree|i accept|got it|ok|okay|understood)( all)?( cookies)?$|^souhlasím$|^přijmout( vše| všechny?)?( cookies)?$|^povolit( vše| všechny?)?$|^rozumím$|^beru na vědomí$|^(alles |alle cookies )?(accepteren|toestaan)$|^akkoord$|^(tout )?accepter( tout)?$|^j'accepte$|^aceptar( todo| todas)?$|^accetta( tutto| tutti)?$|^(alle )?akzeptieren$|^prihvatam$|^prihvati( sve)?$/i;
const GATE = /^(enter|skip)( the)?( site| website| studio| experience| intro)?( without (sound|audio|music))?$|^(continue |explore )?without (sound|audio|music)$|^no sound$|^(start|begin|launch)( the)? experience$|^discover$|^explore$|^let'?s go$|^démarrer l'expérience$|^entrer$|^découvrir$|^click to (enter|start)$/i;

// brána i tam, kde se stránka pod ní posouvá: jen jednoznačné texty (obecné Discover / Explore by mohly být odkazy v menu)
const SOUNDLESS = /^(enter|continue|explore|start|go)?( the)?( site| experience)? ?(with silence|in silence|without (sound|audio|music)|no (sound|music|audio)|sound off|mute(d)?|silently)$/i;
const GATE_STRICT = /^(enter|skip)( the)?( site| website| studio| experience| intro)( without (sound|audio|music))?$|^(enter |continue |explore )?without (sound|audio|music)$|^(start|begin|launch)( the)? experience$|^démarrer l.?expérience$|^click to (enter|start)$/i;

/** Klikne na první viditelné tlačítko / odkaz, jehož celý text odpovídá vzoru. */
async function clickText(page, re) {
  for (const frame of page.frames()) {
    const h = await frame.evaluateHandle((src) => {
      const rx = new RegExp(src, 'i');
      for (const el of document.querySelectorAll('button, a, [role="button"], input[type="button"], input[type="submit"]')) {
        const t = (el.innerText || el.value || el.getAttribute('aria-label') || '').replace(/[^\p{L}\p{N}&,' ]+/gu, ' ').replace(/\s+/g, ' ').trim();
        if (!t || t.length > 40 || !rx.test(t)) continue;
        const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
        if (r.width > 4 && r.height > 4 && cs.visibility !== 'hidden' && cs.display !== 'none') return el;
      }
      return null;
    }, re.source).catch(() => null);
    const el = h?.asElement?.();
    if (el) { const label = await el.innerText().catch(() => ''); await el.click({ timeout: 2000 }).catch(() => el.evaluate((e) => e.click()).catch(() => {})); return label.trim().slice(0, 40) || 'klik'; }
  }
  return null;
}
/** Cookie lišta překrývá snímky: nejdřív odmítnout, pak potvrdit. Běžný krok návštěvníka, nic víc. */
async function dismissConsent(page) {
  const r = await clickText(page, REJECT);
  if (r) return 'odmítnuto: ' + r;
  if (!has('accept-cookies')) return null; // pravidlo: cookie lištu jen odmítnout nebo zavřít, nikdy nepotvrzovat
  const x = await clickText(page, ACCEPT);
  return x ? 'přijato: ' + x : null;
}

/** Úvodní / reklamní okna: Escape a viditelné zavírací tlačítko v dialogu nebo fixní vrstvě. Formuláře nevyplňuje, zvuk nezapíná, věkovou bránu nepotvrzuje. */
async function closeOverlays(page) {
  const done = [];
  await page.keyboard.press('Escape').catch(() => {});
  await page.waitForTimeout(300);
  for (let i = 0; i < 3; i++) {
    const h = await page.evaluateHandle(() => {
      const CLOSE = /^(×|✕|✖|╳|x|close|close (popup|modal|dialog|banner)|zavřít|zavrit|dismiss|no,? thanks|not now|maybe later|ne,? díky|fermer|cerrar|chiudi|schließen|sluiten)$/i;
      const ARIA = /close|zavřít|zavrit|dismiss|schließen|fermer|cerrar|chiudi|sluiten/i;
      const layer = (el) => { for (let a = el; a && a !== document.body; a = a.parentElement) { const cs = getComputedStyle(a); if (a.getAttribute('role') === 'dialog' || a.getAttribute('aria-modal') === 'true' || cs.position === 'fixed') return a; } return null; };
      for (const el of document.querySelectorAll('button, [role="button"], a, [aria-label]')) {
        const t = (el.innerText || '').trim(), al = el.getAttribute('aria-label') || el.getAttribute('title') || '';
        const cls = (String(el.className?.baseVal ?? el.className) + ' ' + el.id).toLowerCase();
        const byClass = !t && /(^|[\s_-])(close|zavrit|dismiss)([\s_-]|$)|btn-close|close-btn|modal-close|popup-close|icon-close/.test(cls);
        if (!(CLOSE.test(t) || (t.length <= 2 && ARIA.test(al)) || (!t && ARIA.test(al)) || byClass)) continue;
        if (el.closest('nav, header') && !el.closest('[role="dialog"], [aria-modal="true"]')) continue; // zavření menu ne
        const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
        if (r.width < 6 || r.height < 6 || cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) < 0.1) continue;
        if (!layer(el)) continue;
        return el;
      }
      return null;
    }).catch(() => null);
    const el = h?.asElement?.();
    if (!el) break;
    const label = ((await el.innerText().catch(() => '')) || (await el.getAttribute('aria-label').catch(() => '')) || 'zavřít').trim().slice(0, 30);
    await el.click({ timeout: 1500 }).catch(() => el.evaluate((e) => e.click()).catch(() => {}));
    done.push(label);
    await page.waitForTimeout(500);
  }
  return done;
}
/** Zakrývá obraz okno / lišta? Fixní vrstva s dialogovým charakterem přes ≥ 5 % plochy (piny GSAP, canvas a video pozadí se nepočítají). */
async function overlayCoverage(page) {
  return page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight, A = vw * vh;
    const NAME = /modal|popup|pop-up|overlay|cookie|consent|newsletter|gate|age-?verif|intro|preloader|loader|splash|lightbox|dialog|cmp|onetrust|didomi|cookiebot|usercentrics/i;
    let best = null;
    for (const el of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(el);
      if (cs.position !== 'fixed' || cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) < 0.15) continue;
      if (/^(CANVAS|VIDEO|IMG|PICTURE|SVG|HEADER|NAV)$/.test(el.tagName) || el.closest('.pin-spacer') || cs.pointerEvents === 'none') continue;
      const r = el.getBoundingClientRect();
      const w = Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0)), h = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
      const share = (w * h) / A;
      if (share < 0.05) continue;
      const id = (el.id + ' ' + el.className + ' ' + (el.getAttribute('role') || '') + ' ' + (el.getAttribute('aria-modal') || '')).toString();
      const dialog = NAME.test(id) || /dialog|true/.test((el.getAttribute('role') || '') + (el.getAttribute('aria-modal') || ''));
      if (!dialog || !(el.innerText || '').trim()) continue;
      if (!best || share > best.share) best = { share: +share.toFixed(2), what: id.trim().slice(0, 60), text: (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 80) };
    }
    return best;
  });
}
/** Kategorie přenesených dat pro rozpad váhy (video, obrázky, 3D, písma, JS…). */
function classify(u = '', mime = '', type = '') {
  let ext = '';
  try { ext = (new URL(u).pathname.match(/\.([a-z0-9]{1,5})$/i)?.[1] || '').toLowerCase(); } catch {}
  const m = String(mime).toLowerCase(), t = String(type).toLowerCase();
  if (/^(glb|gltf|ktx2|basis|drc|hdr|exr|obj|fbx|usdz|splat|ksplat|spz|sog|ply|bin|buf|draco|meshopt)$/.test(ext) || m.startsWith('model/')) return '3D';
  if (m.startsWith('video/') || /^(mp4|webm|mov|m4v|m3u8|ts|m4s)$/.test(ext)) return 'video';
  if (m.startsWith('audio/') || /^(mp3|ogg|wav|aac|m4a|opus)$/.test(ext)) return 'audio';
  if (t === 'media') return 'video';
  if (m.startsWith('image/') || t === 'image' || /^(jpe?g|png|webp|avif|gif|svg|ico)$/.test(ext)) return 'obrázky';
  if (t === 'font' || /^(woff2?|ttf|otf|eot)$/.test(ext) || m.includes('font')) return 'písma';
  if (ext === 'wasm' || m.includes('wasm')) return 'wasm';
  if (t === 'script' || m.includes('javascript') || /^(m?js)$/.test(ext)) return 'JS';
  if (t === 'stylesheet' || m.includes('css')) return 'CSS';
  if (t === 'document' || m.includes('html')) return 'HTML';
  if (m.includes('json') || ext === 'json' || ext === 'lottie' || ext === 'riv') return 'data (JSON/Lottie/Rive)';
  return 'ostatní';
}

/** Dá se stránka posunout nativně? (některé weby mají výšku, ale scroll je zamčený bránou) */
async function canScrollNatively(page) {
  return page.evaluate(async () => {
    const inner = document.querySelector('[data-analyze-scroller]');
    if (inner) return true;
    const y0 = scrollY;
    window.scrollTo(0, y0 + 400);
    await new Promise((r) => setTimeout(r, 250));
    const ok = Math.abs(scrollY - y0) > 80;
    window.scrollTo(0, y0);
    await new Promise((r) => setTimeout(r, 150));
    return ok;
  }).catch(() => true);
}

async function scrollToPct(page, pct, wheelState) {
  return page.evaluate(([p]) => {
    const inner = document.querySelector('[data-analyze-scroller]');
    if (inner) { inner.scrollTop = Math.round((inner.scrollHeight - inner.clientHeight) * p); return 'inner'; }
    const max = document.documentElement.scrollHeight - innerHeight;
    const y = Math.round(max * p);
    if (window.lenis?.scrollTo) window.lenis.scrollTo(y, { immediate: true, force: true });
    window.scrollTo(0, y);
    return 'window';
  }, [pct]);
}

function sheetHtml(items, cols, w) {
  const imgs = items.map(({ f, label }) => `<figure><img src="data:image/jpeg;base64,${readFileSync(f).toString('base64')}" style="width:${w}px"><figcaption>${label}</figcaption></figure>`).join('');
  return `<html><body style="margin:0;background:#222;font:12px sans-serif;color:#eee"><div style="display:grid;grid-template-columns:repeat(${cols},${w}px);gap:6px;padding:6px;align-items:start">${imgs}</div><style>figure{margin:0}figcaption{padding:2px 0}img{display:block;border:1px solid #444}</style></body></html>`;
}
async function makeSheet(browser, items, cols, w, out) {
  const p = await browser.newPage({ viewport: { width: cols * (w + 6) + 6, height: 400 } });
  await p.setContent(sheetHtml(items, cols, w));
  await p.screenshot({ path: out, fullPage: true, type: 'jpeg', quality: 70 });
  await p.close();
}

async function run(browser, mode) {
  const def = MODE_DEF[mode];
  const key = mode + (LABEL ? `-${LABEL}` : '');
  const engine = def.engine;
  // bez JS neběží v page.evaluate časovače ani callbacky observerů → jen synchronní měření (bez LCP a CLS)
  const NOJS = mode.startsWith('nojs');
  const context = await browser.newContext({ ...def.ctx(), locale: 'cs-CZ' });
  await context.addInitScript(INIT);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });

  // přenesená data: Chromium přes CDP (encodedDataLength), WebKit přes request.sizes()
  let bytes = 0, reqs = 0;
  const byType = {};
  const byCat = {};
  const reqList = [];
  const add = (t, n, u = '', mime = '') => {
    bytes += n; reqs++; byType[t] = (byType[t] || 0) + n;
    const c = classify(u, mime, t);
    byCat[c] = (byCat[c] || 0) + n;
    if (n > 5 * 1024 && reqList.length < 600) reqList.push({ u: u.slice(0, 160), c, kb: Math.round(n / 1024), t, m: String(mime).slice(0, 40) });
  };
  if (engine === 'chromium') {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    const types = {};
    const cdpUrls = new Set();
    cdp.on('Network.responseReceived', (e) => { cdpUrls.add(e.response.url); types[e.requestId] = { t: e.type, u: e.response.url, m: e.response.mimeType }; });
    cdp.on('Network.loadingFinished', (e) => { const x = types[e.requestId] || {}; add(x.t || 'Other', e.encodedDataLength, x.u, x.m); });
    // požadavky dedikovaných workerů (chunk 3D scény z core/worker.ts) CDP session stránky nevidí → doplnit
    // z Playwrightu ty, které CDP nezachytil (velikost = tělo + hlavičky odpovědi)
    page.on('requestfinished', (r) => setTimeout(async () => {
      if (cdpUrls.has(r.url())) return;
      try { const sz = await r.sizes(); const resp = await r.response(); add(r.resourceType(), sz.responseBodySize + sz.responseHeadersSize, r.url(), resp?.headers()['content-type'] || ''); } catch {}
    }, 500));
  } else {
    page.on('requestfinished', async (r) => { try { const s = await r.sizes(); const resp = await r.response(); add(r.resourceType(), s.responseBodySize + s.responseHeadersSize, r.url(), resp?.headers()['content-type'] || ''); } catch {} });
  }
  const bodies = [];
  if (mode === 'desktop') {
    page.on('response', async (r) => {
      const t = r.request().resourceType();
      if (t !== 'script' && t !== 'stylesheet' && t !== 'document') return;
      try { const b = await r.text(); if (b.length < 6e6) bodies.push({ url: r.url(), t, b }); } catch {}
    });
  }

  const t0 = Date.now();
  let status = null, loadError = null, consent = null, scroller = null;
  try {
    const resp = await page.goto(url, { waitUntil: 'load', timeout: LOAD_TIMEOUT });
    status = resp?.status() ?? null;
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  } catch (e) { loadError = String(e.message).split('\n')[0].slice(0, 200); }
  const loadMs = Date.now() - t0;
  await page.waitForTimeout(WAIT);
  let gate = null, closed = [], ageGate = false;
  if (DISMISS && !NOJS) {
    consent = await dismissConsent(page).catch(() => null);
    if (consent) await page.waitForTimeout(800);
    await page.evaluate(FIND_SCROLLER).catch(() => null);
    {
      gate = await clickText(page, SOUNDLESS).catch(() => null);
      if (!gate) gate = await clickText(page, (await canScrollNatively(page)) ? GATE_STRICT : GATE).catch(() => null);
      if (gate) { await page.waitForTimeout(5000); consent ??= await dismissConsent(page).catch(() => null); }
    }
    ageGate = await page.evaluate(() => /(are you|jste|êtes-vous|sind sie)[^.?]{0,30}(legal|plnolet|majeur|volljährig)|legal (drinking )?age|age verification|ověření věku|over 18|older than 18|18\+/i.test(document.body?.innerText?.slice(0, 4000) || '')).catch(() => false);
    if (!ageGate) closed = await closeOverlays(page).catch(() => []);
  }
  const bodyText = await page.evaluate(() => (document.title + ' ' + (document.body?.innerText || '')).slice(0, 3000)).catch(() => '');
  const blocked = /just a moment|attention required|verify you are human|checking your browser|access denied|cf-chl/i.test(bodyText) || status === 403;
  const bytesAtLoad = bytes;
  let lcp = null;
  if (!NOJS) try {
    lcp = await page.evaluate(() => new Promise((res) => {
      let v = null;
      try {
        new PerformanceObserver((l) => { const e = l.getEntries().at(-1); v = { ms: Math.round(e.startTime), el: (e.element?.tagName || '') + (e.element?.className ? '.' + String(e.element.className).slice(0, 30) : '') }; }).observe({ type: 'largest-contentful-paint', buffered: true });
      } catch {}
      setTimeout(() => res(v), 300);
    }));
  } catch {}
  scroller = await page.evaluate(FIND_SCROLLER).catch(() => null);
  // CLS při načtení (buffered) a od teď posuny během scrollu 0 → 100 %
  const clsLoad = NOJS ? null : await page.evaluate(() => new Promise((res) => {
    if (!PerformanceObserver.supportedEntryTypes?.includes('layout-shift')) { res(null); return; }
    let v = 0;
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) v += e.value; }).observe({ type: 'layout-shift', buffered: true }); } catch { res(null); return; }
    setTimeout(() => res(+v.toFixed(4)), 150);
  })).catch(() => null);
  const visibility = NOJS ? await page.evaluate(VISIBILITY).catch((e) => ({ error: String(e).slice(0, 200) })) : undefined;
  if (!NOJS) await page.evaluate(CLS_START).catch(() => false);

  const m0 = await page.evaluate(MEASURE).catch((e) => ({ error: String(e).slice(0, 200) }));
  const sub = join(RAW, host, key);
  rmSync(sub, { recursive: true, force: true }); // starý snímek nesmí zastoupit nepovedený nový
  mkdirSync(sub, { recursive: true });
  const shots = [];
  const canScroll = NOJS ? true : await canScrollNatively(page);
  const wheelMode = !canScroll && engine === 'chromium';
  const fatal = loadError && !/Timeout/i.test(loadError); // timeout „load“ = stránka bývá použitelná
  let wheeled = 0;
  const hashes = new Set();
  const covered = [];
  const points = def.points ? def.points() : POINTS;
  if (!blocked && !fatal) {
    for (const pt of points) {
      if (wheelMode) {
        const vp = page.viewportSize();
        await page.mouse.move(vp.width / 2, vp.height / 2).catch(() => {});
        const target = (WHEEL_SCREENS * vp.height * pt) / 100;
        while (wheeled < target - 1) {
          const d = Math.min(vp.height * 0.4, target - wheeled);
          await page.mouse.wheel(0, d).catch(() => {});
          wheeled += d;
          await page.waitForTimeout(140);
        }
      } else await scrollToPct(page, pt / 100).catch(() => {});
      await page.waitForTimeout(PAUSE);
      const f = join(sub, String(pt).padStart(3, '0') + '.jpg');
      await page.screenshot({ path: f, type: 'jpeg', quality: 60, timeout: 15000 }).catch(() => {});
      if (existsSync(f)) {
        const cov = await overlayCoverage(page).catch(() => null);
        if (cov) covered.push({ pt, ...cov });
        shots.push({ f, label: `${key} ${pt} %${wheelMode ? ' (kolečko)' : ''}${cov ? ' (zakryto)' : ''}` });
        hashes.add(createHash('md5').update(readFileSync(f)).digest('hex'));
      }
    }
  }
  const m1 = await page.evaluate(MEASURE).catch((e) => ({ error: String(e).slice(0, 200) }));
  const clsScroll = NOJS ? null : await page.evaluate(CLS_READ).catch(() => null);
  await context.close();

  let sigs = null;
  if (bodies.length) {
    sigs = {};
    for (const [k, re] of Object.entries(SIGS)) {
      const hit = bodies.filter((x) => re.test(x.b));
      if (hit.length) sigs[k] = hit.length;
    }
    const all = bodies.map((x) => x.b).join('\n');
    const tally = {};
    for (const x of bodies) {
      if (!/ScrollTrigger|GreenSock|_gsap/.test(x.b)) continue;
      for (const m of x.b.matchAll(/\.version\s*=\s*[`"'](3\.(\d+)\.\d+)[`"']|gsap@(3\.(\d+)\.\d+)/g)) {
        const v = m[1] || m[3];
        if (Number(m[2] || m[4]) <= 15) tally[v] = (tally[v] || 0) + 1;
      }
    }
    const best = Object.entries(tally).sort((p, q) => q[1] - p[1])[0];
    sigs.gsapVersionGuess = best && best[1] >= 2 ? best[0] : null; // jádro + pluginy hlásí stejnou verzi
    const tr = all.match(/REVISION\s*=\s*[`"'](\d{3})[`"']/) || all.match(/three@0\.(\d{3})/) || all.match(/[`"'](1[5-9]\d)[`"'][^]{0,200}?__THREE__/) || all.match(/__THREE__[^]{0,200}?[`"'](1[5-9]\d)[`"']/);
    sigs.threeRevisionGuess = tr ? tr[1] : null;
    sigs.scriptKB = Math.round(bodies.filter((x) => x.t === 'script').reduce((a, x) => a + x.b.length, 0) / 1024);
  }
  return {
    mode, engine: engine === 'webkit' ? 'WebKit (Playwright)' : 'Chromium (Playwright)',
    scrollMode: wheelMode ? 'wheel' : scroller ? 'inner' : 'window', distinctShots: hashes.size, shotsExpected: points.length,
    status, blocked, loadError, loadMs, lcp, consent, gate, scroller, errors: [...new Set(errors)].slice(0, 15),
    transferKB: { atLoad: Math.round(bytesAtLoad / 1024), afterScroll: Math.round(bytes / 1024), requests: reqs, byTypeKB: Object.fromEntries(Object.entries(byType).map(([k, v]) => [k, Math.round(v / 1024)])), byCategoryKB: Object.fromEntries(Object.entries(byCat).sort((p, q) => q[1] - p[1]).map(([k, v]) => [k, Math.round(v / 1024)])), largest: [...reqList].sort((p, q) => q.kb - p.kb).slice(0, 12), requests: reqList },
    overlays: { consent, gate, closed, ageGate, covered },
    cls: { load: clsLoad, scroll: clsScroll }, visibility,
    atLoad: m0, afterScroll: m1, sigs, shots,
  };
}

function lighthouse() {
  const chrome = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome'].find(existsSync);
  const rawDir = join(RAW, host, 'lighthouse' + (LABEL ? `-${LABEL}` : ''));
  mkdirSync(rawDir, { recursive: true });
  const FLAGS = {
    gpu: ['--headless=new', '--enable-gpu', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])],
    nogpu: ['--headless=new', '--disable-gpu'],
  };
  const one = (mode, i) => {
    const out = join(rawDir, `${mode}-${i}.json`);
    try {
      execFileSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['-y', 'lighthouse@13.6.0', url, '--quiet', `--chrome-flags="${FLAGS[mode].join(' ')}"`, '--output=json', `--output-path=${out}`, '--only-categories=performance,accessibility,best-practices,seo'],
        { env: { ...process.env, CHROME_PATH: chrome }, stdio: 'ignore', timeout: 180000, shell: process.platform === 'win32' });
      const r = JSON.parse(readFileSync(out, 'utf8'));
      const c = r.categories, au = r.audits;
      const sc = (k) => (c[k]?.score == null ? null : Math.round(c[k].score * 100));
      return { gpu: mode === 'gpu', perf: sc('performance'), a11y: sc('accessibility'), bp: sc('best-practices'), seo: sc('seo'),
        lcpMs: Math.round(au['largest-contentful-paint']?.numericValue ?? NaN), tbtMs: Math.round(au['total-blocking-time']?.numericValue ?? NaN),
        cls: +(au['cumulative-layout-shift']?.numericValue ?? NaN).toFixed(3), weightKB: Math.round((au['total-byte-weight']?.numericValue ?? NaN) / 1024), fetched: r.fetchTime, version: r.lighthouseVersion };
    } catch (e) { return { gpu: mode === 'gpu', error: String(e.message).split('\n')[0].slice(0, 160) }; }
  };
  const median = (runs) => {
    const ok = runs.filter((r) => !r.error);
    if (!ok.length) return null;
    const m = (k) => { const v = ok.map((r) => r[k]).filter((x) => x != null && !Number.isNaN(x)).sort((p, q) => p - q); return v.length ? v[(v.length - 1) >> 1] : null; };
    return { runs: ok.length, perf: m('perf'), a11y: m('a11y'), bp: m('bp'), seo: m('seo'), lcpMs: m('lcpMs'), tbtMs: m('tbtMs'), cls: m('cls'), weightKB: m('weightKB') };
  };
  const gpuRuns = [], nogpuRuns = [];
  for (let i = 1; i <= LH_RUNS; i++) gpuRuns.push(one('gpu', i));
  for (let i = 1; i <= LH_NOGPU_RUNS; i++) nogpuRuns.push(one('nogpu', i));
  const g = median(gpuRuns), n = median(nogpuRuns);
  const gate = g ? (g.perf >= 90 && g.a11y >= 95 && g.bp >= 95 && (LH_NO_SEO || g.seo >= 95) ? 'splněno' : 'nesplněno') : 'neměřeno';
  // body pro riziko R (kritérium slabe_zarizeni v config.json): ≥ 80 → 0, 60–79 → 1, < 60 → 2
  const weak = n ? (n.perf >= 80 ? 0 : n.perf >= 60 ? 1 : 2) : null;
  return { version: '13.6.0', form: 'mobile', url, seoInGate: !LH_NO_SEO, gate, gpu: { flags: FLAGS.gpu.join(' '), median: g, runs: gpuRuns }, nogpu: { flags: FLAGS.nogpu.join(' '), median: n, runs: nogpuRuns, riskPoints: weak } };
}

const result = { url, host, date: new Date().toISOString(), quick: QUICK, points: POINTS, pauseMs: PAUSE, runs: {} };
const browsers = {};
const GPU = !has('no-gpu');
const launchOpts = GPU ? { channel: 'chromium', args: ['--enable-gpu', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])] } : {};
const getBrowser = async (engine) => (browsers[engine] ??= await (engine === 'webkit' ? webkit.launch() : chromium.launch(launchOpts)));
const sheetItems = [];
const sheetJobs = [];
const MODE_TIMEOUT = Number(opt('mode-timeout', 150000)); // zaseknutý web (těžké WebGL) nesmí zablokovat celý běh
const withTimeout = (pr, ms, label) => Promise.race([pr, new Promise((_, rej) => setTimeout(() => rej(new Error(`${label}: časový limit ${ms / 1000} s`)), ms))]);
for (const mode of MODES) {
  if (!MODE_DEF[mode]) { console.log(`neznámý režim ${mode}`); continue; }
  const key = mode + (LABEL ? `-${LABEL}` : '');
  process.stdout.write(`[${host}] ${key}… `);
  try {
    const r = await withTimeout(run(await getBrowser(MODE_DEF[mode].engine), mode), MODE_TIMEOUT, mode);
    result.runs[key] = r;
    const mob = /mobile/.test(mode);
    if (r.shots.length && !QUICK) sheetJobs.push([r.shots, mob ? 6 : mode.startsWith('reduced') ? 3 : 4, mob ? 195 : 360, join(dir, `sheet-${key}.jpg`)]);
    if (QUICK) sheetItems.push(...r.shots.map((s) => ({ ...s, mob })));
    console.log(r.blocked ? `BLOKOVÁNO (status ${r.status})` : r.loadError ? `chyba načtení: ${r.loadError.slice(0, 80)}` : `ok (${r.afterScroll?.screens ?? '?'} obr., ${r.afterScroll?.pinCount ?? '?'} pinů, ${r.transferKB.afterScroll} KB)`);
  } catch (e) {
    result.runs[key] = { error: String(e.message).slice(0, 300) };
    console.log('chyba: ' + String(e.message).slice(0, 120));
  }
}
for (const b of Object.values(browsers)) await withTimeout(b.close(), 20000, 'close').catch(() => {});
const LH_KEY = 'lighthouse' + (LABEL ? `-${LABEL}` : ''); // fixture (--label pin) nepřepíše Lighthouse hlavní stránky
if (LIGHTHOUSE) { process.stdout.write(`[${host}] ${LH_KEY} mobil… `); result[LH_KEY] = lighthouse(); console.log(JSON.stringify(result[LH_KEY])); }
const file = join(dir, QUICK ? 'quick.json' : 'metrics.json');
saveResult();

// kontaktní listy až v čistém prohlížeči (prohlížeč po těžkém WebGL webu umí selhat při snímku); chyba listu nezničí metriky
if (QUICK && sheetItems.length) {
  sheetJobs.push(['quick', sheetItems]);
}
if (sheetJobs.length) {
  const sb = await chromium.launch();
  for (const job of sheetJobs) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        if (job[0] === 'quick') {
          const p = await sb.newPage({ viewport: { width: 1400, height: 300 } });
          const html = `<html><body style="margin:0;background:#222;font:11px sans-serif;color:#eee"><div style="display:flex;gap:6px;padding:6px;align-items:flex-start">${job[1].map(({ f, label, mob }) => `<figure style="margin:0"><img src="data:image/jpeg;base64,${readFileSync(f).toString('base64')}" style="display:block;width:${mob ? 105 : 300}px;border:1px solid #444"><figcaption>${label}</figcaption></figure>`).join('')}</div></body></html>`;
          await p.setContent(html);
          await p.screenshot({ path: join(dir, 'quick-sheet.jpg'), fullPage: true, type: 'jpeg', quality: 70, timeout: 20000 });
          await p.close();
        } else {
          await makeSheet(sb, ...job);
        }
        break;
      } catch (e) {
        console.log(`list (pokus ${attempt}) selhal: ${String(e.message).split('\n')[0].slice(0, 100)}`);
      }
    }
  }
  await sb.close();
}
console.log(`→ ${file}`);
process.exit(0);

/** Uloží metriky (cesty ke snímkům relativně). Sloučí s předchozím během: jiné režimy zůstanou, stejný režim se přepíše. */
function saveResult() {
  const out = structuredClone(result);
  for (const r of Object.values(out.runs)) if (r.shots) r.shots = r.shots.map((s) => s.f.replace(RAW, 'screens-raw').replace(/\\/g, '/'));
  if (existsSync(file) && !has('fresh')) {
    try {
      const prev = JSON.parse(readFileSync(file, 'utf8'));
      out.runs = { ...prev.runs, ...out.runs };
      for (const k of Object.keys(prev)) if (k.startsWith('lighthouse') && !out[k]) out[k] = prev[k];
      if (LABEL) { out.url = prev.url ?? out.url; out.date = prev.date ?? out.date; } // hlavní stránka zůstává v hlavičce
      out.history = [...(prev.history || [{ date: prev.date, modes: Object.keys(prev.runs || {}) }]), { date: out.date, modes: MODES }];
    } catch {}
  }
  writeFileSync(file, JSON.stringify(out, null, 2), 'utf8');
}
