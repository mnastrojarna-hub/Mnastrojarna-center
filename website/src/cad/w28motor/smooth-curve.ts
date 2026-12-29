/**
 * Vlna 28 (MO28-13): křivka (spline) skici jako jedna hladká hrana, a tedy jedna plocha tělesa.
 *
 * Dřív se obrys z křivky stavěl řetězem krátkých oblouků (šest na úsek mezi body): profilové žebro mělo 102 válcových
 * plošek, střední skříň motoru s deseti žebry 2 526 ploch – průniky, výkres i STEP byly pomalé a stěna nebyla hladká.
 * Nová křivka je plynulá i v zakřivení (C2) – totéž kreslí skicář i dráha tažení – a jádro ji dostane jako jednu B-spline.
 * Platí pro křivky se značkou `smooth` (nově nakreslené); starší projekty se staví beze změny, aby držely odkazy na plochy.
 * Část bez jádra – sketch.ts ji používá i ve skicáři; hranu staví smooth-edge.ts.
 */
import { hasTangents, splineDerivatives, type SplineEnt } from "../spline-tangent";
import type { Vec2 } from "../types";
import type { Seg, SmoothCurve } from "../sketch";

/** Hermitův tvar křivky: parametry `t`, body `p` a derivace `m` (u uzavřené se první bod opakuje na konci) */
export function smoothCurve(e: SplineEnt, segs: number): SmoothCurve | null {
  const n = e.points.length;
  if (n < 3 && (e.closed || !hasTangents(e))) return null; // dva body bez tečen = úsečka
  const { t, m } = splineDerivatives(e);
  return { t, p: e.closed ? [...e.points, e.points[0]] : e.points, m: e.closed ? [...m, m[0]] : m, segs };
}

/** úseky křivky se značkou, ke které křivce patří (jen `smooth`) */
export function tagSmooth(e: SplineEnt, segs: Seg[]): Seg[] {
  const of = e.smooth ? smoothCurve(e, segs.length) : null;
  return of ? segs.map((s, k) => ({ ...s, cv: { of, k } })) : segs;
}

/** část obrysu: běžný úsek, nebo celá hladká křivka (`back` = obrys jí prochází od konce) */
export type LoopPart = { seg: Seg } | { curve: SmoothCurve; back: boolean; a: Vec2; b: Vec2 };

/** úseky obrysu, kde každá celá hladká křivka tvoří jednu část; necelá křivka zůstane po úsecích */
export function loopParts(segs: readonly Seg[]): LoopPart[] {
  const n = segs.length;
  const next = (i: number) => {
    const [a, b] = [segs[i].cv, segs[(i + 1) % n].cv];
    return a && b && a.of === b.of ? b.k - a.k : 0;
  };
  // obrys může začínat uprostřed křivky – začne se na jejím kraji
  let start = 0;
  if (segs[0]?.cv) for (let i = 0; i < n; i++) if (Math.abs(next((i + n - 1) % n)) !== 1) {
    start = i;
    break;
  }
  const out: LoopPart[] = [];
  for (let i = 0; i < n; ) {
    const s = segs[(start + i) % n];
    const N = s.cv?.of.segs ?? 0;
    const dir = s.cv?.k === 0 ? 1 : s.cv && s.cv.k === N - 1 ? -1 : 0;
    const whole = dir && N <= n - i && Array.from({ length: N }, (_, j) => segs[(start + i + j) % n].cv).every((c, j) => c?.of === s.cv!.of && c.k === s.cv!.k + dir * j);
    if (whole) out.push({ curve: s.cv!.of, back: dir < 0, a: s.a, b: segs[(start + i + N - 1) % n].b });
    else out.push({ seg: s });
    i += whole ? N : 1;
  }
  return out;
}

/** řídicí body a uzly kubické B-spline (C1, vnitřní uzly dvojné) */
export function smoothPoles(c: SmoothCurve, back: boolean): { poles: Vec2[]; knots: number[] } {
  const n = c.p.length - 1;
  const T = c.t[n];
  const [p, m, t] = back ? [[...c.p].reverse(), c.m.map((v): Vec2 => [-v[0], -v[1]]).reverse(), c.t.map((v) => T - v).reverse()] : [c.p, c.m, c.t];
  const poles: Vec2[] = [p[0]];
  for (let i = 0; i < n; i++) {
    const h = (t[i + 1] - t[i]) / 3;
    poles.push([p[i][0] + m[i][0] * h, p[i][1] + m[i][1] * h], [p[i + 1][0] - m[i + 1][0] * h, p[i + 1][1] - m[i + 1][1] * h]);
  }
  poles.push(p[n]);
  return { poles, knots: t };
}
