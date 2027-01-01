/**
 * MO28-114: šířky souměrných osazení dílu, jehož první těleso je rotace o část otáčky (zámek lopatky s krčkem a hlavou).
 * Chytré kóty znaly jen obrys vysunutí a celkové rozměry, šířka krčku a hlavy zámku proto na prvním listu chyběla.
 */
import type { PartGeom } from "../drawing-dims-geom";
import type { PlacedView } from "../drawing";
import type { Vec2 } from "../types";

/** dvojice rovinných boků souměrných podle středu dílu na ose modelu, užší než celý díl; od nejužší */
export function flankPairs(g: Pick<PartGeom, "planes" | "bbox">): { k: 0 | 1 | 2; lo: number; hi: number }[] {
  const out: { k: 0 | 1 | 2; lo: number; hi: number }[] = [];
  for (const k of [0, 1, 2] as const) {
    const [b0, b1] = [g.bbox[0][k], g.bbox[1][k]];
    const tol = 1e-4 * Math.max(1, b1 - b0);
    const cs = [...new Set(g.planes.filter((p) => Math.abs(p.n[k]) > 1 - 1e-6).map((p) => Math.round(p.c[k] * 1e4) / 1e4))].sort((a, b) => a - b);
    const mid = (b0 + b1) / 2;
    for (const c of cs) {
      if (c >= mid - tol) break;
      const m = cs.find((q) => Math.abs(q + c - 2 * mid) <= tol);
      if (m !== undefined && c > b0 + tol) out.push({ k, lo: c, hi: m });
    }
  }
  return out.sort((a, b) => a.hi - a.lo - (b.hi - b.lo));
}

/** svislé (axis 0) / vodorovné (axis 1) viditelné hrany pohledu na souřadnici `at`: rozsah v druhém směru; null = není vidět */
export function edgeSpan(v: Pick<PlacedView, "ents">, axis: 0 | 1, at: number, tol = 0.02): Vec2 | null {
  const o = (1 - axis) as 0 | 1;
  const s = (v.ents ?? []).flatMap((e) => (e.t === "line" && !e.hidden && Math.abs(e.a[axis] - at) <= tol && Math.abs(e.b[axis] - at) <= tol ? [e.a[o], e.b[o]] : []));
  return s.length ? [Math.min(...s), Math.max(...s)] : null;
}
