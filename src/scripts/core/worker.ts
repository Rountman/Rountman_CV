/**
 * Worker 3D jádra. Malý vstup bez three.js:
 *  1. 'caps': zkusí WebGL na OffscreenCanvas(1, 1) s failIfMajorPerformanceCaveat (v ?poster bez něj)
 *     a odmítne softwarový renderer (SwiftShader, llvmpipe, Microsoft Basic Render). Vytvoření prvního
 *     kontextu (start GPU procesu, stovky ms) tak blokuje jen worker, ne hlavní vlákno.
 *  2. 'init': teprve teď dynamický import scene.ts (chunk s three.js) a start scény na převzatém canvasu.
 * Když 'caps' neprojde, three.js se nestáhne a stránka nechá jen poster.
 */
import type { SceneApi } from './scene';

// typy workeru lokálně: /// <reference lib="webworker" /> by přepsal typy window pro celý projekt (astro check)
const post = (m: unknown) => (self as unknown as { postMessage: (m: unknown) => void }).postMessage(m);
let scene: SceneApi | null = null;
type SceneMsg = Parameters<SceneApi['message']>[0];
const queue: SceneMsg[] = [];

function caps(poster: boolean): { ok: boolean; reason?: string } {
  try {
    if (typeof OffscreenCanvas === 'undefined') return { ok: false, reason: 'no-offscreen' };
    const c = new OffscreenCanvas(1, 1);
    const opts = { failIfMajorPerformanceCaveat: !poster };
    const gl = (c.getContext('webgl2', opts) || c.getContext('webgl', opts)) as WebGLRenderingContext | null;
    if (!gl) return { ok: false, reason: 'no-webgl' };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (!poster && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer)) return { ok: false, reason: 'software' };
    return { ok: true };
  } catch {
    return { ok: false, reason: 'no-webgl' };
  }
}

self.onmessage = async (e: MessageEvent) => {
  const m = e.data;
  if (m.type === 'caps') { post({ type: 'caps', ...caps(m.poster) }); return; }
  if (m.type === 'init') {
    try {
      const { startScene } = await import('./scene');
      scene = await startScene(m, post);
      for (const q of queue.splice(0)) scene.message(q);
    } catch (err) {
      post({ type: 'error', message: String((err as Error)?.message ?? err) });
    }
    return;
  }
  if (scene) scene.message(m);
  else {
    // ze stavů stačí poslední
    if (m.type === 'state') { const i = queue.findIndex((q) => (q as { type: string }).type === 'state'); if (i >= 0) queue.splice(i, 1); }
    queue.push(m);
  }
};
