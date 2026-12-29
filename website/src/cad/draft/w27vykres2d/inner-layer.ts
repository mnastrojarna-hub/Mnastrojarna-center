/**
 * Díra, drážka, kružnice, obdélník a mnohoúhelník nakreslené dovnitř obrysu převezmou jeho hladinu (tloušťku a barvu),
 * dokud si uživatel aktuální hladinu sám nezvolí (`vars.clayerset`). Hladina otevřeného souboru (CLAYER) volba není.
 */
import { tr } from "../../i18n";
import { boundaryAt } from "../annot/boundary";
import { inPoly, loopArea, loopPolygon } from "../annot/patterns";
import type { CmdCtx } from "../commands";
import { cClosest, cPoint, cRange } from "../curves";
import { boxOf } from "../geom";
import { entityBox, entityCurves } from "../kinds";
import { isEditable, isVisible } from "../layers";
import type { DraftEntity, NewEntity, Vec2 } from "../model";
import { isAxis } from "./measure";
import { frameOf } from "./sheet";
import { NOTE_LAYER } from "./to-sketch";
import { unitMm } from "../layout/util";

declare module "../model" {
  interface DraftVars {
    /** aktuální hladinu zvolil uživatel – vnitřní tvary ji pak nepřebírají od obrysu */
    clayerset?: boolean;
  }
}

/** hladina obrysu, ve kterém tvar leží; null = kreslí se na aktuální */
export function innerLayer(c: CmdCtx, shape: NewEntity): string | null {
  const m = c.tx.model;
  const cur = m.vars.clayer;
  if (m.vars.clayerset || shape.layer) return null;
  const list = c.tx.entities;
  if (!list.some((e) => e.layer !== cur)) return null;
  const solid = list.filter((e) => e.type !== "dimension" && e.type !== "hatch" && !NOTE_LAYER.test(e.layer) && isVisible(m, e) && isEditable(m, e) && !isAxis(m, e));
  if (!solid.some((e) => e.layer !== cur)) return null;
  const pts = entityCurves({ ...shape, id: "_", layer: cur } as DraftEntity, c.kctx()).flatMap((k) => {
    const [a, b] = cRange(k);
    return [0.13, 0.38, 0.63, 0.88].map((t) => cPoint(k, a + (b - a) * t) as Vec2);
  });
  if (!pts.length) return null;
  // uzavřené tvary, které bod neobklopují (ostatní díry), obrysem být nemohou – výpočet se jimi nezdržuje
  const [x0, y0] = pts[0];
  const near = solid.filter((e) => {
    if (e.type !== "circle" && !(e.type === "polyline" && e.closed)) return true;
    const q = entityBox(e, c.kctx());
    return !q || (q.x0 <= x0 && q.x1 >= x0 && q.y0 <= y0 && q.y1 >= y0);
  });
  const r = boundaryAt(m, near, pts[0], false, 1500);
  const outer = r?.loops.slice().sort((x, y) => Math.abs(loopArea(y.pts, y.bulges)) - Math.abs(loopArea(x.pts, x.bulges)))[0];
  if (!r || !outer) return null;
  const poly = loopPolygon(outer.pts, outer.bulges);
  if (!pts.every((p) => inPoly(p, poly))) return null;
  // nakreslený rámeček listu není obrys dílu
  const b = boxOf(poly);
  const u = unitMm(m);
  if (frameOf([(b.x1 - b.x0) * u, (b.y1 - b.y0) * u])) return null;
  // hladina, na které leží nejvíc obrysu
  const eps = 1e-6 * Math.max(1, b.x1 - b.x0, b.y1 - b.y0);
  const on = new Map<string, number>();
  const src = new Set(r.ids);
  const curves = solid.filter((e) => src.has(e.id)).map((e) => ({ l: e.layer, k: entityCurves(e, c.kctx()) }));
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    const mid: Vec2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    for (const x of curves) if (x.k.some((k) => cClosest(k, mid).d < eps + d * 0.05)) return void on.set(x.l, (on.get(x.l) ?? 0) + d);
  });
  const best = [...on].sort((x, y) => y[1] - x[1])[0]?.[0];
  return best && best !== cur ? best : null;
}

/** přidá tvar; uvnitř obrysu na jeho hladinu. Vrací id a převzatou hladinu. */
export function addInner(c: CmdCtx, shape: NewEntity, from: NewEntity = shape): { id: string; layer: string | null } {
  const layer = shape.layer ? null : innerLayer(c, from);
  return { id: c.tx.add(layer ? ({ ...shape, layer } as NewEntity) : shape), layer };
}
export const innerNote = (layer: string) => tr("kreslí se na hladinu „{0}“ jako obrys kolem (jinou zvolíte tlačítkem Aktuální)", layer);
