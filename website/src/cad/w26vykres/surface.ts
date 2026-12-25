/**
 * Vlna 26 (V26-05): navržená drsnost lícovaných průměrů – značka na kótě s tolerancí, která drsnost ještě nemá.
 * Obecná drsnost je v razítku (R9a); značku dostane jen plocha, kde tolerance žádá hladší povrch. Hodnota je návrh („?“).
 */
import type { DrawingAnnotation, Vec2 } from "../types";
import type { DrawingOptions, DrawingResult } from "../drawing";
import { annToSheet, withAnnotations } from "../drawing";
import { dimValue, makeMark, shortId } from "../drawing-marks";
import { sheetOverlaps } from "../drawing-overlaps";
import type { DimCompleteResult } from "../dim-complete";
import { freeSpot, occupancy } from "./free";
import { raForTol, raText, toleratedDia } from "./proposals";

export type SurfaceNeed = { ann: number; d: number; ra: number };

/** kóty a popisy, jejichž tolerance žádá vlastní drsnost (každý průměr jednou) */
export function surfaceNeeds(res: DrawingResult, anns: readonly DrawingAnnotation[]): SurfaceNeed[] {
  const out: SurfaceNeed[] = [];
  anns.forEach((a, i) => {
    const t = toleratedDia(a, a.type === "dim" ? dimValue(res.views, a) : undefined);
    const ra = t && raForTol(t.tol, t.d);
    if (t && ra && !out.some((x) => Math.abs(x.d - t.d) < 1e-6)) out.push({ ann: i, d: t.d, ra });
  });
  return out;
}

/** rozměr značky s textem [mm] kolem jejího hrotu */
const BOX = { l: 5, t: 12, w: 26, h: 14 };

export function proposeSurface(res: DrawingResult, o: Partial<DrawingOptions>, anns: DrawingAnnotation[]): { anns: DrawingAnnotation[]; added: string[] } {
  const added: string[] = [];
  const out = [...anns];
  // značky drsnosti uživatele zůstávají jediné – kde drsnost předepsal sám, MNCAD nic nenavrhuje
  if (anns.some((a) => a.type === "roughness")) return { anns: out, added };
  for (const n of surfaceNeeds(res, anns)) {
    const at = (s: Vec2) => makeMark(res, o, out, { type: "roughness", ra: raText(n.ra) }, { on: shortId(n.ann, out) }, s).ann;
    const now = withAnnotations(res, out);
    const base = sheetOverlaps(now).total;
    const zero = at([0, 0]);
    const v = res.views.find((x) => x.key === zero.view);
    const tip = zero.type === "roughness" && zero.leader ? (v ? annToSheet([v], zero.view, zero.leader) : zero.leader) : null;
    if (!tip) continue;
    // nejbližší skutečně volné místo; když tam odkaz něco protne, další nejbližší
    const taken: { x: number; y: number; w: number; h: number }[] = [];
    let best: { ann: DrawingAnnotation; k: number } | null = null;
    for (let i = 0; i < 8; i++) {
      const occ = occupancy({ ...now, polys: [...now.polys, ...taken.map((r) => ({ layer: "thin" as const, pts: [[r.x + r.w / 2, r.y + r.h / 2], [r.x + r.w / 2 + 1, r.y + r.h / 2]] as Vec2[] }))] }, 0.5);
      const spot = freeSpot(occ, BOX.w, BOX.h, tip);
      if (!spot) break;
      const ann = at([spot[0] + BOX.l - tip[0], -(spot[1] + BOX.t - tip[1])]);
      const k = sheetOverlaps(withAnnotations(res, [...out, ann])).total - base;
      if (!best || k < best.k) best = { ann, k };
      if (k <= 0) break;
      taken.push({ x: spot[0], y: spot[1], w: BOX.w, h: BOX.h });
    }
    if (!best) continue;
    out.push(best.ann);
    added.push(`Ø${n.d} ${raText(n.ra)}`);
  }
  return { anns: out, added };
}

/** tolerance předepsané v modelu u funkčních prvků, které jejich kóta na listu ještě nemá */
export function modelTolerances(dc: DimCompleteResult | null, res: DrawingResult, anns: readonly DrawingAnnotation[]): { ann: string; tol: string; label: string }[] {
  const out = new Map<string, { ann: string; tol: string; label: string }>();
  /** kóta Ø / popis díry s hodnotou položky (kóta uznaná jen hodnotou vazbu na poznámku nenese) */
  const byValue = (v: number | undefined) =>
    v === undefined ? undefined : anns.find((a) => (a.type === "dim" ? (a.kind === "diameter" || /Ø/.test(a.prefix ?? "")) && Math.abs(dimValue(res.views, a) - v) < 1e-3 : a.type === "callout" && a.lines.some((l) => new RegExp(`Ø\\s*${String(v).replace(".", "[.,]")}(?![\\d.,]*\\d)`).test(l))))?.id;
  for (const q of dc?.items ?? []) {
    if (!q.functional || !q.tol || q.status !== "ok" || q.tolState !== "missing") continue;
    const id = q.anns?.[0] ?? byValue(q.value ?? (q.holes ? 2 * q.holes.r : undefined));
    if (id) out.set(id, { ann: id, tol: q.tol, label: q.label });
  }
  return [...out.values()];
}
