/**
 * Kóty na hranách, které v pohledu nejsou vidět (kapsa z druhé strany desky, dutina uzavřená v dílu): ISO 129-1 skryté hrany
 * nekótuje. Vygenerovaná kóta přejde do rovnoběžného pohledu nebo řezu, kde její konce vidět jsou; udává-li rozměr už jiná
 * kóta, vynechá se. Vlastní kóty uživatele a kóty s tolerancí nebo textem zůstávají, kde jsou.
 */
import { isMissing } from "../dim-complete";
import { dimTolOf } from "../dim-tol";
import type { DrawingOptions, DrawingResult, PlacedView } from "../drawing";
import { withAnnotations } from "../drawing";
import type { PartGeom } from "../drawing-dims-geom";
import { sheetDimCheck } from "../drawing-dimcheck";
import { nextViewLetter } from "../drawing-views-agent";
import type { CutSectionOpt } from "../drawing-views";
import type { CadDoc, DrawingAnnotation, Vec3 } from "../types";
import { cutAt } from "../w28nalezy/axis-view";
import { danglingDims, seenElsewhere } from "../w27vykres/seen-dims";

type Dim = Extract<DrawingAnnotation, { type: "dim" }>;

/** smí se přesunout nebo vynechat: vygenerovaná nebo doplněná kóta bez údajů uživatele */
const free = (a: DrawingAnnotation): a is Dim & { a: [number, number]; b: [number, number] } =>
  a.type === "dim" && "a" in a && a.kind !== "angle" && !!(a.auto || (a as { filled?: true }).filled) && !a.text && !dimTolOf(a) && a.placed !== "user";

export function settleHidden(doc: CadDoc, res: DrawingResult, anns0: DrawingAnnotation[], o: DrawingOptions): { anns: DrawingAnnotation[]; off: string[] } {
  let anns = anns0;
  const off: string[] = [];
  const bad = anns.filter((a) => free(a) && danglingDims(res.views, [a]));
  if (!bad.length) return { anns, off };
  const lack = (l: DrawingAnnotation[]) => sheetDimCheck(doc, withAnnotations(res, l), l, o)?.items.filter(isMissing).length ?? 0;
  const base = lack(anns);
  for (const a of bad) {
    if (!free(a)) continue;
    const rest = anns.filter((x) => x.id !== a.id);
    let next: DrawingAnnotation[] | null = lack(rest) <= base ? rest : null;
    if (!next) {
      const to = seenElsewhere(res.views, { kind: a.kind, view: a.view, p1: [a.a[0], -a.a[1]], p2: [a.b[0], -a.b[1]] } as Parameters<typeof seenElsewhere>[1]);
      if (to && "p1" in to) {
        const moved = { ...a, auto: undefined, filled: true, kind: to.kind, view: to.view, a: [to.p1[0], -to.p1[1]], b: [to.p2[0], -to.p2[1]], offset: 8 } as unknown as DrawingAnnotation;
        const l = [...rest, moved];
        if (!danglingDims(res.views, [moved]) && lack(l) <= base) next = l;
      }
    }
    if (!next) continue;
    anns = next;
    if (a.auto) off.push(a.auto);
  }
  return { anns, off };
}

/** řezy rovnoběžné s pohledem, ve kterém visí kóty: středem dílu a středy mezi plochami uvnitř (nejvýš `max`) */
export function hiddenCuts(g: PartGeom, views: readonly PlacedView[], anns: readonly DrawingAnnotation[], o: Partial<DrawingOptions>, max = 3): CutSectionOpt[] {
  const out: CutSectionOpt[] = [];
  for (const v of views) {
    const k = v.cam?.d.findIndex((x) => Math.abs(x) > 0.9999) ?? -1;
    if (k < 0 || !danglingDims([v], anns.filter((a) => a.view === v.key))) continue;
    const at = [...new Set(g.planes.filter((p) => Math.abs(p.n[k]) > 0.9999).map((p) => Math.round(p.c[k] * 1000) / 1000))].sort((a, b) => a - b);
    const mids = at.slice(1).map((x, i) => ({ t: (x + at[i]) / 2, w: x - at[i] })).sort((a, b) => b.w - a.w).map((x) => x.t);
    for (const t of mids) {
      if (out.length >= max) return out;
      const dir = [0, 1, 2].map((i) => (i === k ? 1 : 0)) as Vec3;
      const c = cutAt(views, dir, t, nextViewLetter(o as DrawingOptions));
      if (c) out.push(c);
    }
  }
  return out;
}
