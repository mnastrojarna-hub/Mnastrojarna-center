/**
 * 3D okno velké sestavy na počítači bez grafické karty (vlna 27, P0). Pohyb i každá změna scény se kreslí hned vlastním rasterizérem
 * v pomocných vláknech (cad/w27cpu/raster.ts) do 2D plátna přes WebGL plátno. Když je klid, obraz se vyhladí a teprve potom se – mimo
 * a beze spěchu – udělá obraz WebGL a vymění se. WebGL se při otáčení vůbec nevolá.
 *
 * Scéna three.js zůstává jediným zdrojem: díly se čtou ze zástupných objektů (barva, vyzáření, matice), pomocná grafika ze skupin.
 */
import * as THREE from "three";
import { balance, CPU_LEVELS, CpuTuner, F_FLAT, F_OPEN, ROW, type CpuAsk, type CpuDone } from "@/cad/w27cpu/protocol";
import { cpuMoved, setCpuDrawing } from "@/cad/w27cpu/cpu-use";
import type { CpuExtra, CpuGeo, CpuMesh, CpuStats, CpuView } from "@/cad/w27cpu/raster";
import { noteBug, watched } from "@/cad/w28hlaseni/quiet";

export type CpuPart = { mesh: THREE.Mesh; edges: THREE.LineSegments };
/** jak dlouho smí jeden snímek porovnávat scénu [ms]; od kolika dílů dostává každé vlákno novou podobu ve vlastním snímku */
const SYNC_MS = 20;
const SEND_SPLIT = 4000;
/** vypínač pro porovnání a hledání chyb (konzole / zkoušky) */
const OFF_KEY = "mcad.cpu3d";
/** posuny čtyř vzorků uvnitř bodu */
const JIT = [[-0.125, -0.375], [0.375, -0.125], [-0.375, 0.125], [0.125, 0.375]];
/** kolik vláken: jedno jádro zůstane stránce */
export const cpuThreads = (cores: number) => Math.max(1, Math.min(3, cores - 1));

/** barvy ploch z barev vrcholů (vrcholy sousedních ploch jsou samostatné, stačí první vrchol trojúhelníku) */
export function facePaint(rgb: ArrayLike<number> | undefined, idx: Uint32Array): CpuMesh["paint"] {
  if (!rgb) return null;
  const colors: [number, number, number][] = [];
  const seen = new Map<string, number>();
  const of = new Uint16Array(idx.length / 3);
  for (let t = 0; t < of.length; t++) {
    const v = idx[t * 3] * 3;
    const key = `${rgb[v]},${rgb[v + 1]},${rgb[v + 2]}`;
    let k = seen.get(key);
    if (k === undefined) seen.set(key, (k = colors.push([rgb[v], rgb[v + 1], rgb[v + 2]]) - 1));
    of[t] = k;
  }
  return { colors, of };
}

export class CpuPaint {
  private ws: Worker[] = [];
  private cv: HTMLCanvasElement;
  private cx: CanvasRenderingContext2D;
  private geoIds = new Map<THREE.BufferGeometry, number>();
  private nextGeo = 1;
  private rows = new Float32Array(0);
  private geo = new Int32Array(0);
  private extraKey = "";
  private n = 0;
  private busy = 0;
  private sent: { fine: number; at: number; t: number; w: number; h: number; moving: boolean } | null = null;
  private cuts: number[] = [];
  private ms: number[] = [];
  private bufs: ArrayBuffer[][] = [];
  private got: (CpuDone | null)[] = [];
  private want: (() => CpuView) | null = null;
  private wantMoving = false;
  /** kolikátý vzorek vyhlazení je na řadě (0 = hrubý obraz v klidu ještě není) */
  private fineAt = -1;
  private view: CpuView | null = null;
  readonly tuner = new CpuTuner();
  /** doba posledního snímku od zadání po ukázání a obraz navíc */
  took = 0;
  frames = 0;
  shownAt = 0;
  stats: CpuStats = { parts: 0, hidden: 0, tris: 0, lines: 0 };
  /** obraz je vidět (jinak je vidět WebGL plátno) */
  on = false;
  dead = false;
  onFrame: ((ms: number, moving: boolean) => void) | null = null;

