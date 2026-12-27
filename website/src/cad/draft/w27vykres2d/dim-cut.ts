/** Mezery v čarách přerušené kóty (výpočet míst je v dim-break.ts). */
import { dist, dot, sub, unit } from "../geom";
import type { NewEntity, Vec2 } from "../model";
import type { DDimension } from "../annot/types";

declare module "../annot/types" {
  interface DDimension {
    /** přerušení: protínající prvky, vypočtená místa a polovina mezery */
    brk?: { ids: string[]; pts: Vec2[]; r: number };
  }
}

/** rozdělí rovné čáry kóty v místech přerušení */
export function cutParts(parts: NewEntity[], brk: NonNullable<DDimension["brk"]>): NewEntity[] {
  return parts.flatMap((p) => {
    if (p.type !== "line") return [p];
    const [a, b] = [p.a as Vec2, p.b as Vec2];
    const L = dist(a, b);
    if (L < 1e-9) return [p];
    const u = unit(sub(b, a));
    const cuts = brk.pts
      .filter((q) => Math.abs((q[0] - a[0]) * u[1] - (q[1] - a[1]) * u[0]) < 1e-6 * Math.max(1, L))
      .map((q) => dot(sub(q, a), u))
      .filter((t) => t > -1e-9 && t < L + 1e-9)
      .sort((x, y) => x - y);
    if (!cuts.length) return [p];
    const out: NewEntity[] = [];
    let s = 0;
    const add = (e: number) => e - s > brk.r * 0.1 && out.push({ ...p, a: [a[0] + u[0] * s, a[1] + u[1] * s], b: [a[0] + u[0] * e, a[1] + u[1] * e] } as NewEntity);
    for (const t of cuts) {
      add(Math.min(L, t - brk.r));
      s = Math.max(s, t + brk.r);
    }
    add(L);
    return out;
  });
}
