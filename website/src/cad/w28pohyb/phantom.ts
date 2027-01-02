/**
 * LT28-19: přesný průnik, který ve skutečnosti není. U válců ležících na sobě (čep v díře stejného průměru) jádro v některém
 * natočení vrátí celý kus čepu místo prázdna. Body rozmístěné v obálce průniku se proto zkusí proti sítím obou dílů: když
 * jich podle objemu mělo být uvnitř obou aspoň dvacet a není tam skoro žádný, průnik neexistuje.
 */
import type * as r from "replicad";
import { pairMeshes } from "../pair-gap";
import { pointInside, type RelM, type Vec3 } from "../pair-mesh";

const N = 400;
const halton = (i: number, base: number) => {
  let [f, x] = [1, 0];
  for (let k = i; k > 0; k = Math.floor(k / base)) x += (f /= base) * (k % base);
  return x;
};

const inB = (m: RelM, p: Vec3): Vec3 => {
  const d = [p[0] - m[9], p[1] - m[10], p[2] - m[11]];
  return [m[0] * d[0] + m[3] * d[1] + m[6] * d[2], m[1] * d[0] + m[4] * d[1] + m[7] * d[2], m[2] * d[0] + m[5] * d[1] + m[8] * d[2]];
};

/** Těžiště průniku musí ležet v obálce obou dílů; jádro u válců na sobě někdy vrátí neuzavřený zbytek s těžištěm daleko od nich. */
export function strayCentroid(a: r.Shape3D, b: r.Shape3D, m: RelM, c: Vec3 | undefined): boolean {
  if (!c) return false;
  const out = (s: r.Shape3D, p: Vec3) => {
    const [lo, hi] = s.boundingBox.bounds;
    return p.some((v, k) => v < lo[k] - 0.01 || v > hi[k] + 0.01);
  };
  return out(a, c) || out(b, inB(m, c));
}

export function phantomOverlap(ka: string, a: r.Shape3D, kb: string, b: r.Shape3D, m: RelM, hit: { v: number; b?: [Vec3, Vec3] }): boolean {
  if (!hit.b) return false;
  const [lo, hi] = hit.b;
  const size = [0, 1, 2].map((i) => hi[i] - lo[i]);
  const want = (N * hit.v) / (size[0] * size[1] * size[2]);
  if (!(want >= 20)) return false; // tenký nebo řídký průnik body nerozhodnou
  const ms = pairMeshes(ka, a, kb, b, true, true);
  if (!ms) return false;
  let both = 0;
  for (let i = 1; i <= N; i++) {
    const p: Vec3 = [lo[0] + size[0] * halton(i, 2), lo[1] + size[1] * halton(i, 3), lo[2] + size[2] * halton(i, 5)];
    const q = inB(m, p);
    // nerozhodnutý bod (paprsek po hraně) se počítá jako „uvnitř“ – skutečná kolize se nesmí zahodit
    if (pointInside(ms[0], p) !== false && pointInside(ms[1], q) !== false) both++;
    if (both > want * 0.15) return false;
  }
  return true;
}