  static create(el: HTMLElement, gl: HTMLCanvasElement, software: boolean): CpuPaint | null {
    try {
      if (!software || typeof Worker === "undefined" || localStorage.getItem(OFF_KEY) === "off") return null;
    } catch (bug0) {
      noteBug(bug0, "cpu-paint.create");
      /* úložiště zakázané – kreslit se dá i tak */
    }
    try {
      return new CpuPaint(el, gl);
    } catch (bug0) {
      noteBug(bug0, "cpu-paint.create.2");
      return null;
    }
  }

  private constructor(private el: HTMLElement, private gl: HTMLCanvasElement) {
    this.cv = document.createElement("canvas");
    this.cv.setAttribute("data-cpu-view", "");
    this.cv.setAttribute("aria-hidden", "true");
    Object.assign(this.cv.style, { position: "absolute", left: "0", top: "0", width: "100%", height: "100%", pointerEvents: "none", display: "none" });
    const cx = this.cv.getContext("2d", { willReadFrequently: true });
    if (!cx) throw new Error("2d");
    this.cx = cx;
    gl.after(this.cv);
    const n = cpuThreads(navigator.hardwareConcurrency || 2);
    for (let i = 0; i < n; i++) {
      const w = watched(new Worker(new URL("../../../cad/w27cpu/raster.worker.ts", import.meta.url), { type: "module" }), "raster");
      w.onmessage = (e: MessageEvent<CpuDone>) => this.take(i, e.data);
      w.onerror = () => this.fail();
      this.ws.push(w);
      this.bufs.push([]);
    }
    this.ms = this.ws.map(() => 1);
  }
  /** vlákna nejdou spustit – zpět na WebGL */
  private fail() {
    this.dead = true;
    this.hide();
    for (const w of this.ws) w.terminate();
  }
  private all(a: CpuAsk) {
    for (const w of this.ws) w.postMessage(a);
  }

