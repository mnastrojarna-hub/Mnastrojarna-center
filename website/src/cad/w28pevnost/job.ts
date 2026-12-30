/**
 * Vlna 28, MO28-08 – výpočet pevnosti v jádře (worker / vlákno CLI): stavba dílu, dvě sítě po sobě (hrubší a jemnější, aby
 * bylo vidět, jestli se špička napětí ještě mění), statika, vlastní kmity.
 */
import { buildDoc } from "../build";
import type { CadDoc } from "../types";
import { MeshError, tetMesh, type Surface, type TetMesh, type V3 } from "./mesh";
import { solveModes } from "./modes";
import { solveStatic, SolveError, type Loads, type Mat, type Result, type Support } from "./solve";

/** proč výpočet nevyšel: díl není držený · plocha není v síti · příliš tenký/velký na síť · bez tělesa · síť neodpovídá dílu */
export type StrengthWhy = "loose" | "face" | "size" | "coarse" | "empty" | "volume" | "modes";
export type StrengthReq = { mat: Mat; supports: Support[]; loads: Loads | null; modes?: number; size?: number };
export type Spot = { v: number; p: V3; /** nejbližší plocha (index), −1 = uvnitř */ face: number };
export type StrengthRun = { h: number; nodes: number; cells: number; max: number; /** největší napětí mimo okolí vetknutí */ clear?: number; error: number };
export type StrengthOut = {
  why?: StrengthWhy;
  runs: StrengthRun[];
  /** kg */
  mass: number;
  volume: number;
  /** charakteristická tloušťka 2V/A mm */
  thick: number;
  stat?: {
    vm: Spot;
    /** největší napětí mimo prvky u vetknutých ploch (null = díl nemá vetknutou plochu nebo je vše u ní) */
    clear: Spot | null;
    /** největší hlavní napětí (tah) */
    s1: Spot;
    /** je v místě největšího napětí převážně tah */
    tension: boolean;
    u: Spot;
    reaction: V3;
  };
  modes?: { f: number[]; free: boolean };
  /** povrch pro barevnou mapu: souřadnice, trojúhelníky, napětí a posunutí v uzlech */
  map?: { x: Float32Array; t: Uint32Array; vm: Float32Array; u: Float32Array; /** [začátek, počet, plocha] po trojicích – trojúhelníky jsou seřazené podle ploch dílu (výběr plochy v obarveném modelu) */ g: Int32Array };
  ms: number;
};

/** uzlů v první a nejvýš v poslední síti */
const FIRST = 11_000;
const LAST = 90_000;

export function surfaceOf(mesh: { vertices: ArrayLike<number>; triangles: ArrayLike<number>; faceGroups: ArrayLike<number> }): Surface & { volume: number; area: number } {
  const f = new Int32Array(mesh.triangles.length / 3).fill(-1);
  for (let i = 0; i < mesh.faceGroups.length; i += 3) for (let k = mesh.faceGroups[i] / 3; k < (mesh.faceGroups[i] + mesh.faceGroups[i + 1]) / 3; k++) f[k] = mesh.faceGroups[i + 2];
  let [volume, area] = [0, 0];
  const v = mesh.vertices;
  for (let i = 0; i < mesh.triangles.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => 3 * mesh.triangles[i + k]).map((o) => [v[o], v[o + 1], v[o + 2]]);
    const n = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
    area += Math.hypot(...n) / 2;
    volume += (a[0] * n[0] + a[1] * n[1] + a[2] * n[2]) / 6;
  }
  return { v, t: mesh.triangles, f, volume: Math.abs(volume), area };
}

/** největší hlavní napětí */
export function principal(s: ArrayLike<number>, o: number): number {
  const [a, b, c, d, e, f] = [s[o], s[o + 1], s[o + 2], s[o + 3], s[o + 4], s[o + 5]];
  const m = (a + b + c) / 3;
  const p = Math.sqrt(((a - m) ** 2 + (b - m) ** 2 + (c - m) ** 2 + 2 * (d * d + e * e + f * f)) / 6);
  if (!(p > 1e-12)) return m;
  const [A, B, C, D, E, F] = [a - m, b - m, c - m, d, e, f].map((q) => q / p);
  const det = A * (B * C - E * E) - D * (D * C - E * F) + F * (D * E - B * F);
  return m + 2 * p * Math.cos(Math.acos(Math.max(-1, Math.min(1, det / 2))) / 3);
}

export function statOf(m: TetMesh, req: Pick<StrengthReq, "supports">, r: Result): NonNullable<StrengthOut["stat"]> {
  const n = m.x.length / 3;
  // plocha, na které uzel leží
  const face = new Int32Array(n).fill(-1);
  for (let i = 0; i < m.bf.length; i++) for (let k = 0; k < 6; k++) if (m.bf[i] >= 0) face[m.bt[6 * i + k]] = m.bf[i];
  const spot = (val: (i: number) => number, skip?: Uint8Array): Spot | null => {
    let [v, at] = [-Infinity, -1];
    for (let i = 0; i < n; i++) {
      if (skip?.[i]) continue;
      const x = val(i);
      if (x > v) [v, at] = [x, i];
    }
    return at < 0 ? null : { v, p: [m.x[3 * at], m.x[3 * at + 1], m.x[3 * at + 2]], face: face[at] };
  };
  // prvky, které se dotýkají vetknuté plochy, a jejich sousedé
  const fixed = new Set(req.supports.flatMap((s) => (s.slide ? [] : s.faces)));
  const near = new Uint8Array(n);
  let any = false;
  for (let i = 0; i < m.bf.length; i++) if (fixed.has(m.bf[i])) for (let k = 0; k < 6; k++) any = !!(near[m.bt[6 * i + k]] = 1);
  if (any)
    for (let ring = 0; ring < 2; ring++) {
      const was = near.slice();
      for (let e = 0; e < m.el.length; e += 10) if (Array.from({ length: 10 }, (_, k) => was[m.el[e + k]]).some(Boolean)) for (let k = 0; k < 10; k++) near[m.el[e + k]] = 1;
    }
  const at = r.vmMax.at;
  return {
    vm: spot((i) => r.vm[i])!,
    clear: any ? spot((i) => r.vm[i], near) : null,
    s1: spot((i) => principal(r.s, 6 * i))!,
    tension: r.s[6 * at] + r.s[6 * at + 1] + r.s[6 * at + 2] >= 0,
    u: spot((i) => Math.hypot(r.u[3 * i], r.u[3 * i + 1], r.u[3 * i + 2]))!,
    reaction: r.reaction,
  };
}

