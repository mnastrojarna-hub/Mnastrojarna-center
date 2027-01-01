/**
 * Vlna 28, 3T28-01 – celý výpočet přípravy tisku nad sítí dílu. Čistá funkce: stejná v okně (ve vlákně), v příkazu i v CLI.
 * Podpory počítá pro nalezení místa a odhad, netvoří je – to dělá kráječ.
 */
import { meshArea, refineMesh } from "../mesh-distance";
import type { Vec3 } from "../types";
import { estimate, type Bill } from "./estimate";
import { BED, FREE, kindAt, slope, type Layers } from "./layers";
import { judge, poses, rank, type Judged, type Pose } from "./orient";
import { setupOf, type PrintCmd } from "./parse";
import { fit, plate, type Fit, type Plate } from "./plate";
import { angles, apply, IDENTITY, layDown, mul, shapeOf, solidMesh, turn, widen, type Hole, type Shape } from "./solid";
import type { Setup } from "./tech";

export type PrintIn = {
  name: string;
  vertices: Float32Array; triangles: Uint32Array; groups: Int32Array;
  /** objem a obálka přesného tělesa z jádra */ volume: number; box: [Vec3, Vec3]; solids: number;
  holes: Hole[]; /** uzavřené dutiny uvnitř dílu */ cavities: number;
  /** nálezy stěn a děr z kontroly vyrobitelnosti, už jako věty */ small: { k: "wall" | "hole"; text: string; faces: number[]; at: Vec3 | null }[];
  /** proč se stěny a díry nedaly zkontrolovat celé */ unsure: string[];
  cmd: PrintCmd;
};
export type PoseRow = { label: Pose["label"]; chosen: boolean; angles: Vec3; fits: boolean; stable: boolean; height: number; support: number; contact: number; time: number; mass: number };
export type PrintOut = {
  name: string; cmd: PrintCmd; set: Setup; solids: number;
  shape: Shape; exact: number; /** odchylka objemu sítě od tělesa (podíl) */ off: number;
  label: Pose["label"]; angles: Vec3; size: Vec3; height: number; stable: boolean;
  layers: Omit<Layers, "cells" | "section">; tips: number; support: number;
  fit: Fit; plate: Plate; bill: Bill; /** jeden kus */ one: Bill;
  rows: PoseRow[]; /** kolik poloh se zkusilo */ tried: number;
  grown: number; kept: number; /** obvod půdorysu pro obrázek */ outline: [number, number][];
  /** poloha prvního kusu: otočení a posun modelu na podložku */ at: { m: number[]; t: Vec3 }[];
  /** nižší sklon než mez mají i vodorovné díry */ lying: number;
  small: PrintIn["small"]; unsure: string[]; cavities: number;
  /** model obarvený podle podpor: body, normály, barvy a číslo stavu po trojúhelníku */ map: { v: Float32Array; n: Float32Array; c: Float32Array; g: Int32Array };
  ms: number;
};
/** barvy stavu spodní stěny: nic, podložka, most, podpora (sRGB 0–1) */
export const COLORS: [number, number, number][] = [[0.78, 0.81, 0.85], [0.23, 0.51, 0.78], [0.95, 0.72, 0.16], [0.86, 0.16, 0.13]];
const FINE = 220;
const ROUGH = 72;