  // ── scéna ──
  private geoId(g: THREE.BufferGeometry, edges: THREE.BufferGeometry, lod: THREE.BufferGeometry | null): number {
    let id = this.geoIds.get(g);
    if (id === undefined) {
      this.geoIds.set(g, (id = this.nextGeo++));
      const m = (x: THREE.BufferGeometry): CpuMesh => {
        const pos = own(x.getAttribute("position").array as Float32Array);
        const n = x.getAttribute("normal")?.array;
        const nrm = new Int8Array(pos.length);
        if (n) for (let i = 0; i < nrm.length; i++) nrm[i] = Math.round(n[i] * 127);
        const ix = x.getIndex();
        const idx = ix ? (ix.array instanceof Uint32Array ? own(ix.array) : Uint32Array.from(ix.array)) : Uint32Array.from({ length: pos.length / 3 }, (_, i) => i);
        return { pos, nrm, idx, paint: facePaint(x.getAttribute("color")?.array, idx) };
      };
      const geo: CpuGeo = { ...m(g), lines: edges.getAttribute("position") ? own(edges.getAttribute("position").array as Float32Array) : null, lod: lod && !g.getAttribute("color") ? m(lod) : null };
      this.all({ t: "geo", id, geo });
    }
    return id;
  }
  /** rozdělané porovnání scény: od kterého dílu pokračovat, liší-li se něco, a kterému vláknu se právě posílá */
  private pass: { i: number; changed: boolean; send: number; of: readonly CpuPart[] | null } = { i: 0, changed: false, send: -1, of: null };
  /** porovnání přerušil pohyb kamery: začne znovu, díly se mezitím mohly změnit */
  restart(): void {
    this.pass.i = 0;
  }
  /** nová podoba sestavy je zatím jen v některých vláknech – snímek by byl složený ze dvou scén */
  get sending(): boolean {
    return this.pass.send >= 0;
  }
  /** pošle novou podobu dalšímu vláknu (každému zvlášť, ať okno nestojí na všech kopiích); true = mají ji všechna */
  private sendNext(): boolean {
    const w = this.ws[this.pass.send];
    w.postMessage({ t: "items", rows: this.rows, geo: this.geo } satisfies CpuAsk);
    if (++this.pass.send < this.ws.length) return false;
    this.pass.send = -1;
    const used = new Set(this.geo);
    const old = [...this.geoIds].filter(([, id]) => !used.has(id));
    if (old.length) {
      for (const [g] of old) this.geoIds.delete(g);
      this.all({ t: "drop", ids: old.map(([, id]) => id) });
    }
    return true;
  }
  /**
   * Díly ze zástupných objektů; pošle se jen změna. true = něco se změnilo, null = za `ms` se to nestihlo (VE28-02): vlákna mají dál
   * předchozí podobu a volající zavolá znovu v příštím snímku.
   */
  sync(parts: readonly CpuPart[], lodOf: (o: THREE.Mesh) => THREE.BufferGeometry | null, extras: THREE.Object3D[], ms = SYNC_MS): boolean | null {
    const { pass } = this;
    if (pass.send >= 0) {
      if (!this.sendNext()) return null;
      return this.syncExtras(extras, true);
    }
    if (pass.of !== parts) (pass.of = parts), (pass.i = 0); // scéna se vyměnila: nikdy nemíchat starou s novou
    const until = performance.now() + ms;
    const n = parts.length;
    const size = n * ROW;
    const fresh = this.rows.length !== size;
    if (fresh) {
      if (Math.abs(n - this.geo.length) > this.geo.length * 0.3) this.tuner.reset();
      this.rows = new Float32Array(size);
      this.geo = new Int32Array(n);
      pass.i = 0;
    }
    const { rows, geo } = this;
    let changed = fresh || pass.changed;
    /** zapíše jen rozdíl (volá se i při každém zvětšení kolečkem) */
    const put = (o: number, v: number) => {
      const f = Math.fround(v);
      if (rows[o] !== f) (rows[o] = f), (changed = true);
    };
    const put3 = (o: number, c: THREE.Color) => (put(o, c.r), put(o + 1, c.g), put(o + 2, c.b));
    for (let i = pass.i; i < n; i++) {
      if (i % 64 === 63 && performance.now() > until) {
        pass.i = i;
        pass.changed = changed;
        return null;
      }
      const { mesh, edges } = parts[i];
      const o = i * ROW;
      const m = mesh.material as THREE.MeshStandardMaterial;
      const l = edges.material as THREE.LineBasicMaterial;
      const id = this.geoIds.get(mesh.geometry) ?? this.geoId(mesh.geometry, edges.geometry, lodOf(mesh));
      let moved = fresh || geo[i] !== id;
      if (moved) (geo[i] = id), (changed = true);
      const e = mesh.matrix.elements;
      for (let k = 0; k < 16; k++) {
        const f = Math.fround(e[k]);
        if (rows[o + k] !== f) (rows[o + k] = f), (moved = changed = true);
      }
      if (moved) {
        if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
        sp.copy(mesh.geometry.boundingSphere!).applyMatrix4(mesh.matrix);
        rows.set([sp.center.x, sp.center.y, sp.center.z, sp.radius], o + 16);
      }
      if (m.visible && mesh.visible) put3(o + 20, m.color);
      else put(o + 20, -1);
      put(o + 23, m.transparent ? m.opacity : 1);
      if (m.emissive) put3(o + 24, m.emissive);
      if (edges.visible && l.opacity > 0) put3(o + 27, l.color);
      else put(o + 27, -1);
      put(o + 30, l.opacity);
      const cap = mesh.userData.capHex as string | undefined;
      if (cap) put3(o + 31, col.set(cap));
      else put(o + 31, -1);
      put(o + 34, (m.side === THREE.DoubleSide ? F_OPEN : 0) | ((m as unknown as THREE.MeshBasicMaterial).isMeshBasicMaterial ? F_FLAT : 0));
    }
    pass.i = 0;
    pass.changed = false;
    if (changed) {
      pass.send = 0;
      while (!this.sendNext()) if (n > SEND_SPLIT) return null;
    }
    return this.syncExtras(extras, changed);
  }
  private syncExtras(extras: THREE.Object3D[], changed: boolean): boolean {
    const [key, list] = readExtras(extras, this.extraKey);
    if (list) {
      this.extraKey = key;
      this.all({ t: "extras", list });
      changed = true;
    }
    return changed;
  }

