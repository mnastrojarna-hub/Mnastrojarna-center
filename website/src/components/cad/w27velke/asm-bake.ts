/**
 * Předpočítané polohy vrcholů velké sestavy (vlna 27) pro spojenou geometrii (asm-pack.ts). Dávka (asm-batch.ts) si pro každý vrchol čte
 * z textur číslo výskytu, matici dílu a barvu – karta to nepozná, procesor na tom strávil třetinu snímku. Když sestava chvíli
 * stojí, spočítají se vrcholy rovnou v místě dílu; matice odpadne a zbude jedno čtení barvy. Trojúhelníky se přerovnají tak, aby
 * sousední sdílely už spočítané vrcholy, a čáry hran dostanou společné koncové body.
 *
 * Nic se nevynechává: stejné trojúhelníky, čáry, normály, barvy i rozlišení. Kreslí se dál po dílech (ořez, řazení, skrytí).
 */
import * as THREE from "three";

export type BakePart = { geo: THREE.BufferGeometry; lod: THREE.BufferGeometry | null; matrix: THREE.Matrix4; id: number };
/** rozsahy dílu v předpočítané geometrii (bajty / počet), plná a hrubší síť */
export type BakeRange = { start: Int32Array; count: Int32Array; lStart: Int32Array; lCount: Int32Array };

/** nad tolik vrcholů všech výskytů by paměť stála víc, než kolik kreslení ušetří */
export const BAKE_MAX_V = 1_500_000;

/**
 * Pořadí trojúhelníků pro mezipaměť spočítaných vrcholů (Sander, Nehab, Barczak: Fast Triangle Reordering, 2007): postupuje se
 * po vějířích kolem vrcholů, které jsou v mezipaměti ještě čerstvé.
 */
export function cacheOrder(index: ArrayLike<number>, nV: number, cache = 24): Uint32Array {
  const nT = Math.floor(index.length / 3);
  const live = new Uint32Array(nV);
  for (let i = 0; i < nT * 3; i++) live[index[i]]++;
  const at = new Uint32Array(nV + 1);
  for (let v = 0; v < nV; v++) at[v + 1] = at[v] + live[v];
  const adj = new Uint32Array(nT * 3);
  const fill = at.slice(0, nV);
  for (let i = 0; i < nT * 3; i++) adj[fill[index[i]]++] = Math.floor(i / 3);
  const stamp = new Uint32Array(nV);
  const done = new Uint8Array(nT);
  const out = new Uint32Array(nT * 3);
  const dead: number[] = [];
  let time = cache + 1;
  let cursor = 0;
  let n = 0;
  let f = nT ? index[0] : -1;
  while (f >= 0) {
    const ring: number[] = [];
    for (let k = at[f]; k < at[f + 1]; k++) {
      const t = adj[k];
      if (done[t]) continue;
      done[t] = 1;
      for (let j = 0; j < 3; j++) {
        const v = index[t * 3 + j];
        out[n++] = v;
        dead.push(v);
        ring.push(v);
        live[v]--;
        if (time - stamp[v] > cache) stamp[v] = time++;
      }
    }
    let best = -1;
    let pri = -1;
    for (const v of ring) {
      if (!live[v]) continue;
      const p = time - stamp[v] + 2 * live[v] <= cache ? time - stamp[v] : 0;
      if (p > pri) (pri = p), (best = v);
    }
    while (best < 0 && dead.length) {
      const v = dead.pop()!;
      if (live[v]) best = v;
    }
    while (best < 0 && cursor < nV) {
      if (live[cursor]) best = cursor;
      cursor++;
    }
    f = best;
  }
  return out;
}

