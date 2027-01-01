/** Vlna 28, 3T28-01 – výsledek připravený pro okno: texty, obrázek podložky a model obarvený podle podpor, v modelu nebo na podložce. */
import type { CadLang } from "../i18n";
import type { MeshData, Vec3 } from "../types";
import { linearColors } from "../w28pevnost/picture";
import { proofsOf } from "../w28protokol/proof";
import type { PneuView } from "../w28pneu/view";
import { BED } from "./layers";
import { COLORS, PrintInput, printJob, type PrintIn, type PrintOut } from "./job";
import { platePicture } from "./picture";
import { inputText, reportPrint, type PrintReport } from "./text";

export type PrintReq = { q: PrintIn; lang: CadLang; width: number };
export type PrintView = PneuView & { picture: string; poses: PrintReport["poses"]; map: PrintOut["map"]; at: PrintOut["at"]; bed: Vec3; fits: boolean; small: PrintIn["small"]; /** co je v barvách vidět */ seen: { held: boolean; bridged: boolean } };
export function solvePrint(q: PrintIn): PrintOut {
  try {
    return printJob(q);
  } catch (e) {
    throw e instanceof PrintInput ? inputText(e) : e;
  }
}
export function viewPrint({ q, width }: PrintReq): PrintView {
  const r = solvePrint(q);
  const t = reportPrint(r);
  return { verdict: t.verdict, proof: proofsOf("print", t.kv), head: [], rows: t.rows, facts: t.facts.slice(r.small.length), notes: t.notes, poses: t.poses, picture: platePicture(r, width), map: r.map, at: r.at, bed: r.set.bed, fits: r.fit.ok, small: r.small, seen: { held: r.layers.held > 0 || r.tips > 0, bridged: r.layers.bridged > 0 } };
}
const noLines = { lines: new Float32Array(0), edgeGroups: new Int32Array(0) };
/** obarvený model tam, kde je nakreslený */
export const modelMap = (m: PrintOut["map"]): { mesh: MeshData; colors: Float32Array } => ({ mesh: { vertices: m.v, normals: m.n, triangles: Uint32Array.from({ length: m.v.length / 3 }, (_, i) => i), faceGroups: m.g, ...noLines }, colors: linearColors(m.c) });
/** všechny kusy na podložce; `limit` drží počet bodů, aby to unesl i telefon */
export function plateMap(v: Pick<PrintView, "map" | "at" | "bed">, limit = 3_000_000): { mesh: MeshData; colors: Float32Array; shown: number } {
  const n = v.map.v.length;
  const shown = Math.max(1, Math.min(v.at.length, Math.floor(limit / n)));
  const [vs, ns, cs] = [new Float32Array(n * shown + 108), new Float32Array(n * shown + 108), new Float32Array(n * shown + 108)];
  v.at.slice(0, shown).forEach(({ m, t }, k) => {
    for (let i = 0; i < n; i += 3) for (let d = 0; d < 3; d++) {
      vs[k * n + i + d] = m[3 * d] * v.map.v[i] + m[3 * d + 1] * v.map.v[i + 1] + m[3 * d + 2] * v.map.v[i + 2] + t[d];
      ns[k * n + i + d] = m[3 * d] * v.map.n[i] + m[3 * d + 1] * v.map.n[i + 1] + m[3 * d + 2] * v.map.n[i + 2];
    }
    cs.set(v.map.c, k * n);
  });
  // deska podložky těsně pod dílem
  const [X, Y] = v.bed;
  const Z = Math.max(1, 0.01 * Math.max(X, Y));
  const c = (i: number): Vec3 => [i & 1 ? X : 0, i & 2 ? Y : 0, i & 4 ? -0.02 : -Z];
  const quads: [number, number, number, number, Vec3][] = [[4, 5, 7, 6, [0, 0, 1]], [0, 2, 3, 1, [0, 0, -1]], [0, 1, 5, 4, [0, -1, 0]], [2, 6, 7, 3, [0, 1, 0]], [0, 4, 6, 2, [-1, 0, 0]], [1, 3, 7, 5, [1, 0, 0]]];
  let o = n * shown;
  for (const [a, b, e, f, nn] of quads) for (const i of [a, b, e, a, e, f]) {
    vs.set(c(i), o);
    ns.set(nn, o);
    cs.set([0.55, 0.58, 0.62], o);
    o += 3;
  }
  // pohled kreslí a vybírá po plochách: kopie mají čísla ploch dílu, deska patří ke ploše, která na ní leží
  const g = v.map.g;
  const bed = v.map.c.findIndex((_, i) => i % 9 === 0 && COLORS[BED].every((w, k) => Math.abs(v.map.c[i + k] - w) < 1e-3)) / 3;
  let under = g[2] ?? 0;
  for (let i = 0; i < g.length; i += 3) if (bed >= g[i] && bed < g[i] + g[i + 1]) under = g[i + 2];
  const groups: number[] = [];
  for (let k = 0; k < shown; k++) for (let i = 0; i < g.length; i += 3) groups.push(g[i] + (k * n) / 3, g[i + 1], g[i + 2]);
  groups.push((n * shown) / 3, 36, under);
  return { mesh: { vertices: vs, normals: ns, triangles: Uint32Array.from({ length: vs.length / 3 }, (_, i) => i), faceGroups: Int32Array.from(groups), ...noLines }, colors: linearColors(cs), shown };
}
