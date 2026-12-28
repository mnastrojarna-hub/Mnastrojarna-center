/**
 * Úhel, nebo délka? Šikmá plocha je určená úhlem a polohou jednoho rohu, nebo polohou obou rohů. Předepsaný úhel bývá celý
 * nebo půl stupně (45°, 30°, 7,5°); vyjde-li 30,96° a rohy mají okrouhlé míry, je úhel jen dopočtený – na výkres patří délky.
 */
import type { CheckView, DimReq, DimSuggestion } from "../dim-complete";
import type { Vec2, Vec3 } from "../types";

type Corner = NonNullable<DimReq["byLen"]>[number];

/** úhel mimo celé a půl stupně (na 0,01°, jak ho píše kóta) */
export const derivedAngle = (deg: number): boolean => Math.abs(deg * 2 - Math.round(deg * 2)) > 0.02;
/** okrouhlá délka: násobek 0,1 mm */
const round = (x: number) => Math.abs(x * 10 - Math.round(x * 10)) < 1e-3;

/** rohy stop, které je třeba okótovat délkou (mimo kraj dílu); některá délka neokrouhlá → [] (kótuje se úhel) */
export function roundCorners(ends: readonly (((Vec3 | number[])[] & { ks: (0 | 1 | 2)[] }) | null)[], bbox: [Vec3, Vec3] | null): Corner[] {
  if (!bbox) return [];
  const out: Corner[] = [];
  for (const e of ends) {
    if (!e) return [];
    const [k1, k2] = e.ks;
    for (const V of e)
      for (const [k, o] of [[k1, k2], [k2, k1]] as [0 | 1 | 2, 0 | 1 | 2][]) {
        if ([0, 1].some((i) => Math.abs(V[k] - bbox[i][k]) < 1e-3)) continue;
        if (!round(V[k] - bbox[0][k])) return [];
        out.push({ k, c: V[k], o: { k: o, c: V[o] } });
      }
  }
  return out;
}

/** kóty délek, které odvozený úhel určí (od kraje dílu k rohu, v pohledu, kde je plocha vidět jako čára) */
export function lengthSuggestions(q: DimReq, views: readonly CheckView[]): DimSuggestion[] {
  const out: DimSuggestion[] = [];
  for (const { k, c, o } of q.byLen ?? []) {
    const third = (3 - k - o.k) as 0 | 1 | 2;
    const v = views.find((x) => x.cam && !x.brk && Math.abs(x.cam.d[third]) > 0.999);
    if (!v?.cam) continue;
    const { d, x } = v.cam;
    const up: Vec3 = [d[1] * x[2] - d[2] * x[1], d[2] * x[0] - d[0] * x[2], d[0] * x[1] - d[1] * x[0]];
    const p: Vec3 = [0, 0, 0];
    p[k] = c;
    p[o.k] = o.c;
    const at = (a: Vec3): Vec2 => [a[0] * x[0] + a[1] * x[1] + a[2] * x[2], a[0] * up[0] + a[1] * up[1] + a[2] * up[2]];
    const P = at(p);
    const h = Math.abs(x[k]) > 0.999;
    // základna = levý / spodní kraj pohledu
    const e = h ? v.x0 : -(v.y0 + v.h);
    out.push({ kind: h ? "horizontal" : "vertical", view: v.key, p1: h ? [e, P[1]] : [P[0], e], p2: P } as DimSuggestion);
  }
  return out;
}