type Prep = { /** původní číslo vrcholu */ src: Uint32Array; index: Uint32Array };
/** vrcholy přečíslované podle prvního použití */
function byUse(order: ArrayLike<number>, nV: number): Prep {
  const map = new Int32Array(nV).fill(-1);
  const src: number[] = [];
  const index = new Uint32Array(order.length);
  for (let i = 0; i < order.length; i++) {
    const v = order[i];
    if (map[v] < 0) map[v] = src.push(v) - 1;
    index[i] = map[v];
  }
  return { src: Uint32Array.from(src), index };
}
/** úsečky (dvojice bodů): konec jedné = začátek další → společný vrchol */
function lineOrder(p: ArrayLike<number>, n: number): Prep {
  const src: number[] = [];
  const index = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const same = i >= 2 && i % 2 === 0 && p[i * 3] === p[i * 3 - 3] && p[i * 3 + 1] === p[i * 3 - 2] && p[i * 3 + 2] === p[i * 3 - 1];
    index[i] = same ? index[i - 1] : src.push(i) - 1;
  }
  return { src: Uint32Array.from(src), index };
}
/** `keep` = pořadí trojúhelníků nechat (průhledné díly: na pořadí závisí výsledná barva) */
const preps = [new WeakMap<THREE.BufferGeometry, Prep>(), new WeakMap<THREE.BufferGeometry, Prep>()];
function prep(g: THREE.BufferGeometry, keep: boolean): Prep {
  const store = preps[keep ? 1 : 0];
  let p = store.get(g);
  if (!p) {
    const pos = g.getAttribute("position");
    const ix = g.getIndex();
    p = ix ? byUse(keep ? ix.array : cacheOrder(ix.array, pos.count), pos.count) : lineOrder(pos.array, pos.count);
    store.set(g, p);
  }
  return p;
}

/** Předpočítaná geometrie jedné dávky; staví se po kouscích (`step`), ať okno nečeká. */
export class SlotBake {
  geo: THREE.BufferGeometry | null = null;
  readonly range: BakeRange;
  private at = 0;
  private v = 0;
  private i = 0;
  private pos: Float32Array;
  /** normály po 16 bitech a čtyřech složkách (třetina paměti ušetřena, chyba směru pod 0,002°) */
  private nor: Int16Array | null;
  private ids: Float32Array;
  private index: Uint32Array;

  /** kolik vrcholů by dávka měla (horní odhad bez společných bodů hran) */
  static vertices(parts: BakePart[]): number {
    return parts.reduce((n, p) => n + p.geo.getAttribute("position").count + (p.lod ? p.lod.getAttribute("position").count : 0), 0);
  }

  /** díly; po dokončení prázdné (geometrie skrytého dílu se tu nedrží v paměti) */
  parts: BakePart[];
  constructor(parts: BakePart[], private lines: boolean, private keep: boolean) {
    this.parts = parts;
    const n = parts.length;
    this.range = { start: new Int32Array(n), count: new Int32Array(n), lStart: new Int32Array(n), lCount: new Int32Array(n) };
    const nV = SlotBake.vertices(parts);
    const size = (g: THREE.BufferGeometry | null) => (g ? (g.getIndex()?.count ?? g.getAttribute("position").count) : 0);
    this.pos = new Float32Array(nV * 3);
    this.nor = lines ? null : new Int16Array(nV * 4);
    this.ids = new Float32Array(nV);
    this.index = new Uint32Array(parts.reduce((s, p) => s + size(p.geo) + size(p.lod), 0));
  }

  /** pokračuje nejdéle `ms`; true = hotovo */
  step(ms: number): boolean {
    if (this.geo) return true;
    const end = performance.now() + ms;
    const { parts, range } = this;
    // napřed plné sítě všech dílů, pak hrubší: sousední díly téže podrobnosti jsou jeden souvislý rozsah
    while (this.at < 2 * parts.length) {
      const low = this.at >= parts.length;
      const k = this.at++ % parts.length;
      const p = parts[k];
      (low ? range.lStart : range.start)[k] = this.i * 4;
      const g = low ? p.lod : p.geo;
      (low ? range.lCount : range.count)[k] = g ? this.add(g, p) : 0;
      if (performance.now() > end && this.at < 2 * parts.length) return false;
    }
    const g = new THREE.BufferGeometry();
    const put = (a: Float32Array | Int16Array, size: number, norm = false) => new THREE.BufferAttribute(a.length === this.v * size ? a : a.slice(0, this.v * size), size, norm);
    g.setAttribute("position", put(this.pos, 3));
    if (this.nor) g.setAttribute("normal", put(this.nor, 4, true));
    g.setAttribute("bakeId", put(this.ids, 1));
    g.setIndex(new THREE.BufferAttribute(this.index, 1));
    // vrcholy má po odeslání karta, stránka je podruhé držet nemusí
    for (const a of [...Object.values(g.attributes), g.getIndex()!] as THREE.BufferAttribute[]) a.onUpload(() => void (a.array = new (a.array.constructor as Float32ArrayConstructor)(0)));
    this.pos = this.ids = new Float32Array(0);
    this.nor = null;
    this.index = new Uint32Array(0);
    this.parts = [];
    this.geo = g;
    return true;
  }

