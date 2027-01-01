/**
 * Vlna 28 (MO28-80): dvě kóty na jedné čáře. Tryska z motoru měla délky 123 a 161 na téže výšce – jedna odsazená od hrany,
 * druhá od osy – a z čáry nešlo poznat, ke které šipce které číslo patří. Text se nekryl, takže to nikdo nehlásil.
 */
import type { DrawingResult } from "../drawing";
import type { Vec2 } from "../types";

type Line = { u: string; a: Vec2; b: Vec2 };
/** čáry kót: rovná čára jedné kóty, na které leží hroty aspoň dvou jejích šipek; konce = krajní hroty */
function dimLines(polys: DrawingResult["polys"]): Line[] {
  const by = new Map<string, { lines: Vec2[][]; tips: Vec2[] }>();
  for (const p of polys) {
    if (p.layer !== "dim" || p.img || !p.u?.startsWith("dim:")) continue;
    const o = by.get(p.u) ?? by.set(p.u, { lines: [], tips: [] }).get(p.u)!;
    if (p.fill) o.tips.push(...p.pts);
    else if (p.pts.length === 2) o.lines.push(p.pts);
  }
  const out: Line[] = [];
  for (const [u, { lines, tips }] of by)
    for (const [a, b] of lines) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 1) continue;
      const [ux, uy] = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      const on = tips.filter((q) => Math.abs((q[0] - a[0]) * uy - (q[1] - a[1]) * ux) < 0.02).map((q) => (q[0] - a[0]) * ux + (q[1] - a[1]) * uy).filter((t) => t > -0.3 && t < L + 0.3);
      const [t0, t1] = [Math.min(...on), Math.max(...on)];
      if (t1 - t0 > 1) out.push({ u, a: [a[0] + ux * t0, a[1] + uy * t0], b: [a[0] + ux * t1, a[1] + uy * t1] });
    }
  return out;
}

/** blíž než toto (mm listu) čáry dvou kót splývají: šipky jedné leží na čáře druhé (MT28-13: 214 a 133,44 v rozestupu 0,7 mm) */
const SAME_LINE = 2;
export type SharedLine = { ids: [string, string]; at: [number, number, number, number] };
/** dvojice kót, jejichž čáry leží na sobě nebo těsně vedle sebe */
export function sharedLines(polys: DrawingResult["polys"]): SharedLine[] {
  const l = dimLines(polys);
  const out: SharedLine[] = [];
  for (let i = 0; i < l.length; i++) {
    const { a, b } = l[i];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [ux, uy] = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    for (let j = i + 1; j < l.length; j++) {
      if (l[j].u === l[i].u) continue;
      const q = [l[j].a, l[j].b];
      if (q.some((p) => Math.abs((p[0] - a[0]) * uy - (p[1] - a[1]) * ux) > SAME_LINE)) continue;
      const t = q.map((p) => (p[0] - a[0]) * ux + (p[1] - a[1]) * uy);
      const [t0, t1] = [Math.max(0, Math.min(...t)), Math.min(L, Math.max(...t))];
      if (t1 - t0 < 1) continue; // řetězec kót: konec na konec
      const e = [t0, t1].map((k): Vec2 => [a[0] + ux * k, a[1] + uy * k]);
      out.push({ ids: [l[i].u.slice(4), l[j].u.slice(4)], at: [Math.min(e[0][0], e[1][0]) - 0.5, Math.min(e[0][1], e[1][1]) - 0.5, Math.max(e[0][0], e[1][0]) + 0.5, Math.max(e[0][1], e[1][1]) + 0.5] });
    }
  }
  return out;
}
