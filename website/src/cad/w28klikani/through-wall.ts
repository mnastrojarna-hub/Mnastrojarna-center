/**
 * MO28-113: díra zadaná hloubkou větší, než je síla stěny (hloubka 30 v přírubě 20), prochází skrz – popis na výkrese má být
 * „Ø13 skrz“, ne „Ø13 ↧30“. Rozhoduje hotové těleso: válec díry není delší než zadaná hloubka, nikde nemá dno a aspoň
 * jeden konec leží v rovinné ploše kolmé na osu. Příčná díra do dutiny a první ucho vidlice zůstanou s hloubkou – „skrz“ by tam četl
 * dílenský pracovník jako vrtání i protější stěnou. Čisté funkce nad výtahem geometrie.
 */
import type { GCyl, PartGeom } from "../drawing-dims-geom";
import { closedAt } from "../drawing-prim";
import { holeKindOf } from "../hole-spec";
import type { CadDoc, Feature, Vec3 } from "../types";

type HoleF = Extract<Feature, { type: "hole" }>;
const AXV: Record<string, Vec3> = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const at = (c: GCyl, t: number): Vec3 => [0, 1, 2].map((k) => c.p[k] + c.dir[k] * t) as Vec3;
const parallel = (a: Vec3, b: Vec3) => Math.abs(Math.abs(dot(a, b)) - 1) < 1e-4;

const offAxis = (c: GCyl, q: Vec3) => {
  const d = [0, 1, 2].map((k) => q[k] - c.p[k]) as Vec3;
  const e = at(c, dot(d, c.dir));
  return Math.hypot(q[0] - e[0], q[1] - e[1], q[2] - e[2]);
};

/** hladká slepě zadaná díra, která celou stěnou prochází */
export function throughWall(g: PartGeom, f: HoleF): boolean {
  if (holeKindOf(f) !== "simple" || f.thread || !(f.depth > 0) || (f.end && f.end.kind !== "blind")) return false;
  const v = f.dirDef?.kind === "vector" ? f.dirDef.v : AXV[f.dirDef?.kind === "axis" ? f.dirDef.axis : f.axis] ?? AXV.Z;
  const l = Math.hypot(...v) || 1;
  const dir = v.map((x) => x / l) as Vec3;
  const p0 = f.points?.find((q) => q.kind === "xyz")?.p as Vec3 | undefined;
  const pos = p0 ?? f.position;
  const tol = 0.02;
  const t0 = (c: GCyl) => dot([0, 1, 2].map((k) => pos[k] - c.p[k]) as Vec3, c.dir);
  const mine = g.cyls.filter((c) => {
    if (c.ext || Math.abs(c.r - f.diameter / 2) > 1e-3 || !parallel(c.dir, dir)) return false;
    const t = t0(c);
    const q = at(c, t);
    return Math.hypot(q[0] - pos[0], q[1] - pos[1], q[2] - pos[2]) < tol && c.t1 > t - f.depth - tol && c.t0 < t + f.depth + tol;
  });
  const c = mine[0];
  // víc úseků na jedné ose = víc stěn nebo díra přerušená dutinou
  if (!c || mine.some((x) => Math.abs(x.t0 - c.t0) > tol || Math.abs(x.t1 - c.t1) > tol) || c.t1 - c.t0 > f.depth + tol) return false;
  const flat = g.planes.filter((q) => parallel(q.n, c.dir));
  const tOf = (q: Vec3) => dot([0, 1, 2].map((k) => q[k] - c.p[k]) as Vec3, c.dir);
  let flats = 0;
  for (const t of [c.t0, c.t1]) {
    if (closedAt(g, c, t, tol)) return false;
    const e = at(c, t);
    const onFlat = flat.some((q) => q.circles.some((o) => Math.abs(o.r - c.r) < 1e-3 && Math.hypot(o.c[0] - e[0], o.c[1] - e[1], o.c[2] - e[2]) < tol));
    if (onFlat) flats++;
    // válec končí přesně v zadané hloubce a není tam rovina = hrot po vrtáku (kužel s jedinou kružnicí výtah mezi kužely nemá)
    else if (Math.abs(Math.abs(t - t0(c)) - f.depth) < tol) return false;
    // ústí do příčného vývrtu = díra do dutiny, ne skrz stěnu ven
    else if (g.cyls.some((o) => !o.ext && !parallel(o.dir, c.dir) && Math.abs(o.r - c.r) > 1e-3 && offAxis(o, e) < o.r + c.r)) return false;
  }
  if (!flats) return false;
  // další stěna těsně za výstupem (druhé ucho vidlice)
  const t = t0(c);
  const fwd = Math.abs(t - c.t0) <= Math.abs(t - c.t1);
  return !flat.some((q) => {
    const d = fwd ? tOf(q.c) - c.t1 : c.t0 - tOf(q.c);
    if (d < tol || d > 3 * f.depth || !q.box) return false;
    const x = at(c, fwd ? c.t1 + d : c.t0 - d);
    return [0, 1, 2].every((k) => x[k] > q.box![0][k] - tol && x[k] < q.box![1][k] + tol);
  });
}

/** model pro popisy a kontrolu listu: takové díry jako průchozí (sám model se nemění; bez nich týž objekt) */
export function wallHolesThrough(doc: CadDoc, g: PartGeom | undefined): CadDoc {
  if (!g || doc.kind === "assembly") return doc;
  const hit = new Set(doc.features.filter((f): f is HoleF => f.type === "hole" && !f.suppressed && throughWall(g, f)));
  return hit.size ? { ...doc, features: doc.features.map((f) => (hit.has(f as HoleF) ? ({ ...f, depth: 0 } as HoleF) : f)) } : doc;
}
