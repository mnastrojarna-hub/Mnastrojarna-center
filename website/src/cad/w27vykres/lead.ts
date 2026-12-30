/**
 * Odkaz značky (drsnost, geometrická tolerance) a materiál: značka stojí u plochy zvenku, takže její odkaz nesmí vést šrafami
 * řezu ani přeškrtnout vlastní text. Jedno pravidlo pro vložení značky i pro úklid listu.
 */
import { annotationGeometry, annToSheet, textBox, type DrawingResult } from "../drawing";
import type { DrawingAnnotation, Vec2 } from "../types";

const cross = (a: Vec2, b: Vec2, x: Vec2) => (b[0] - a[0]) * (x[1] - a[1]) - (b[1] - a[1]) * (x[0] - a[0]);
/** protínají se dvě úsečky uvnitř (společný konec se nepočítá) */
export const segsCross = (a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean => cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;

/** úsečka odkazu na listu: od značky k místu 0,8 mm před šipkou (hrana, na které šipka stojí, se nepočítá) */
export function leadOf(d: DrawingResult, a: DrawingAnnotation): { from: Vec2; to: Vec2; tip: Vec2 } | null {
  if ((a.type !== "roughness" && a.type !== "gdt") || !a.leader) return null;
  const tip = annToSheet(d.views, a.view, a.leader);
  const seg = annotationGeometry(d, [a]).polys.find((p) => !p.fill && p.pts.length === 2 && Math.hypot(p.pts[0][0] - tip[0], p.pts[0][1] - tip[1]) < 0.01);
  if (!seg) return null;
  const from = seg.pts[1];
  const l = Math.hypot(from[0] - tip[0], from[1] - tip[1]);
  if (l <= 0.8) return null;
  return { from, tip, to: [tip[0] + ((from[0] - tip[0]) * 0.8) / l, tip[1] + ((from[1] - tip[1]) * 0.8) / l] };
}

/** vede odkaz šrafami řezu nebo přes text své značky? */
export function badLead(d: DrawingResult, a: DrawingAnnotation): boolean {
  const s = leadOf(d, a);
  if (!s) return false;
  const hatch = d.polys.filter((p) => p.layer === "hatch");
  const cut = (a0: Vec2, b0: Vec2) => hatch.some((p) => p.pts.some((q, i) => i > 0 && segsCross(a0, b0, p.pts[i - 1], q)));
  if (cut(s.from, s.to)) return true;
  // odkaz rovnoběžný se šrafami je nekříží – leží mezi nimi, když je má po obou stranách
  const l = Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]) || 1;
  const n: Vec2 = [(-(s.to[1] - s.from[1]) / l) * 4, ((s.to[0] - s.from[0]) / l) * 4];
  if ([0.15, 0.35, 0.55, 0.75, 0.95].some((k) => {
    const m: Vec2 = [s.from[0] + k * (s.to[0] - s.from[0]), s.from[1] + k * (s.to[1] - s.from[1])];
    return cut(m, [m[0] + n[0], m[1] + n[1]]) && cut(m, [m[0] - n[0], m[1] - n[1]]);
  })) return true;
  return annotationGeometry(d, [a]).texts.some((t) => {
    const b = textBox(t);
    return segsCross(s.from, s.tip, [b[0], b[1]], [b[2], b[3]]) || segsCross(s.from, s.tip, [b[0], b[3]], [b[2], b[1]]);
  });
}
