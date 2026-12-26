/**
 * Vlna 25 kolo 6 (A21, stopa a21c): POMOCNÉ SOUŘADNICE SKICI nejsou rozměry dílu.
 *
 * Agent kreslí profil odebrání s přesahem přes těleso („čára -3,5 70,5 3,5 70,5 0 67“ – trojúhelník drážky prodloužený
 * 0,5 nad čelo 70), aby řez bezpečně prošel. Body mimo obálku tělesa žádnou hranu dílu neurčují – rozměr dílu je až PRŮSEČÍK
 * profilu s obálkou (3 a 70). Proto: úsečky skic se oříznou obálkou tělesa; souřadnice bodů mimo obálku jsou pomocné
 * (`aux`, z kontroly „doplněno agentem“ vypadnou) a souřadnice průsečíků (`clipped`) se kontrolují místo nich – jiná šířka
 * drážky s přesahem (průsečík 3,43) je dál doplněno agentem. Pomocná geometrie skici (construction) tvar netvoří – její čísla
 * jsou pomocná. Čisté funkce bez jádra.
 */
import { planeBasis } from "../defaults";
import type { Feature, Vec2, Vec3 } from "../types";

const TOL = 1e-6;
const near = (a: number, b: number) => Math.abs(a - b) <= 0.005;
const q = (x: number) => Math.round(Math.abs(x) * 1e6) / 1e6;

/** úsečka p0→p1 oříznutá krabicí (Liang–Barsky); null = celá mimo */
function clip(p0: Vec3, p1: Vec3, lo: Vec3, hi: Vec3): [number, number] | null {
  let t0 = 0;
  let t1 = 1;
  for (let k = 0; k < 3; k++) {
    const d = p1[k] - p0[k];
    for (const [p, qq] of [[-d, p0[k] - lo[k]], [d, hi[k] - p0[k]]] as const) {
      if (Math.abs(p) < 1e-12) {
        if (qq < 0) return null;
        continue;
      }
      const r = qq / p;
      if (p < 0) t0 = Math.max(t0, r);
      else t1 = Math.min(t1, r);
      if (t0 > t1) return null;
    }
  }
  return [t0, t1];
}

export type SketchAux = { /** souřadnice jen pomocné (bod mimo obálku, pomocná geometrie) */ aux: number[]; /** souřadnice průsečíků profilu s obálkou */ clipped: number[] };

export function sketchAux(features: readonly Feature[], bbox: [Vec3, Vec3] | null): SketchAux {
  const outside: number[] = [];
  const inside: number[] = [];
  const clipped: number[] = [];
  if (!bbox) return { aux: [], clipped: [] };
  const [lo, hi] = bbox;
  const isIn = (p: Vec3) => [0, 1, 2].every((k) => p[k] >= lo[k] - TOL && p[k] <= hi[k] + TOL);
  for (const f of features) {
    if (f.suppressed || f.type !== "sketch") continue;
    const b = planeBasis(f.plane);
    const w = (p: Vec2): Vec3 => [0, 1, 2].map((k) => b.origin[k] + b.x[k] * p[0] + b.y[k] * p[1]) as Vec3;
    const back = (p: Vec3): Vec2 => {
      const d = [0, 1, 2].map((k) => p[k] - b.origin[k]);
      return [d[0] * b.x[0] + d[1] * b.x[1] + d[2] * b.x[2], d[0] * b.y[0] + d[1] * b.y[1] + d[2] * b.y[2]];
    };
    for (const e of f.entities) {
      if (e.construction) {
        const pts: number[] = e.type === "polyline" || e.type === "spline" ? e.points.flat() : e.type === "line" ? [...e.a, ...e.b] : e.type === "point" ? [...e.p] : e.type === "arc" ? [...e.a, ...e.b, ...e.c] : "cx" in e ? [e.cx, e.cy] : [];
        outside.push(...pts.map(q));
        continue;
      }
      const segs: [Vec2, Vec2][] = [];
      if (e.type === "line") segs.push([e.a, e.b]);
      else if (e.type === "polyline") {
        for (let i = 0; i + 1 < e.points.length; i++) segs.push([e.points[i], e.points[i + 1]]);
        if (e.closed && e.points.length > 2) segs.push([e.points[e.points.length - 1], e.points[0]]);
      } else continue;
      for (const [a, c] of segs) {
        const A = w(a);
        const C = w(c);
        for (const [p2, p3] of [[a, A], [c, C]] as const) (isIn(p3) ? inside : outside).push(q(p2[0]), q(p2[1]));
        const t = clip(A, C, lo, hi);
        if (!t) continue;
        for (const tt of t) {
          if (tt <= 1e-9 || tt >= 1 - 1e-9) continue; // konec úsečky v obálce – vlastní bod skici
          const p = back([0, 1, 2].map((k) => A[k] + (C[k] - A[k]) * tt) as Vec3);
          clipped.push(q(p[0]), q(p[1]));
        }
      }
    }
  }
  const keep = [...inside, ...clipped];
  const aux = [...new Set(outside)].filter((v) => v > 0 && !keep.some((x) => near(x, v)));
  return { aux, clipped: [...new Set(clipped)].filter((v) => v > 0) };
}
