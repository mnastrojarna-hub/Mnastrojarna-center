/**
 * Spojená geometrie velké sestavy (vlna 27): stovky dílů jedním kusem místo stovek kusů. `BatchedMesh` kreslí každý výskyt zvlášť;
 * ovladač (a hlavně prohlížeč bez rozšíření WEBGL_multi_draw) tím na slabém počítači stráví víc než samotným obrazem. Když sestava
 * chvíli stojí, spočítají se vrcholy všech výskytů jednoho druhu (tělesa / průhledná tělesa / hrany) rovnou v místě dílu do jednoho
 * pole a sousední díly se pak kreslí jedním rozsahem.
 *
 * Stavba je drahá, změny ne: skrytý, vybraný nebo smazaný díl jen zhasne ve své barvě (vrchol odejde mimo záběr), barva se přepíše,
 * a díl, který v balíku ještě není (posunutý, přidaný), kreslí zatím dávka (asm-batch.ts).
 */
import * as THREE from "three";
import { FULL, HIDDEN } from "@/cad/w26vykon/draw-levels";
import { SlotBake, type BakePart } from "./asm-bake";

export type PackKind = "faces:o" | "faces:t" | "edges";
type Internals = { _multiDrawStarts: Int32Array; _multiDrawCounts: Int32Array; _multiDrawCount: number; _multiDrawBytesPerElement: number; _visibilityChanged: boolean; _colorsTexture: THREE.DataTexture; _initColorsTexture(): void };

/**
 * Souvislé rozsahy `[od, do]` přes chtěné díly (`want`), nejvýš `max`: když jich je víc, spojí se přes nejlevnější mezery (`cost`
 * dílů v mezeře). Mezera s dílem, který se tu kreslit nesmí (`bar`), se nespojí nikdy.
 */
export function runs(n: number, want: (k: number) => boolean, bar: (k: number) => boolean, cost: ArrayLike<number>, max: number): [number, number][] {
  const out: [number, number][] = [];
  const gap: number[] = []; // cena mezery před úsekem
  let c = 0;
  for (let k = 0; k < n; k++) {
    if (!want(k)) {
      c += bar(k) ? Infinity : cost[k];
      continue;
    }
    if (out.length && c === 0) out[out.length - 1][1] = k;
    else out.push([k, k]), gap.push(out.length > 1 ? c : Infinity);
    c = 0;
  }
  if (out.length <= max) return out;
  const cheap = gap.map((g, i) => [g, i]).filter(([g]) => g < Infinity).sort((a, b) => a[0] - b[0]).slice(0, out.length - max);
  const join = new Set(cheap.map(([, i]) => i));
  const res: [number, number][] = [];
  out.forEach((r, i) => (join.has(i) ? (res[res.length - 1][1] = r[1]) : res.push(r)));
  return res;
}

/** díl v balíku: `src` = síť, ze které geometrie vznikla (geometrie skrytého dílu okno zahodí a pak založí znovu) */
export type PackPart = Omit<BakePart, "id"> & { src: object };
const nums = new WeakMap<object, number>();
let last = 0;
const hash = (p: PackPart) => {
  let n = nums.get(p.src);
  if (!n) nums.set(p.src, (n = ++last));
  const e = p.matrix.elements;
  return `${n}|${p.lod ? 1 : 0}|${e[12]}|${e[13]}|${e[14]}`;
};

/** Spojená geometrie jednoho druhu dílů. */
export class AsmPack {
  readonly bm: THREE.BatchedMesh;
  readonly count: number;
  private bi: Internals;
  private where = new Map<string, number[]>();
  /** průhlednost dílu; -1 = v sestavě teď není */
  private alpha: Float32Array;
  private lit: Uint8Array;
  /** zvýraznění: 1 = vybraný, 2 = pod myší */
  private glowing: Uint8Array;
  private at: { src: object; matrix: THREE.Matrix4 }[];
  private col: Float32Array;
  /** číslo dílu v poslední podobě sestavy, -1 = není */
  item: Int32Array;

  constructor(readonly kind: PackKind, private bake: SlotBake, parts: PackPart[], mat: THREE.Material, /** kolik dílů se do paměti nevešlo */ readonly left = 0) {
    const n = (this.count = parts.length);
    this.at = parts.map((p) => ({ src: p.src, matrix: p.matrix }));
    this.glowing = new Uint8Array(n);
    const lines = kind === "edges";
    this.bm = new THREE.BatchedMesh(n, 1, lines ? undefined : 3, mat);
    this.bm.geometry.dispose();
    this.bm.geometry = bake.geo!;
    this.bm.name = `asm-pack-${kind}`;
    this.bm.frustumCulled = false;
    this.bm.matrixAutoUpdate = false;
    this.bm.onBeforeRender = () => undefined;
    this.bm.visible = false;
    if (lines) Object.assign(this.bm, { isMesh: false, isLine: true, isLineSegments: true }); // jako v asm-batch.ts
    this.bi = this.bm as unknown as Internals;
    this.bi._initColorsTexture();
    this.bi._multiDrawBytesPerElement = 4;
    this.col = this.bi._colorsTexture.image.data as unknown as Float32Array;
    this.alpha = new Float32Array(n).fill(-1);
    this.lit = new Uint8Array(n);
    this.item = new Int32Array(n).fill(-1);
    for (let k = 0; k < n; k++) {
      this.col[k * 4 + 3] = -1;
      const h = hash(parts[k]);
      const l = this.where.get(h);
      if (l) l.push(k);
      else this.where.set(h, [k]);
    }
  }

