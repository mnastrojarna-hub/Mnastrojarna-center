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

/**
 * MO28-67: odkaz popisu, který vede přes jinou díru, míří na tutéž díru téže roztečné kružnice nejblíž textu. Text zůstává.
 * Roztečná kružnice = stejná vzdálenost od středu největší kružnice pohledu a stejný poloměr díry.
 */
export function nearestHoles(res: Pick<DrawingResult, "views">, anns: DrawingAnnotation[]): DrawingAnnotation[] {
  let out = anns;
  for (const a of anns) {
    if (a.type !== "callout" || a.placed === "user" || a.circle) continue;
    const v0 = res.views.find((x) => x.key === a.view);
    if (!v0) continue;
    // kružnice, ve které díra leží (obrys příruby), není díra v cestě
    const v = { ...v0, ents: v0.ents?.filter((e) => e.t !== "arc" || Math.hypot(a.tip[0] - e.c[0], a.tip[1] - e.c[1]) > e.r - 0.05) };
    if (!throughHole(v, a)) continue;
    // i díry zadní příruby, které přední zakrývá celé nebo zčásti
    const arcs = (v.ents ?? []).flatMap((e) => (e.t === "arc" ? [e] : []));
    const own = arcs.filter((e) => Math.abs(Math.hypot(a.tip[0] - e.c[0], a.tip[1] - e.c[1]) - e.r) < 0.05).sort((p, q) => p.r - q.r)[0];
    const all = (v0.ents ?? []).flatMap((e) => (e.t === "arc" && Math.abs(e.da) > 6 ? [e] : []));
    const hub = all.reduce<(typeof all)[number] | null>((m, e) => (!m || e.r > m.r ? e : m), null);
    if (!own || !hub || own === hub) continue;
    const pr = Math.hypot(own.c[0] - hub.c[0], own.c[1] - hub.c[1]);
    if (pr < 0.05) continue;
    const far = (e: (typeof arcs)[number]) => Math.hypot(a.at[0] - e.c[0], a.at[1] - e.c[1]);
    const same = arcs.filter((e) => Math.abs(e.r - own.r) < 0.02 && Math.abs(Math.hypot(e.c[0] - hub.c[0], e.c[1] - hub.c[1]) - pr) < 0.05 && far(e) < far(own)).sort((p, q) => far(p) - far(q) || Math.abs(q.da) - Math.abs(p.da));
    for (const e of same.slice(0, 24)) {
      const d = far(e) || 1;
      const tip: Vec2 = [e.c[0] + ((a.at[0] - e.c[0]) * e.r) / d, e.c[1] + ((a.at[1] - e.c[1]) * e.r) / d].map((x) => Math.round(x * 1000) / 1000) as Vec2;
      const next = { ...a, tip };
      if (throughHole(v, next)) continue;
      out = out.map((x) => (x.id === a.id ? next : x));
      break;
    }
  }
  return out;
}