  private add(g: THREE.BufferGeometry, p: BakePart): number {
    const { src, index } = prep(g, this.keep);
    const e = p.matrix.elements;
    const a = g.getAttribute("position").array;
    const base = this.v;
    for (let j = 0, o = base * 3; j < src.length; j++, o += 3) {
      const s = src[j] * 3;
      const [x, y, z] = [a[s], a[s + 1], a[s + 2]];
      this.pos[o] = e[0] * x + e[4] * y + e[8] * z + e[12];
      this.pos[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      this.pos[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    const nn = g.getAttribute("normal")?.array;
    if (this.nor && nn) {
      // stejně jako shader dávky: normála dělená druhou mocninou měřítka, pak otočená
      const q = [0, 4, 8].map((c) => 1 / (e[c] * e[c] + e[c + 1] * e[c + 1] + e[c + 2] * e[c + 2]));
      for (let j = 0, o = base * 4; j < src.length; j++, o += 4) {
        const s = src[j] * 3;
        const [x, y, z] = [nn[s] * q[0], nn[s + 1] * q[1], nn[s + 2] * q[2]];
        const [u, v, w] = [e[0] * x + e[4] * y + e[8] * z, e[1] * x + e[5] * y + e[9] * z, e[2] * x + e[6] * y + e[10] * z];
        const f = 32767 / (Math.hypot(u, v, w) || 1);
        this.nor[o] = Math.round(u * f);
        this.nor[o + 1] = Math.round(v * f);
        this.nor[o + 2] = Math.round(w * f);
      }
    }
    this.ids.fill(p.id, base, base + src.length);
    for (let j = 0; j < index.length; j++) this.index[this.i + j] = base + index[j];
    this.v += src.length;
    this.i += index.length;
    return index.length;
  }

  dispose() {
    this.geo?.dispose();
    this.geo = null;
  }
}

/** barvy vyzáření zvýrazněného dílu: 1 = vybraný, 2 = pod myší (stejné jako u dílu kresleného zvlášť – viewport.tsx) */
export const GLOW_HEX = [0x5a0d08, 0x6a4500];
const glsl = (hex: number) => `vec3( ${new THREE.Color(hex).toArray().map((x) => x.toFixed(6)).join(", ")} )`;

/**
 * materiál kreslící z předpočítaných vrcholů: bez matice dílu, barva podle čísla výskytu u vrcholu. Průhlednost v barvě nese i stav
 * dílu: záporná = skrytý, +2 = vybraný, +4 = pod myší.
 */
export function bakedShader<M extends THREE.Material>(m: M): M {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace("#include <batching_pars_vertex>", "attribute float bakeId;\nvarying vec3 vGlow;\n#include <batching_pars_vertex>")
      .replace("#include <batching_vertex>", "const mat4 batchingMatrix = mat4( 1.0 );")
      .replace("#include <color_vertex>", `vColor = getBatchingColor( bakeId );
float mnGlow = floor( max( vColor.a, 0.0 ) * 0.5 );
vColor.a -= 2.0 * mnGlow;
vGlow = mnGlow == 1.0 ? ${glsl(GLOW_HEX[0])} : mnGlow == 2.0 ? ${glsl(GLOW_HEX[1])} : vec3( 0.0 );`)
      .replace("#include <project_vertex>", "#include <project_vertex>\nif ( vColor.a < 0.0 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );");
    s.fragmentShader = "varying vec3 vGlow;\n" + s.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow;");
  };
  m.customProgramCacheKey = () => "mn-bake";
  return m;
}