  // ── snímky ──
  /** kamera nebo scéna se změnila; `view` se zavolá, až je volno, takže snímek má vždy nejnovější pohled */
  request(view: () => CpuView, moving: boolean) {
    this.want = view;
    this.wantMoving = moving;
    this.fineAt = -1;
    if (!this.busy) this.next();
  }
  /** v klidu: vyhladit poslední obraz (po vzorcích, kdykoli jde přerušit). true = hotovo */
  refine(): boolean {
    if (this.want || this.busy || this.sending) return false;
    if (this.fineAt >= JIT.length) return true;
    if (this.fineAt < 0) this.fineAt = 0;
    this.send(this.view!, false, this.fineAt);
    return false;
  }
  /** ukázaný obraz jako PNG (průhledné pozadí jako u WebGL) */
  shot(): string {
    return this.cv.toDataURL("image/png");
  }
  get idle(): boolean {
    return !this.want && !this.busy;
  }
  private next() {
    const f = this.want;
    if (!f || this.dead || this.sending) return; // zadání počká, až budou mít novou podobu všechna vlákna
    if (this.wantMoving) cpuMoved();
    this.want = null;
    this.send(f(), this.wantMoving, -1);
  }
  private send(v: CpuView, moving: boolean, fine: number) {
    this.view = v;
    // první obraz po změně v klidu (najetí myší, výběr) musí být hned, plné podrobnosti dodá vyhlazení
    const q = fine >= 0 ? { lod: 6, edge: 0, cull: 0, scale: 1 } : CPU_LEVELS[moving ? this.tuner.level : Math.min(this.tuner.level, 3)];
    const s = q.scale;
    const [w, h] = [Math.max(1, Math.round(v.w * s)), Math.max(8 * this.ws.length, Math.round(v.h * s))];
    const j = fine >= 0 ? JIT[fine] : [0, 0];
    const u: CpuView = { ...v, w, h, k: v.k * s, lod: q.lod, edge: q.edge, cull: q.cull, jx: j[0], jy: j[1] };
    if (fine <= 0 || this.cuts[this.ws.length] !== h) this.cuts = balance(this.cuts, this.ms, h); // mezi vzorky téhož obrazu se pruhy nemění (součet je ve vlákně)
    this.n++;
    this.busy = this.ws.length;
    this.got = this.ws.map(() => null);
    this.sent = { fine, at: fine, t: performance.now(), w, h, moving };
    this.ws.forEach((k, i) => {
      const buf = this.bufs[i].pop();
      k.postMessage({ t: "view", n: this.n, v: u, y0: this.cuts[i], y1: this.cuts[i + 1], at: Math.max(0, fine), of: fine >= 0 ? JIT.length : 1, ...(buf ? { buf } : {}) } satisfies CpuAsk, buf ? [buf] : []);
    });
  }
  private take(i: number, d: CpuDone) {
    if (d.n !== this.n || !this.sent) return;
    this.got[i] = d;
    this.ms[i] = d.ms;
    if (--this.busy) return;
    const s = this.sent;
    if (this.got.every((g) => g?.buf) && !(s.fine >= 0 && this.want)) {
      const { cv } = this;
      if (cv.width !== s.w || cv.height !== s.h) (cv.width = s.w), (cv.height = s.h);
      this.got.forEach((g, k) => {
        this.cx.putImageData(new ImageData(new Uint8ClampedArray(g!.buf!), s.w, g!.y1 - g!.y0), 0, g!.y0);
        this.bufs[k] = [g!.buf!];
      });
      this.show();
      this.took = performance.now() - s.t;
      this.frames++;
      this.shownAt = performance.now();
      this.stats = this.got.reduce<CpuStats>((a, g) => ({ parts: Math.max(a.parts, g!.stats.parts), hidden: Math.max(a.hidden, g!.stats.hidden), tris: Math.max(a.tris, g!.stats.tris), lines: Math.max(a.lines, g!.stats.lines) }), { parts: 0, hidden: 0, tris: 0, lines: 0 });
      // podle času kreslení, ne čekání ve frontě: méně podrobností zaneprázdněnému počítači nepomůže
      const drew = Math.max(...this.ms);
      if (s.moving) this.tuner.frame(drew);

      this.onFrame?.(this.took, s.moving);
    }
    // změna pohledu nebo scény během vzorku: vyhlazení začne znovu – pokračování by nový obraz smíchalo se starým, nebo ho nechalo vybledlý
    if (s.fine >= 0 && !this.want) this.fineAt = s.fine + 1;
    if (this.want) this.next();
  }

  private show() {
    if (this.on) return;
    this.on = true;
    setCpuDrawing(true);
    this.cv.style.display = "block";
    this.gl.style.opacity = "0"; // dál přijímá myš, jen není vidět
  }
  /** ukázat WebGL plátno */
  hide() {
    this.on = false;
    this.cv.style.display = "none";
    this.gl.style.opacity = "";
  }
  dispose() {
    for (const w of this.ws) w.terminate();
    this.hide();
    setCpuDrawing(false);
    this.cv.remove();
    this.dead = true;
  }
}
const col = new THREE.Color();
const sp = new THREE.Sphere();
/** pole, které je výřezem společné paměti (díly z cloudu), by se do vlákna poslalo i s celou pamětí */
const own = <A extends Float32Array | Uint32Array>(a: A): A => (a.byteLength === a.buffer.byteLength ? a : (a.slice() as A));