/** povrch sítě s hodnotami; šestiuzlový trojúhelník jako čtyři malé */
export function mapOf(m: TetMesh, vm: ArrayLike<number>, u: ArrayLike<number>): NonNullable<StrengthOut["map"]> {
  const id = new Int32Array(m.x.length / 3).fill(-1);
  const list: number[] = [];
  const at = (p: number) => (id[p] < 0 ? (id[p] = list.push(p) - 1) : id[p]);
  const t: number[] = [];
  // trojúhelník přes hranu nemá jednu plochu – patří k ploše souseda
  const own = new Map<number, number>();
  for (let i = 0; i < m.bf.length; i++) if (m.bf[i] >= 0) for (let k = 0; k < 6; k++) own.set(m.bt[6 * i + k], m.bf[i]);
  const faceAt = (i: number) => (m.bf[i] >= 0 ? m.bf[i] : ([0, 1, 2].map((k) => own.get(m.bt[6 * i + k])).find((q) => q !== undefined) ?? 0));
  const order = Array.from(m.bf, (_, i) => [faceAt(i), i]).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const g: number[] = [];
  for (const [face, n] of order) {
    if (g[g.length - 1] === face && g.length) g[g.length - 2] += 12;
    else g.push(t.length, 12, face);
    const i = 6 * n;
    const [a, b, c, d, e, f] = [0, 1, 2, 3, 4, 5].map((k) => at(m.bt[i + k]));
    t.push(a, d, f, d, b, e, f, e, c, d, e, f);
  }
  return { x: Float32Array.from(list.flatMap((p) => [m.x[3 * p], m.x[3 * p + 1], m.x[3 * p + 2]])), t: Uint32Array.from(t), g: Int32Array.from(g), vm: Float32Array.from(list, (p) => vm[p]), u: Float32Array.from(list.flatMap((p) => [u[3 * p], u[3 * p + 1], u[3 * p + 2]])) };
}

/** výpočet nad povrchem dílu (bez jádra – testy) */
export function strengthOf(s: Surface & { volume: number; area: number }, req: StrengthReq, step?: (done: number, total: number) => void): StrengthOut {
  const t0 = Date.now();
  const thick = (2 * s.volume) / s.area;
  const out: StrengthOut = { runs: [], mass: s.volume * req.mat.rho * 1e-9, volume: s.volume, thick, ms: 0 };
  const end = (why?: StrengthWhy): StrengthOut => ({ ...out, ...(why ? { why } : {}), ms: Date.now() - t0 });
  const total = (req.size ? 1 : 2) + (req.modes ? 1 : 0);
  const first = req.size ?? Math.min(Math.cbrt((16 * s.volume) / FIRST), 0.9 * thick);
  let m: TetMesh | null = null;
  try {
    for (let k = 0; k < (req.size || !req.loads ? 1 : 2); k++) {
      const h = k ? out.runs[0].h / 1.4 : first;
      const guess = (16 * s.volume) / h ** 3;
      if (guess > (req.size ? 2 : 1) * LAST) {
        if (k) break;
        return end("size");
      }
      step?.(k, total);
      const next = tetMesh(s, h);
      // síť musí mít stejný objem jako díl – jinak některou stěnu nebo díru vynechala
      if (Math.abs(next.volume / s.volume - 1) > 0.03) {
        if (k) break;
        return end("volume");
      }
      m = next;
      const run: StrengthRun = { h, nodes: m.x.length / 3, cells: m.el.length / 10, max: 0, error: 0 };
      if (req.loads) {
        const r = solveStatic(m, req.mat, req.supports, req.loads);
        out.stat = statOf(m, req, r);
        out.map = mapOf(m, r.vm, r.u);
        Object.assign(run, { max: r.vmMax.v, error: r.error, ...(out.stat.clear ? { clear: out.stat.clear.v } : {}) });
      }
      out.runs.push(run);
    }
    if (req.modes && m) {
      step?.(total - 1, total);
      const q = solveModes(m, req.mat, req.supports, req.modes);
      out.modes = { f: q.modes.map((x) => x.f), free: q.free };
      if (!out.map && q.modes[0]) {
        const u = q.modes[0].u;
        out.map = mapOf(m, Float64Array.from({ length: m.x.length / 3 }, (_, i) => Math.hypot(u[3 * i], u[3 * i + 1], u[3 * i + 2])), u);
      }
    }
  } catch (e) {
    if (e instanceof SolveError || e instanceof MeshError) return end(e.message as StrengthWhy);
    throw e;
  }
  return end();
}

export async function strengthOfDoc(doc: CadDoc, req: StrengthReq, step?: (done: number, total: number) => void): Promise<StrengthOut> {
  const res = await buildDoc(doc);
  if (!res.body || !res.mesh?.triangles.length) return { why: "empty", runs: [], mass: 0, volume: 0, thick: 0, ms: 0 };
  return strengthOf(surfaceOf(res.mesh), req, step);
}
