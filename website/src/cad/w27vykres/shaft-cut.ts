/**
 * Vynesený průřez pro drážku na hřídeli (ISO 128-3): dno drážky pera není v podélných pohledech vidět, jeho hloubka se kótuje
 * v průřezu vedeném středem drážky (44,5 od protější površky). `výkres dokótovat` průřez založí sám, když hloubka na listu chybí.
 */
import { isMissing, seenAt, type DimReq } from "../dim-complete";
import type { PlacedView } from "../drawing";
import type { PartGeom } from "../drawing-dims-geom";
import type { CutSectionOpt } from "../drawing-views";
import type { Vec2, Vec3 } from "../types";

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const axisOf = (n: Vec3) => [0, 1, 2].find((k) => Math.abs(n[k]) > 1 - 1e-6);

/** rovina v žádném pohledu, kde by šla její poloha kótovat, není nakreslená viditelnou čarou */
const unseen = (q: DimReq, views: readonly PlacedView[]) => {
  const l = views.filter((v) => v.cam && v.ents && Math.abs(v.cam.d[q.axis!]) < 1e-6);
  return l.length > 0 && l.every((v) => seenAt(v, q.point!) === false);
};

/** průřez (bez `id` a písmene) pro první chybějící (nebo jen skrytými hranami kótovanou) polohu plochy uvnitř válcového osazení; null = není co řezat */
export function shaftCut(items: readonly DimReq[], brep: PartGeom | undefined, views: readonly PlacedView[]): (Pick<CutSectionOpt, "parent" | "kind" | "pts" | "form"> & { item: DimReq; d: number; /** drážka je v rodičovském pohledu na odvrácené straně */ behind: boolean }) | null {
  if (!brep) return null;
  for (const q of items) {
    if (q.kind !== "pos" || q.axis === undefined || !q.point || q.entity?.t !== "plane" || !(isMissing(q) || unseen(q, views))) continue;
    const p = q.point;
    for (const c of brep.cyls) {
      const a = axisOf(c.dir);
      if (a === undefined || a === q.axis || !c.ext || (c.sweep ?? 0) < Math.PI) continue;
      const t = dot([p[0] - c.p[0], p[1] - c.p[1], p[2] - c.p[2]], c.dir);
      const off = Math.hypot(...[0, 1, 2].filter((k) => k !== a).map((k) => p[k] - c.p[k]));
      // plocha uvnitř osazení (ne na jeho čele) a blíž k ose než površka
      if (t <= Math.min(c.t0, c.t1) + 1e-3 || t >= Math.max(c.t0, c.t1) - 1e-3 || off >= c.r - 1e-3) continue;
      const v = ["front", "left", "right", "top", "back", "bottom"].map((k) => views.find((x) => x.key === k)).find((x) => x?.cam && !x.brk && Math.abs(x.cam.d[a]) < 1e-6);
      if (!v?.cam) continue;
      const { d, x } = v.cam;
      const up: Vec3 = [d[1] * x[2] - d[2] * x[1], d[2] * x[0] - d[0] * x[2], d[0] * x[1] - d[1] * x[0]];
      const u: Vec2 = [dot(p, x), -dot(p, up)];
      const pts: Vec2[] = Math.abs(x[a]) > 0.999 ? [[u[0], v.y0], [u[0], v.y0 + v.h]] : [[v.x0, u[1]], [v.x0 + v.w, u[1]]];
      return { parent: v.key, kind: "stepped", pts, form: "removed", item: q, d: 2 * c.r, behind: dot([p[0] - c.p[0], p[1] - c.p[1], p[2] - c.p[2]], d) < -1e-6 };
    }
  }
  return null;
}
