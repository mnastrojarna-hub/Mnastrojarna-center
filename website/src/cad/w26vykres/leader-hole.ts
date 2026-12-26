/** Vlna 26 (B6): odkaz popisu díry nevede přes jinou díru – společné pro `výkres auto`, `výkres dokótovat` i odsun po toleranci. */
import type { DrawingResult } from "../drawing";
import type { DrawingAnnotation, Vec2 } from "../types";

/** odkaz popisu vede přes kružnici jiné díry (vlastní = soustředná s dírou u šipky) */
export function throughHole(v: DrawingResult["views"][number], a: Extract<DrawingAnnotation, { type: "callout" }>): boolean {
  const arcs = (v.ents ?? []).flatMap((e) => (e.t === "arc" && !e.hidden && Math.abs(e.da) > 6 ? [e] : []));
  const own = arcs.filter((e) => Math.abs(Math.hypot(a.tip[0] - e.c[0], a.tip[1] - e.c[1]) - e.r) < 0.05 || Math.hypot(a.tip[0] - e.c[0], a.tip[1] - e.c[1]) < e.r).sort((p, q) => p.r - q.r)[0];
  const [d, w]: [Vec2, Vec2] = [[a.at[0] - a.tip[0], a.at[1] - a.tip[1]], a.tip];
  const L2 = d[0] * d[0] + d[1] * d[1] || 1;
  return arcs.some((e) => {
    if (own && Math.hypot(e.c[0] - own.c[0], e.c[1] - own.c[1]) < 0.05) return false;
    const t = Math.max(0, Math.min(1, ((e.c[0] - w[0]) * d[0] + (e.c[1] - w[1]) * d[1]) / L2));
    return Math.hypot(w[0] + d[0] * t - e.c[0], w[1] + d[1] * t - e.c[1]) < e.r;
  });
}