  /** nová podoba sestavy: které díly balík umí (`at[i]` = místo v balíku, -1 = nakreslí dávka). Vrací počet dílů, které neumí. */
  assign(list: number[], part: (i: number) => PackPart, color: (i: number) => [THREE.Color, number], at: Int32Array): number {
    this.item.fill(-1);
    this.alpha.fill(-1);
    this.glowing.fill(0);
    let loose = 0;
    for (const i of list) {
      const p = part(i);
      const k = this.where.get(hash(p))?.find((q) => this.item[q] < 0 && this.at[q].src === p.src && this.at[q].matrix.equals(p.matrix));
      if (k === undefined) {
        loose++;
        continue;
      }
      const [c, a] = color(i);
      this.item[k] = i;
      this.alpha[k] = a;
      at[i] = k;
      c.toArray(this.col, k * 4);
    }
    for (let k = 0; k < this.count; k++) {
      this.lit[k] = this.alpha[k] < 0 ? 0 : 1;
      this.col[k * 4 + 3] = this.alpha[k];
    }
    this.bi._colorsTexture.needsUpdate = true;
    return loose;
  }

  /** díl kreslí okno zvlášť (vybraný, tažený) → v balíku zhasne */
  private light(k: number, on: boolean) {
    if (!!this.lit[k] === on) return;
    this.lit[k] = on ? 1 : 0;
    this.state(k);
  }
  private state(k: number) {
    this.col[k * 4 + 3] = this.lit[k] ? this.alpha[k] + 2 * this.glowing[k] : -1;
    this.bi._colorsTexture.needsUpdate = true;
  }
  /** zvýraznění dílu; true = něco se změnilo */
  glow(k: number, g: 0 | 1 | 2): boolean {
    if (this.glowing[k] === g) return false;
    this.glowing[k] = g;
    this.state(k);
    return true;
  }

  /**
   * Rozsahy pro kartu. `lv` = podrobnost dílu, `shown` = díl kreslí balík; vrací počet nakreslených trojúhelníků. Díl, který se
   * nakreslí jen kvůli spojení rozsahů, dostane v `lv` úroveň, ve které se opravdu kreslí (obálka se už nekreslí).
   */
  draw(lv: Uint8Array, shown: (i: number) => boolean, hasLod: Uint8Array, max: number, depth: (i: number) => number, onLod: number): number {
    const { item, bi } = this;
    const { start, count, lStart, lCount } = this.bake.range;
    const n = this.count;
    const lines = this.kind === "edges";
    for (let k = 0; k < n; k++) if (item[k] >= 0) this.light(k, shown(item[k]));
    const lit = this.lit;
    let m = 0;
    let idx = 0;
    const put = (from: number, to: number) => {
      if (to <= from) return;
      if (m && bi._multiDrawStarts[m - 1] + bi._multiDrawCounts[m - 1] * 4 === from) bi._multiDrawCounts[m - 1] += (to - from) / 4;
      else {
        bi._multiDrawStarts[m] = from;
        bi._multiDrawCounts[m++] = (to - from) / 4;
      }
      idx += (to - from) / 4;
    };
    const full = (k: number) => {
      const l = lv[item[k]];
      return !!lit[k] && (l === FULL || (!lines && l === onLod && !hasLod[item[k]]));
    };
    if (this.kind === "faces:t") {
      // průhledné díly odzadu dopředu; sousední v balíku se spojí samy
      const order: number[] = [];
      for (let k = 0; k < n; k++) if (lit[k] && lv[item[k]] !== HIDDEN) order.push(k);
      order.sort((a, b) => depth(item[b]) - depth(item[a]));
      for (const k of order) full(k) ? put(start[k], start[k] + count[k] * 4) : put(lStart[k], lStart[k] + lCount[k] * 4);
    } else {
      const done = new Uint8Array(n);
      for (const [a, b] of runs(n, full, () => false, count, max)) {
        for (let k = a; k <= b; k++) {
          done[k] = 1;
          if (!lines && lit[k] && lv[item[k]] !== HIDDEN) lv[item[k]] = FULL;
        }
        put(start[a], start[b] + count[b] * 4);
      }
      if (!lines)
        for (const [a, b] of runs(n, (k) => !!lit[k] && !done[k] && lv[item[k]] === onLod, (k) => !!lit[k] && !!done[k] && lv[item[k]] !== HIDDEN && lCount[k] > 0, lCount, max)) {
          for (let k = a; k <= b; k++) if (lit[k] && lCount[k] && lv[item[k]] !== HIDDEN) lv[item[k]] = onLod;
          put(lStart[a], lStart[b] + lCount[b] * 4);
        }
    }
    bi._multiDrawCount = m;
    bi._visibilityChanged = false;
    this.bm.visible = m > 0;
    return lines ? 0 : idx / 3;
  }

  /** počet rozsahů posledního snímku */
  get pieces(): number {
    return this.bi._multiDrawCount;
  }

  dispose() {
    this.bm.removeFromParent();
    this.bake.dispose();
    this.bm.dispose();
  }
}