/** číslo plochy ke každému trojúhelníku sítě před svařením */
function facesOf(groups: Int32Array, n: number): Int32Array {
  const f = new Int32Array(n).fill(-1);
  for (let g = 0; g < groups.length; g += 3) f.fill(groups[g + 2], groups[g] / 3, (groups[g] + groups[g + 1]) / 3);
  return f;
}
/** svaření vynechá trojúhelníky bez plochy; čísla ploch se proto hledají podle středu ve stejném pořadí */
function weldedFaces(v: Float32Array, t: Uint32Array, face: Int32Array): Int32Array {
  const q = (i: number) => [0, 1, 2].map((k) => Math.round(v[3 * i + k] / 1e-4)).join(",");
  const out: number[] = [];
  for (let i = 0; i < t.length; i += 3) {
    const [a, b, c] = [q(t[i]), q(t[i + 1]), q(t[i + 2])];
    if (a !== b && b !== c && a !== c) out.push(face[i / 3]);
  }
  return Int32Array.from(out);
}
export class PrintInput extends Error {
  constructor(readonly code: "empty" | "face" | "curved" | "room", readonly n = 0) {
    super(code);
  }
}
export function printJob(q: PrintIn, now: () => number = () => Date.now()): PrintOut {
  const t0 = now();
  const { cmd } = q;
  const set = setupOf(cmd);
  if (!q.triangles.length) throw new PrintInput("empty");
  const wide = cmd.grow > 0 ? widen(q.vertices, q.triangles, q.groups, q.holes, cmd.grow) : null;
  const vertices = wide?.vertices ?? q.vertices;
  const mesh = solidMesh(vertices, q.triangles);
  const shape = shapeOf(mesh);
  // porovnání s tělesem patří síti bez přídavku
  const own = wide ? shapeOf(solidMesh(q.vertices, q.triangles)) : shape;
  const face = weldedFaces(vertices, q.triangles, facesOf(q.groups, q.triangles.length / 3));
  const all: Judged[] = [];
  let pick: Judged;
  const fine = (p: Pose) => judge(mesh, shape, p, cmd.tech, set, FINE);
  const tried = poses(mesh, face);
  for (const p of tried) all.push(judge(mesh, shape, p, cmd.tech, set, ROUGH));
  all.sort(rank);
  if (cmd.turn.k === "best") {
    // jemný rastr rozhodne mezi nejlepšími, hrubý jen vyřadí zjevně horší
    const top = all.slice(0, 4).map(fine).sort(rank);
    all.splice(0, top.length, ...top);
    pick = top[0];
  } else {
    const c = cmd.turn;
    if (c.k === "model") pick = fine({ m: IDENTITY, label: { model: true } });
    else if (c.k === "turn") pick = fine({ m: turn(...c.a), label: { own: true } });
    else if (c.k === "axis") {
      const d: Vec3 = [0, 0, 0];
      d["XYZ".indexOf(c.axis[1])] = c.axis[0] === "-" ? -1 : 1;
      pick = fine({ m: layDown(d), label: { axis: c.axis } });
    } else pick = fine({ m: layDown(normalOf(mesh, face, c.face - 1)), label: { face: c.face - 1 } });
  }
  const f = pick.fit.ok || cmd.turn.k === "best" ? pick.fit : fit(pick.outline, pick.l.height, set);
  const pl = plate(pick.outline, f, set, cmd.copies);
  const rz = turn(0, 0, pl.deg);
  const m = mul(rz, pick.m);
  // každý kus: otočit a posunout rohem obdélníku na své místo, výškou na podložku
  const lo: Vec3 = [Infinity, Infinity, Infinity];
  for (let i = 0; i < mesh.x.length; i += 3) {
    const p = apply(m, mesh.x, i);
    for (let k = 0; k < 3; k++) lo[k] = Math.min(lo[k], p[k]);
  }
  const at = pl.spots.map((s) => ({ m, t: [s.x - lo[0], s.y - lo[1], -lo[2]] as Vec3 }));
  const load = { volume: shape.volume, area: shape.area, height: pick.l.height, support: pick.support };
  const row = (j: Judged, chosen: boolean): PoseRow => ({ label: j.label, chosen, angles: angles(j.m), fits: j.fit.ok, stable: j.stable, height: j.l.height, support: j.support, contact: j.l.contact, time: j.bill.time, mass: j.bill.mass });
  // souměrný díl má víc poloh se stejnými čísly, v tabulce stačí jedna
  const same = (a: Judged, b: Judged) => Math.abs(a.l.height - b.l.height) < 0.05 && Math.abs(a.cost - b.cost) < 0.04 * a.cost && Math.abs(a.support - b.support) < 0.15 * a.support + 1;
  const rows = (cmd.turn.k === "best" ? all : [pick, ...all.filter((j) => JSON.stringify(j.label) !== JSON.stringify(pick.label))]).filter((j, i, q) => !q.slice(0, i).some((o) => same(o, j))).slice(0, 5).map((j) => row(j, j === pick));
  const { cells: _cells, section: _section, ...rest } = pick.l;
  return {
    name: q.name, cmd, set, solids: q.solids, shape: own, exact: q.volume, off: q.volume ? own.volume / q.volume - 1 : NaN,
    label: pick.label, angles: angles(m), size: [pl.w, pl.d, pick.l.height], height: pick.l.height, stable: pick.stable, layers: rest, tips: pick.tips, support: pick.support,
    fit: f, plate: pl, bill: estimate(cmd.tech, set, { ...load, copies: Math.max(1, at.length) }), one: estimate(cmd.tech, set, { ...load, copies: 1 }),
    rows, tried: tried.length, grown: wide?.done.length ?? 0, kept: wide?.left.length ?? 0, outline: pick.outline, at,
    lying: q.holes.filter((h) => h.span >= 359 && Math.abs(apply(pick.m, h.axis)[2]) < 0.3).length,
    small: q.small, unsure: q.unsure, cavities: q.cavities, map: paint(mesh.x, mesh.t, face, pick, set, Math.max(2500, 20_000 / Math.max(1, at.length))), ms: now() - t0,
  };
}
function normalOf(mesh: { x: Float64Array; t: Uint32Array }, face: Int32Array, f: number): Vec3 {
  const sum: Vec3 = [0, 0, 0];
  let [area, any] = [0, false];
  for (let i = 0; i < face.length; i++) {
    if (face[i] !== f) continue;
    any = true;
    const [a, b, c] = [3 * mesh.t[3 * i], 3 * mesh.t[3 * i + 1], 3 * mesh.t[3 * i + 2]];
    const u = [0, 1, 2].map((k) => mesh.x[b + k] - mesh.x[a + k]);
    const v = [0, 1, 2].map((k) => mesh.x[c + k] - mesh.x[a + k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    area += Math.hypot(...n);
    for (let k = 0; k < 3; k++) sum[k] += n[k];
  }
  if (!any) throw new PrintInput("face", f + 1);
  if (Math.hypot(...sum) < 0.9999 * area) throw new PrintInput("curved", f + 1);
  return sum;
}
/** model v původní poloze obarvený podle toho, co se ve zvolené poloze děje pod jeho stěnami */
function paint(x: Float64Array, t: Uint32Array, face: Int32Array, j: Judged, set: Setup, budget: number): PrintOut["map"] {
  const { cells } = j.l;
  // zjemní se jen převislé trojúhelníky – ostatní mají jednu barvu a síť by zbytečně narostla
  const sets: { t: number[]; g: number[] }[] = [{ t: [], g: [] }, { t: [], g: [] }];
  for (let i = 0; i < face.length; i++) {
    const s = slope(j.q.p, t[3 * i], t[3 * i + 1], t[3 * i + 2]);
    const top = Math.max(j.q.p[3 * t[3 * i] + 2], j.q.p[3 * t[3 * i + 1] + 2], j.q.p[3 * t[3 * i + 2] + 2]);
    const q = sets[s > 0 && s < set.angle && top >= set.layer ? 1 : 0];
    if (!q.g.length || q.g[q.g.length - 1] !== face[i]) q.g.push(q.t.length, 0, face[i]);
    q.t.push(t[3 * i], t[3 * i + 1], t[3 * i + 2]);
    q.g[q.g.length - 2] += 3;
  }
  const vertices = Float32Array.from(x);
  // tak jemné, aby barvy seděly na rastr, ale počet trojúhelníků nerostl s plochou (na podložce se dělí mezi kusy)
  const edge = Math.max(3 * cells.h, Math.sqrt((8 * meshArea(vertices, sets[1].t)) / budget));
  const [plain, hang] = sets.map((q, k) => refineMesh({ vertices, triangles: Uint32Array.from(q.t), faceGroups: Int32Array.from(q.g) }, k ? edge : Infinity, 120_000));
  const split = plain.triangles.length;
  const n = split + hang.triangles.length;
  const [v, nn, c] = [new Float32Array(3 * n), new Float32Array(3 * n), new Float32Array(3 * n)];
  const p = new Float64Array(9);
  for (let i = 0; i < n; i += 3) {
    const r = i < split ? plain : hang;
    const o = 3 * i;
    for (let k = 0; k < 3; k++) {
      const a = 3 * r.triangles[(i < split ? i : i - split) + k];
      const q = apply(j.m, r.vertices, a);
      for (let d = 0; d < 3; d++) {
        v[o + 3 * k + d] = r.vertices[a + d];
        p[3 * k + d] = q[d] - j.q.shift[d];
      }
    }
    const s = slope(p, 0, 1, 2);
    const down = s > 0 && s < 89.9;
    const kind = !down ? FREE : Math.max(p[2], p[5], p[8]) < set.layer ? BED : i >= split ? kindAt(cells, (p[0] + p[3] + p[6]) / 3, (p[1] + p[4] + p[7]) / 3, (p[2] + p[5] + p[8]) / 3) : FREE;
    const e = (q: number, d: number) => v[o + 3 * q + d] - v[o + d];
    const g = [e(1, 1) * e(2, 2) - e(1, 2) * e(2, 1), e(1, 2) * e(2, 0) - e(1, 0) * e(2, 2), e(1, 0) * e(2, 1) - e(1, 1) * e(2, 0)];
    const l = Math.hypot(...g) || 1;
    for (let k = 0; k < 3; k++) for (let d = 0; d < 3; d++) {
      nn[o + 3 * k + d] = g[d] / l;
      c[o + 3 * k + d] = COLORS[kind][d];
    }
  }
  return { v, n: nn, c, g: Int32Array.from([...plain.faceGroups, ...Array.from(hang.faceGroups, (q, k) => (k % 3 ? q : q + split))]) };
}