/** pohled kamery pro rasterizér; `light` = světlo nesené kamerou */
export function cpuView(cam: THREE.PerspectiveCamera | THREE.OrthographicCamera, light: THREE.Object3D, w: number, h: number, clip: THREE.Plane | null): CpuView {
  cam.updateMatrixWorld();
  light.updateMatrixWorld();
  const vp = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  const persp = !!(cam as THREE.PerspectiveCamera).isPerspectiveCamera;
  return {
    w,
    h,
    vp: vp.elements,
    eye: new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld).toArray(),
    fwd: cam.getWorldDirection(new THREE.Vector3()).toArray(),
    persp,
    k: (Math.abs(cam.projectionMatrix.elements[5]) * h) / 2,
    near: persp ? cam.near : 0,
    light: new THREE.Vector3().setFromMatrixPosition(light.matrixWorld).normalize().toArray(),
    lod: 0,
    edge: 0,
    cull: 0,
    clip: clip ? [clip.normal.x, clip.normal.y, clip.normal.z, clip.constant] : null,
  };
}

/** pomocná grafika (mřížka, osy, zvýraznění, kóty, skici, gizmo) jako čáry a trojúhelníky; beze změny vrací null */
function readExtras(roots: THREE.Object3D[], last: string): [string, CpuExtra[] | null] {
  const objs: { o: THREE.Mesh; m: THREE.MeshBasicMaterial }[] = [];
  let key = "";
  const walk = (o: THREE.Object3D) => {
    if (!o.visible) return;
    const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
    if (m && !Array.isArray(m) && m.visible && m.opacity > 0 && (o as THREE.Mesh).geometry) {
      o.updateWorldMatrix(true, false);
      objs.push({ o: o as THREE.Mesh, m });
      key += `${(o as THREE.Mesh).geometry.id}:${m.color?.getHex() ?? 0}:${m.opacity}:${m.depthTest ? 1 : 0}:${o.matrixWorld.elements.map((x) => +x.toPrecision(6)).join()};`;
    }
    for (const c of o.children) walk(c);
  };
  for (const r of roots) walk(r);
  if (key === last) return [key, null];
  objs.sort((a, b) => a.o.renderOrder - b.o.renderOrder);
  const v = new THREE.Vector3();
  const out: CpuExtra[] = [];
  for (const { o, m } of objs) {
    const g = o.geometry;
    const pos = (g.getAttribute("instanceStart") ?? g.getAttribute("position")) as THREE.BufferAttribute | undefined;
    if (!pos?.count) continue;
    const base = { c: (m.color ?? col.set(0)).toArray() as [number, number, number], a: m.transparent ? m.opacity : 1, depth: m.depthTest };
    const p: number[] = [];
    const put = (at: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number) => {
      v.fromBufferAttribute(at as THREE.BufferAttribute, i).applyMatrix4(o.matrixWorld);
      p.push(v.x, v.y, v.z);
    };
    const end = g.getAttribute("instanceEnd");
    const ix = g.getIndex();
    const total = ix ? ix.count : pos.count;
    const from = Math.min(total, g.drawRange.start);
    const to = Math.min(total, from + (g.drawRange.count === Infinity ? total : g.drawRange.count));
    const at = (i: number) => (ix ? ix.getX(i) : i);
    if (end) for (let i = 0; i < pos.count; i++) put(pos, i), put(end, i);
    else if ((o as unknown as THREE.Line).isLine) {
      const seg = (o as unknown as THREE.LineSegments).isLineSegments;
      for (let i = from; i + 1 < to; i += seg ? 2 : 1) put(pos, at(i)), put(pos, at(i + 1));
      if ((o as unknown as THREE.LineLoop).isLineLoop && to - from > 2) put(pos, at(to - 1)), put(pos, at(from));
    } else if (o.isMesh) for (let i = from; i < to; i++) put(pos, at(i));
    else continue;
    out.push({ kind: end || !o.isMesh ? "lines" : "tris", p: Float32Array.from(p), ...base });
  }
  return [key, out];
}
