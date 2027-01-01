/**
 * MO28-114: lopatka, křídlo – tvar listu není v žádném pohledu vidět, určuje ho až průřez kolmo na délku listu. První list
 * i „Výkres auto“ dostanou vynesený průřez (ISO 128-3) v polovině listu. List poznají plochy volného tvaru, které jdou jedním
 * směrem přes celou délku a jejichž obálka je tenká; oběžné kolo s lopatkami v jednom díle se neřeší.
 */
import type { PlacedView } from "../drawing";
import type { PartGeom } from "../drawing-dims-geom";
import type { CutSectionOpt } from "../drawing-views";
import { isFreeform } from "../dim-freeform";
import type { Vec2, Vec3 } from "../types";

export const BLADE_CUT = "w28-list";

/** osa listu a poloha průřezu v polovině jeho délky; null = díl list nemá */
export function bladeMid(g: Pick<PartGeom, "others" | "bbox">): { k: 0 | 1 | 2; at: number } | null {
  const free = (g.others ?? []).filter((o) => isFreeform(o) && !o.flat && o.box);
  if (!free.length) return null;
  const top = Math.max(...free.map((o) => o.area));
  // náběžná a odtoková hrana bývá úzká plocha, zaoblení u paty krátká – rozhodují velké plochy listu
  const main = free.filter((o) => o.area > 0.2 * top);
  if (main.length > 6) return null;
  const lo = [0, 1, 2].map((i) => Math.min(...main.map((o) => o.box![0][i])));
  const hi = [0, 1, 2].map((i) => Math.max(...main.map((o) => o.box![1][i])));
  const d = lo.map((v, i) => hi[i] - v);
  const k = d.indexOf(Math.max(...d)) as 0 | 1 | 2;
  const [w, t] = [0, 1, 2].filter((i) => i !== k).map((i) => d[i]).sort((a, b) => b - a);
  const cross = [0, 1, 2].filter((i) => i !== k).reduce((s, i) => s + d[i], 0);
  // plochy jdou přes celou délku, list je delší než tětiva a tenký; hladký válcovitý tvar (rukojeť) průřez nepotřebuje
  if (d[k] < 1.2 * w || t > 0.75 * w || !main.every((o) => o.box![1][k] - o.box![0][k] > 0.8 * d[k]) || top < 0.6 * d[k] * (cross / 2)) return null;
  return { k, at: Math.round((lo[k] + d[k] / 2) * 100) / 100 };
}

/** vynesený průřez polovinou listu v prvním pohledu, kde list leží v rovině papíru */
export function bladeCut(g: PartGeom | undefined, views: readonly PlacedView[], label: string): CutSectionOpt | null {
  const m = g && bladeMid(g);
  if (!m) return null;
  const v = (["front", "left", "top", "right"] as const).map((key) => views.find((x) => x.key === key)).find((x) => x?.cam && !x.sec && !x.brk?.length && Math.abs(x.cam.d[m.k]) < 1e-6);
  if (!v?.cam) return null;
  const { d, x } = v.cam;
  const up: Vec3 = [d[1] * x[2] - d[2] * x[1], d[2] * x[0] - d[0] * x[2], d[0] * x[1] - d[1] * x[0]];
  const pts: Vec2[] = Math.abs(x[m.k]) > 0.999 ? [[m.at * x[m.k], v.y0], [m.at * x[m.k], v.y0 + v.h]] : [[v.x0, -m.at * up[m.k]], [v.x0 + v.w, -m.at * up[m.k]]];
  return { id: BLADE_CUT, label, parent: v.key, kind: "stepped", form: "removed", pts };
}

/** průřez posunutý podél listu o `d` mm modelu */
export function slideCut(c: CutSectionOpt, d: number): CutSectionOpt {
  const i = Math.abs(c.pts[0][0] - c.pts[1][0]) < 1e-9 ? 0 : 1;
  return d ? { ...c, pts: c.pts.map((p): Vec2 => (i ? [p[0], p[1] + d] : [p[0] + d, p[1]])) } : c;
}
