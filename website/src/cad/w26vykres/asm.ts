/**
 * Vlna 26 (V26-09): připojovací rozměry listu sestavy (Ø a rozteče volných děr ukotvené komponenty) – co kontrola listu
 * sestavy žádá (GUI-B08 / K1-7), `výkres auto` i dokreslí. Kóta jde do pohledu ve směru osy díry na první volné místo.
 */
import type { CadDoc, DrawingAnnotation, Vec2, Vec3 } from "../types";
import { uid } from "../types";
import { camOf, withAnnotations, type DrawingOptions, type DrawingResult, type ViewKey } from "../drawing";
import { asmConnectionDims, connDimCheck } from "../drawing-sheetcheck";
import { viewsBbox } from "../dim-complete";
import { makeManualDim } from "../drawing-marks";
import { sheetOverlaps } from "../drawing-overlaps";
import { noteBug } from "../w28hlaseni/quiet";

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** pohledy, ve kterých jsou volné díry základu vidět podél osy – boční vývody válce v předním ani horním pohledu nejsou */
export function connectionViews(doc: CadDoc, res: DrawingResult, have: readonly ViewKey[]): ViewKey[] {
  const out: ViewKey[] = [];
  for (const x of asmConnectionDims(doc, viewsBbox(res.views))?.dims ?? []) {
    const d = x.at?.d;
    if (!d || [...have, ...out].some((k) => Math.abs(dot(camOf(k, 0).d, d)) > 0.999)) continue;
    const key = (["right", "left", "top", "front"] as const).find((k) => dot(camOf(k, 0).d, d) > 0.999);
    if (key) out.push(key);
  }
  return out;
}

export function connectionDims(doc: CadDoc, res: DrawingResult, o: Partial<DrawingOptions>, anns0: readonly DrawingAnnotation[]): { anns: DrawingAnnotation[]; added: string[] } {
  let anns = [...anns0];
  const added: string[] = [];
  const conn = asmConnectionDims(doc, viewsBbox(res.views));
  if (!conn) return { anns, added };
  for (const x of connDimCheck(conn.dims, withAnnotations(res, anns).texts)) {
    const at = x.dim.at;
    if (x.present || !at) continue;
    const v = res.views.find((q) => q.cam && !q.sec && Math.abs(dot(q.cam.d, at.d)) > 0.999);
    if (!v?.cam) continue;
    const up = cross(v.cam.d, v.cam.x);
    const P = (p: Vec3): Vec2 => [dot(p, v.cam!.x), dot(p, up)];
    const cand: (() => DrawingAnnotation)[] = [];
    // závit: popis „2× M12×1,5“ – kóta průměru by ukázala jen Ø vrtáku, a ten list sestavy nežádá
    if ("r" in at && at.thread) {
      const c = P(at.c);
      for (const off of [10, 18]) for (const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const tip: Vec2 = [c[0] + x * at.r * Math.SQRT1_2, c[1] + y * at.r * Math.SQRT1_2];
        cand.push(() => ({ id: uid(), type: "callout", view: v.key as "top", tip, at: [tip[0] + (x * off) / (v.s || 1), tip[1] + (y * off) / (v.s || 1)], lines: [`${at.n > 1 ? `${at.n}× ` : ""}${at.thread}`] }) as DrawingAnnotation);
      }
    } else if ("r" in at) for (const ang of [45, 135, 30, 60, -45, -135, 120, 150]) for (const off of [8, 14]) cand.push(() => ({ ...makeManualDim(res, o, { kind: "diameter", view: v.key as "top", c: P(at.c), r: at.r, ang }, off).ann, ...(at.n > 1 ? { prefix: `${at.n}× ` } : {}) }) as DrawingAnnotation);
    else {
      const [a, b] = [P(at.a), P(at.b)];
      const h = Math.abs(dot(v.cam.x, [0, 1, 2].map((i) => (i === at.k ? 1 : 0)) as Vec3)) > 0.999;
      // odsazení od prvního bodu ven z pohledu: pod pohled / vedle něj, řada po řadě
      const box = [v.py, v.py + v.h * v.s, v.px, v.px + v.w * v.s];
      const s0: Vec2 = [v.px + (a[0] - v.x0) * v.s, v.py + (-a[1] - v.y0) * v.s];
      for (const row of [9, 16, 23, 30]) for (const off of h ? [box[1] + row - s0[1], box[0] - row - s0[1]] : /* vlevo leží celkový rozměr – tam až další řada */ [box[3] + row - s0[0], box[2] - row - 7 - s0[0]]) cand.push(() => makeManualDim(res, o, { kind: h ? "horizontal" : "vertical", view: v.key as "top", p1: a, p2: b }, off).ann as DrawingAnnotation);
    }
    const base = sheetOverlaps(withAnnotations(res, anns)).total;
    let best: { ann: DrawingAnnotation; k: number } | null = null;
    for (const c of cand) {
      try {
        const ann = { ...c(), filled: true, by: "agent" } as DrawingAnnotation;
        const w = withAnnotations(res, [...anns, ann]);
        const k = sheetOverlaps(w).total - base;
        if (!best || k < best.k) best = { ann, k };
        if (k <= 0) break;
      } catch (bug0) {
        noteBug(bug0, "asm.connectionDims");
        /* bod mimo pohled – další možnost */
      }
    }
    if (!best) continue;
    anns = [...anns, best.ann];
    added.push(x.dim.label);
  }
  return { anns, added };
}
