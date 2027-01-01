/**
 * Stejné díry z více stran dílu (2× M6 shora a 2× M6 zespodu, ložiska v obou stěnách): popis v jednom pohledu kryje jen díry,
 * které jsou v něm vidět. Dokótovat proto přidá popis i do druhého pohledu, a když na listu chybí, řekne který zapnout –
 * dřív navrhlo tutéž díru podruhé a odmítlo ji jako duplicitní.
 */
import { camOf, type DrawingOptions, type PlacedView, type ViewKey } from "../drawing";
import { projQ, type DimReq, type DimSuggestion } from "../dim-complete";
import { tr } from "../i18n";
import { viewName } from "../dim-complete";
import type { DrawingAnnotation, Vec2, Vec3 } from "../types";

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const KEYS: ViewKey[] = ["front", "back", "left", "right", "top", "bottom"];

export function holeSides(q: DimReq, views: readonly PlacedView[], anns: readonly DrawingAnnotation[], o: Partial<DrawingOptions>): { tries: DimSuggestion[]; why: string } {
  const out = { tries: [] as DimSuggestion[], why: "" };
  const h = q.holes;
  if (!h || q.kind !== "size" || q.status !== "partial") return out;
  const have = anns.filter((a) => a.type === "callout" && (q.anns ?? []).includes(a.id)) as Extract<DrawingAnnotation, { type: "callout" }>[];
  if (!have.length) return out;
  const unseen = new Set(h.centers.map((_, i) => i));
  for (const v of views) {
    if (!v.cam || v.brk?.length) continue;
    const on = h.centers.flatMap((c, i) => {
      const p = projQ(v.cam!, c);
      const d = h.dirs?.[i] ?? h.dir;
      // otvor je vidět: viditelná kružnice / oblouk díry (u závitu i vrtáku) v pohledu podél její osy
      const arc = Math.abs(dot(v.cam!.d, d)) > 0.999 ? (v.ents ?? []).find((e) => e.t === "arc" && !e.hidden && e.r <= h.r * 1.01 && e.r >= h.r * 0.75 && Math.hypot(e.c[0] - p[0], e.c[1] - p[1]) < 0.02) : undefined;
      return arc && arc.t === "arc" ? [{ i, p, r: arc.r }] : [];
    });
    for (const x of on) unseen.delete(x.i);
    if (!on.length || have.some((a) => a.view === v.key) || v.key.startsWith("m:")) continue;
    const { p, r } = on[0];
    const tip: Vec2 = [p[0] + r * Math.SQRT1_2, p[1] - r * Math.SQRT1_2];
    const off = 10 / (v.s || 1);
    const first = have[0].lines[0].replace(/^\s*\d+×\s*/, "");
    out.tries.push({ kind: "callout", view: v.key, tip, at: [tip[0] + off, tip[1] - off], lines: [`${on.length > 1 ? `${on.length}× ` : ""}${first}`, ...have[0].lines.slice(1)], circle: { c: p, r } });
  }
  if (!out.tries.length && unseen.size) {
    const dirs = [...unseen].map((i) => h.dirs?.[i] ?? h.dir);
    const want = KEYS.filter((k) => !views.some((v) => v.key === k && !v.sec) && dirs.some((d) => Math.abs(dot(camOf(k, o.rotation ?? 0).d, d)) > 0.999));
    if (want.length) out.why = tr("{0}: chybí pohled ve směru osy díry – zapněte pohled {1}", q.label, want.map(viewName).join(" / "));
  }
  return out;
}
