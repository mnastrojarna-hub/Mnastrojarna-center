/** Vlna 28, 3T28-01 – možné polohy dílu na podložce a jejich pořadí. */
import type { Vec3 } from "../types";
import { estimate, type Bill } from "./estimate";
import { layers, place, tips, tipVolume, type Layers, type Placed, type Rules } from "./layers";
import { fit, hull, type Fit } from "./plate";
import { layDown, type Mat, type Mesh, type Shape } from "./solid";
import type { Setup, Tech } from "./tech";

export type Pose = { m: Mat; /** co leží dole: osa modelu, nebo plocha */ label: { axis: string } | { face: number } | { own: true } | { model: true } };
export type Judged = Pose & { q: Placed; l: Layers; /** hroty a hrany ve vzduchu */ tips: number; support: number; fit: Fit; outline: [number, number][]; bill: Bill; stable: boolean; /** s: čas tisku a odstranění podpor */ cost: number };

/** směry, kterými může díl ležet: rovné plochy na obvodu od největší a šest os */
export function poses(m: Mesh, face: Int32Array, limit = 20): Pose[] {
  const { x, t } = m;
  const dirs = new Map<string, { n: Vec3; far: number; area: number; face: number }>();
  for (let i = 0; i < t.length; i += 3) {
    const [a, b, c] = [3 * t[i], 3 * t[i + 1], 3 * t[i + 2]];
    const u = [x[b] - x[a], x[b + 1] - x[a + 1], x[b + 2] - x[a + 2]];
    const v = [x[c] - x[a], x[c + 1] - x[a + 1], x[c + 2] - x[a + 2]];
    const n: Vec3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n);
    if (!(l > 1e-9)) continue;
    const e = n.map((q) => q / l) as Vec3;
    const far = e[0] * x[a] + e[1] * x[a + 1] + e[2] * x[a + 2];
    const k = e.map((q) => Math.round(q * 500)).join(",");
    const old = dirs.get(k);
    if (!old || far > old.far + 0.01) dirs.set(k, { n: e, far, area: l / 2, face: face[i / 3] });
    else if (far > old.far - 0.01) old.area += l / 2;
  }
  const out: Pose[] = [];
  const seen: Vec3[] = [];
  const add = (d: Vec3, label: Pose["label"]) => {
    if (seen.some((s) => s[0] * d[0] + s[1] * d[1] + s[2] * d[2] > 0.9999)) return;
    seen.push(d);
    out.push({ m: layDown(d), label });
  };
  const AX: [Vec3, string][] = [[[0, 0, -1], "-Z"], [[0, 0, 1], "+Z"], [[0, -1, 0], "-Y"], [[0, 1, 0], "+Y"], [[-1, 0, 0], "-X"], [[1, 0, 0], "+X"]];
  for (const [d, axis] of AX) add(d, { axis });
  // plocha drží díl jen tehdy, když za ni nic nevyčnívá; drobné plošky (trojúhelníky oblých stěn) polohu nedělají
  const big = [...dirs.values()].sort((a, b) => b.area - a.area);
  const total = big.reduce((s, d) => s + d.area, 0);
  for (const d of big) {
    if (out.length >= limit || d.area < 0.01 * total) break;
    let over = -Infinity;
    for (let i = 0; i < x.length; i += 3) over = Math.max(over, d.n[0] * x[i] + d.n[1] * x[i + 1] + d.n[2] * x[i + 2]);
    if (over <= d.far + 0.02) add(d.n, { face: d.face });
  }
  return out;
}
/** odstranění podpor: půl minuty na cm² podepřené plochy – jen pro pořadí poloh */
const CLEAN = 0.3;
export function judge(mesh: Mesh, s: Shape, pose: Pose, tech: Tech, setup: Setup, n: number): Judged {
  const rules: Rules = { layer: setup.layer, angle: setup.angle, bridge: setup.bridge, supports: tech !== "powder" };
  const q = place(mesh, pose.m);
  const l = layers(q, mesh.t, rules, n);
  const air = rules.supports ? tips(q.p, mesh.t, setup.layer, setup.angle) : [];
  const support = l.support + air.reduce((a, b) => a + tipVolume(b), 0);
  const outline = hull(q.p);
  const bill = estimate(tech, setup, { volume: s.volume, area: s.area, height: l.height, support, copies: 1 });
  // struna drží jen na své opěrné ploše; pryskyřici nesou podpory, prášek okolní prášek
  const stable = tech !== "fff" || (l.contact > 0 && l.height <= 6 * Math.sqrt(l.contact));
  return { ...pose, q, l, tips: air.length, support, fit: fit(outline, l.height, setup), outline, bill, stable, cost: bill.time + CLEAN * l.held };
}
/** rozdíl pod 3 % je pod přesností odhadu – pak rozhodne pořadí poloh, tedy co nejmenší otočení */
const step = (c: number): number => Math.round(Math.log(Math.max(c, 1)) / 0.03);
/** nejdřív se musí vejít, pak stát, pak rozhoduje čas i s odstraněním podpor */
export const rank = (a: Judged, b: Judged): number => Number(b.fit.ok) - Number(a.fit.ok) || Number(b.stable) - Number(a.stable) || step(a.cost) - step(b.cost);
