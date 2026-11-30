import {
  ACESFilmicToneMapping,
  Color,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PMREMGenerator,
  PointLight,
  Scene,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
  MathUtils,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { MaterialPreset } from '../motion/schema';
import { getShape } from './shapes';
import type { ShapeSpec, Target } from './anchors';

/**
 * Three.js scéna 3D jádra. Běží ve workeru (worker.ts) na OffscreenCanvas, takže parse three.js, kontext,
 * kompilace shaderů, PMREM i výpočet tvarů neblokují hlavní vlákno. Stav (cíl kotvy, scroll, myš, velikost)
 * posílá index.ts zprávou 'state'.
 *
 * Tvary: registr shapes.ts, všechny ze stejné SphereGeometry (stejný počet vrcholů) → morph = lineární mix pozic.
 * Vlastní tvar webu se registruje v shapes.ts (počítá se tady ve workeru, registrace v jiném modulu by sem nedošla).
 * Materiály: předvolby CORE.materials (glass | chrome | matte | metal), barva = --core-color webu; mezi kotvami se
 * čísla i barvy světel prolínají. Ve scéně je JEDEN materiál jednoho typu: MeshPhysicalMaterial jen když některá
 * předvolba na stránce chce transmission nebo clearcoat (glass, chrome), jinak MeshStandardMaterial (matte, metal):
 * každý další program = překlad shaderů v GPU procesu, který v Lighthouse blokuje i hlavní vlákno stránky
 * (romp-solutions: TBT až 390 ms se dvěma typy materiálu a vlastními shadery). Funkce shaderu (transmission,
 * clearcoat) se určí jednou ze všech materiálů na stránce, aby se program během scrollu nepřekompiloval; na mobilu
 * se transmission nezapne vůbec (transmissionMobile, výchozí 0 → žádný transmission render target; sklo =
 * clearcoat + opacity + prostředí). Iridescence (CV) vyžaduje MeshPhysicalMaterial, proto ji předvolby nemají;
 * metal napodobí CV barevnými světly 0x6f8cff / 0xff8fd0.
 *
 * Kreslí se JEN PŘI ZMĚNĚ (nový stav, dojezd lerpu); bez samovolné rotace – otáčení je navázané na scroll,
 * myš jen na desktopu (posílá ji index.ts). Pauza při skrytém tabu. DPR max. 1.5 mobil / 2 desktop.
 */

export type SceneApi = { message: (m: Msg) => void };
type Init = { canvas: OffscreenCanvas; shapes: ShapeSpec[]; presets: MaterialPreset[]; color: string; poster: boolean };
type StateMsg = { type: 'state'; t: Target; yaw: number; mx: number; my: number; mobile: boolean; w: number; h: number; dpr: number; visible: boolean };
type Msg = StateMsg | { type: 'info'; id: number };

/** prstence koule (od pólu k pólu); poledníků je WIDTH_K× víc (obrys tvarů = poledníky, póly míří k divákovi) */
const SEGMENTS = { desktop: 140, mobile: 112 };
const WIDTH_K = 1.6;
/** zahuštění prstenců u rovníku (= hrany plochých tvarů): zeměpisná šířka φ' = φ_max · (|φ| / φ_max)^LAT_K */
const LAT_K = 1.5;
const DPR = { desktop: 2, mobile: 1.5 };
const LERP_PER_FRAME = 0.08; // při 60 fps; přes delta time: k = 1 − 0.92^(dt·60)
/** otáčení podle scrollu: rad na výšku okna; myš max. 0.5 / 0.3 rad */
const YAW_PER_SCREEN = 0.6;
/** pod tímto rozdílem je lerp „doma“ a smyčka se zastaví */
const EPS = 1e-4;

const raf: (cb: (t: number) => void) => number = typeof requestAnimationFrame === 'function'
  ? (cb) => requestAnimationFrame(cb)
  : (cb) => setTimeout(() => cb(performance.now()), 16) as unknown as number;
const caf = (id: number) => (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame(id) : clearTimeout(id));

/** Tvary k jedné hustotě sítě: počítají se, až jsou potřeba (ve workeru nevadí, že synchronně). */
class Shapes {
  private cache: (Float32Array | null)[];
  constructor(private base: Float32Array, private specs: ShapeSpec[]) { this.cache = specs.map(() => null); }
  need(k: number) {
    if (!this.cache[k]) {
      const out = new Float32Array(this.base.length);
      getShape(this.specs[k].name)(this.specs[k].params, this.base, out, 0, this.base.length);
      this.cache[k] = out;
    }
    return this.cache[k]!;
  }
  /** zbylé tvary po jednom v dalších taskách (aby byl další přechod hned po ruce) */
  warm() {
    const k = this.cache.findIndex((c) => !c);
    if (k >= 0) { this.need(k); setTimeout(() => this.warm(), 0); }
  }
}

export async function startScene(init: Init, post: (m: unknown) => void): Promise<SceneApi> {
  const { canvas, shapes, presets, poster } = init;
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !poster });
  renderer.toneMapping = ACESFilmicToneMapping;

  const scene = new Scene();
  const camera = new PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.set(0, 0, 8);

  let s: StateMsg | null = null;
  const white = new Color('#ffffff');
  const base = (() => { try { return new Color(init.color); } catch { return new Color('#ffffff'); } })();
  // funkce shaderu ze všech materiálů na stránce (bez přepínání programu za scrollu)
  const features = (mobile: boolean) => ({
    transmission: !mobile && presets.some((p) => p.transmission > 0),
    clearcoat: presets.some((p) => (mobile ? p.clearcoatMobile : p.clearcoat) > 0),
  });
  let feat = features(false);
  // typ materiálu jednou pro celou stránku (všechna zařízení): Physical jen když ho některá předvolba potřebuje
  const physical = presets.some((p) => p.transmission > 0 || p.transmissionMobile > 0 || p.clearcoat > 0 || p.clearcoatMobile > 0);
  const material: MeshStandardMaterial | MeshPhysicalMaterial = physical
    ? new MeshPhysicalMaterial({ color: 0xffffff, transparent: true })
    : new MeshStandardMaterial({ color: 0xffffff, transparent: true });
  const phys = material instanceof MeshPhysicalMaterial ? material : null;
  const colorOf = (hex: string) => { try { return new Color(hex); } catch { return new Color('#ffffff'); } };
  const lightColors = presets.map((p) => ({ key: colorOf(p.keyColor ?? '#ffffff'), fill: colorOf(p.fillColor ?? '#ffffff') }));
  const mesh = new Mesh(undefined, material);
  scene.add(mesh);

  const key = new PointLight(0xffffff, 40, 20);
  key.position.set(-4, 2, 4);
  const fill = new PointLight(0xffffff, 25, 20);
  fill.position.set(4, -2, 3);
  scene.add(key, fill);

  /** materiál pro prolnutí a → b (t 0..1); transmission jen desktop, se spodní mezí kvůli stabilnímu programu */
  function applyMaterial(a: number, b: number, t: number, opacity: number, mobile: boolean) {
    const A = presets[a] ?? presets[0], B = presets[b] ?? presets[0];
    const mix = (k: keyof MaterialPreset) => (A[k] as number) + ((B[k] as number) - (A[k] as number)) * t;
    material.roughness = mix('roughness');
    material.metalness = mix('metalness');
    material.envMapIntensity = mix('envMapIntensity');
    if (phys) {
      phys.ior = mix('ior');
      phys.thickness = mix('thickness');
      phys.transmission = feat.transmission ? Math.max(1e-4, mix('transmission')) : 0;
      phys.clearcoat = feat.clearcoat ? Math.max(1e-4, mobile ? mix('clearcoatMobile') : mix('clearcoat')) : 0;
      phys.clearcoatRoughness = 0.05;
    }
    material.opacity = opacity * (mobile ? mix('opacityMobile') : mix('opacity'));
    material.color.copy(white).lerp(base, mix('tint'));
    key.intensity = mix('keyLight');
    fill.intensity = mix('fillLight');
    const ca = lightColors[a] ?? lightColors[0], cb = lightColors[b] ?? lightColors[0];
    key.color.copy(ca.key).lerp(cb.key, t);
    fill.color.copy(ca.fill).lerp(cb.fill, t);
  }

  // geometrie podle zařízení (desktop 140 × 224, mobil 112 × 179 prstenců × poledníků); při změně breakpointu se přestaví
  let segments = 0;
  let job: Shapes | null = null;
  let shapeKey = '';
  function build(seg: number) {
    // póly UV koule na ose z (k divákovi a od něj), ne nahoře a dole: tvary se počítají ze SMĚRU vrcholu, takže
    // vypadají stejně, mění se jen rozložení vrcholů. Ploché tvary (rounded-box s malým d) mají póly uprostřed rovné
    // přední / zadní stěny (normály stejné) a po obvodu ~2× hustší síť; s póly na ose y se u horní a dolní hrany
    // sbíhaly dlouhé tenké trojúhelníky → zubaté pruhy ve stínování (web apecka-cv, telefon a monitor)
    const sphere = new SphereGeometry(1, Math.round(seg * WIDTH_K), seg);
    sphere.rotateX(Math.PI / 2);
    // prstence zahustit u rovníku (z ≈ 0 = obvod a hrany plochých tvarů), řidší u pólů (střed rovné stěny);
    // body zůstávají na jednotkové kouli, tvar koule se nemění
    const P = sphere.attributes.position.array as Float32Array;
    for (let i = 0; i < P.length; i += 3) {
      const z = Math.max(-1, Math.min(1, P[i + 2]));
      const phi = Math.asin(z), c = Math.cos(phi);
      const phi2 = Math.sign(phi) * (Math.PI / 2) * Math.pow(Math.abs(phi) / (Math.PI / 2), LAT_K);
      const k = c > 1e-6 ? Math.cos(phi2) / c : 0;
      P[i] *= k; P[i + 1] *= k; P[i + 2] = Math.sin(phi2);
    }
    // šev UV koule (zdvojené vrcholy na poledníku 0) a póly slepit: computeVertexNormals pak průměruje i přes šev,
    // jinak je na hraně tvaru vidět zub ve stínování
    sphere.deleteAttribute('normal');
    sphere.deleteAttribute('uv');
    const geo = mergeVertices(sphere);
    sphere.dispose();
    job = new Shapes(geo.attributes.position.array.slice() as Float32Array, shapes);
    mesh.geometry.dispose();
    mesh.geometry = geo;
    segments = seg;
    shapeKey = '';
  }

  /** tvar přímo podle scrollu; normály jen při změně */
  function setShape(a: number, b: number, t: number) {
    const k = `${segments}:${a}:${b}:${t.toFixed(3)}`;
    if (k === shapeKey) return false;
    shapeKey = k;
    const A = job!.need(a), B = job!.need(b);
    const pos = mesh.geometry.attributes.position;
    const P = pos.array as Float32Array;
    for (let i = 0; i < P.length; i++) P[i] = A[i] + (B[i] - A[i]) * t;
    pos.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
    mesh.geometry.computeBoundingSphere();
    return true;
  }

  // osvětlení prostředí (PMREM) – ve workeru, hlavní vlákno to nevidí
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, 0.04).texture;
  pmrem.dispose();
  room.dispose();

  let halfW = 1, halfH = 1, size = '';
  function resize(st: StateMsg) {
    const k = `${st.w}x${st.h}@${st.dpr}:${st.mobile}`;
    if (k === size) return;
    size = k;
    renderer.setPixelRatio(Math.min(st.dpr, st.mobile ? DPR.mobile : DPR.desktop));
    renderer.setSize(st.w, st.h, false);
    camera.aspect = st.w / st.h;
    camera.updateProjectionMatrix();
    halfH = Math.tan(MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
    halfW = halfH * camera.aspect;
  }

  let cur: { x: number; y: number; s: number; o: number; mx: number; my: number; yaw: number } | null = null;
  let last = -1;
  let loop = 0;
  let frames = 0;
  let compiled = false;

  function frame(now: number) {
    loop = 0;
    if (!s || !s.visible) return;
    const st = s;
    const dt = last < 0 ? 0 : Math.min(0.1, (now - last) / 1000);
    last = now;

    const f = features(st.mobile);
    if (f.transmission !== feat.transmission || f.clearcoat !== feat.clearcoat) feat = f; // jen změna breakpointu
    const seg = st.mobile ? SEGMENTS.mobile : SEGMENTS.desktop;
    if (seg !== segments) build(seg);
    resize(st);

    const t = st.t;
    // spin kotvy (0..1) = podíl otáčení se scrollem; ploché tvary stojí čelem (spin 0), jinak by se natočily hranou
    const goal = { x: t.x, y: t.y, s: t.s, o: t.o, mx: st.mx, my: st.my, yaw: st.yaw * YAW_PER_SCREEN * (t.spin ?? 1) };
    if (!cur) cur = { ...goal };
    const k = 1 - Math.pow(1 - LERP_PER_FRAME, dt * 60);
    let moving = false;
    for (const p of Object.keys(goal) as (keyof typeof goal)[]) {
      const d = goal[p] - cur[p];
      if (Math.abs(d) > EPS) { cur[p] += d * k; moving = true; } else cur[p] = goal[p];
    }

    const shapeChanged = setShape(t.shapeA, t.shapeB, t.morph);
    mesh.position.set(cur.x * halfW, cur.y * halfH, 0);
    mesh.scale.setScalar(cur.s);
    mesh.rotation.y = -0.45 + cur.yaw + cur.mx * 0.5;
    mesh.rotation.x = 0.15 + cur.my * 0.3;
    applyMaterial(t.matA, t.matB, t.mt, cur.o, st.mobile);

    // kreslit jen viditelný objekt; smyčka jede jen dokud se něco mění
    if (material.opacity > 0.002 || shapeChanged || frames === 0) {
      renderer.render(scene, camera);
      if (frames++ === 0) post({ type: 'frame' });
    }
    if (moving) loop = raf(frame);
  }
  const wake = () => { if (!loop && compiled && s?.visible) { last = performance.now(); loop = raf(frame); } };

  function info(id: number) {
    const P = mesh.geometry.attributes.position.array as Float32Array;
    let nan = false;
    for (let i = 0; i < P.length; i++) if (!Number.isFinite(P[i])) { nan = true; break; }
    const st = s!;
    const t = st.t;
    // promítnutý obdélník objektu: bounding sphere × scale → obrazovka (CSS px)
    const bs = mesh.geometry.boundingSphere!;
    const v = new Vector3().copy(bs.center).multiplyScalar(mesh.scale.x).add(mesh.position).project(camera);
    const r = bs.radius * mesh.scale.x;
    const dist = camera.position.z - mesh.position.z;
    const rPx = (r / (Math.tan(MathUtils.degToRad(camera.fov / 2)) * dist)) * (st.h / 2);
    const cx = (v.x + 1) / 2 * st.w, cy = (1 - v.y) / 2 * st.h;
    // skutečný obdélník siluety: všechny vrcholy přes matrixWorld → obrazovka (pro kontrolu překryvu textu, b6)
    mesh.updateMatrixWorld();
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < P.length; i += 3) {
      v.set(P[i], P[i + 1], P[i + 2]).applyMatrix4(mesh.matrixWorld).project(camera);
      const sx = (v.x + 1) / 2 * st.w, sy = (1 - v.y) / 2 * st.h;
      if (sx < x0) x0 = sx; if (sx > x1) x1 = sx; if (sy < y0) y0 = sy; if (sy > y1) y1 = sy;
    }
    post({ type: 'info', id, info: {
      frames, vertexCount: P.length / 3, nan, shapeA: t.shapeA, shapeB: t.shapeB, morph: +t.morph.toFixed(3),
      shapes: shapes.map((x) => x.name), mobile: st.mobile,
      dpr: renderer.getPixelRatio(), opacity: +material.opacity.toFixed(3), moving: !!loop, rotY: +mesh.rotation.y.toFixed(3),
      material: { type: material.type, roughness: +material.roughness.toFixed(3), metalness: +material.metalness.toFixed(3), transmission: phys ? phys.transmission : 0, clearcoat: phys ? +phys.clearcoat.toFixed(3) : 0, keyColor: '#' + key.color.getHexString(), fillColor: '#' + fill.color.getHexString() },
      textures: renderer.info.memory.textures, size: size, rect: { x: cx - rPx, y: cy - rPx, w: 2 * rPx, h: 2 * rPx }, box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 },
    } });
  }

  return {
    message(m) {
      if (m.type === 'info') { info(m.id); return; }
      const first = !s;
      s = m;
      if (!m.visible) { if (loop) caf(loop); loop = 0; return; }
      if (first) {
        // první stav: geometrie a tvary pro aktuální kotvu, kompilace bez blokování, pak první snímek
        feat = features(m.mobile);
        build(m.mobile ? SEGMENTS.mobile : SEGMENTS.desktop);
        resize(m);
        setShape(m.t.shapeA, m.t.shapeB, m.t.morph);
        applyMaterial(m.t.matA, m.t.matB, m.t.mt, m.t.o, m.mobile);
        renderer.compileAsync(scene, camera).then(() => { compiled = true; wake(); job?.warm(); });
        return;
      }
      wake();
    },
  };
}
