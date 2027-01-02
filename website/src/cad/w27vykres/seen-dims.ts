/**
 * Kóta patří do pohledu, kde je měřená hrana vidět (ISO 129-1: skryté hrany se nekótují). Vnitřní průměry a hloubky dutiny
 * návrh doplnění klade do vnějšího pohledu, kde jejich vynášecí čáry začínají v prázdnu; když list má řez nebo protilehlý
 * pohled s týmž směrem pohledu a hrany v něm vidět jsou, přejde kóta tam.
 */
import type { DimSuggestion } from "../dim-complete";
import { projQ, upOf } from "../dim-complete";
import type { PlacedView } from "../drawing";
import type { DrawingAnnotation, Vec2, Vec3 } from "../types";

const TOL = 0.02;
type P = PlacedView;
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** bod modelu v rovině pohledu (hloubka se v průmětu rovnoběžného pohledu neuplatní) */
const lift = (v: P, p: Vec2): Vec3 => {
  const x = v.cam!.x;
  const up = upOf(v.cam!);
  return [0, 1, 2].map((i) => x[i] * p[0] - up[i] * p[1]) as Vec3;
};
const segD = (a: Vec2, b: Vec2, p: Vec2) => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const l2 = dx * dx + dy * dy;
  const u = l2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(a[0] + u * dx - p[0], a[1] + u * dy - p[1]);
};
/** 2 = na viditelné čáře napříč směrem měření, 1 = viditelná hrana v téže souřadnici měření (vynášecí čára k ní dojde), 0 = není vidět */
function seen(v: P, p: Vec2, k: 0 | 1): number {
  let s = 0;
  for (const e of v.ents ?? []) {
    if (e.hidden) continue;
    if (e.t === "line") {
      // hrana ve směru kóty konec neurčuje (dno rozdělené v místě dutiny vypadá jako vrchol, ale nic v něm vidět není)
      if (Math.abs(e.a[1 - k] - e.b[1 - k]) <= TOL) continue;
      if (segD(e.a, e.b, p) <= TOL) return 2;
      // vrchol nebo hrana kolmá na směr kóty
      if (Math.abs(e.a[k] - p[k]) <= TOL || Math.abs(e.b[k] - p[k]) <= TOL) s = 1;
    } else {
      if (Math.abs(Math.hypot(p[0] - e.c[0], p[1] - e.c[1]) - e.r) <= TOL) return 2;
      if (Math.abs(Math.abs(e.c[k] - p[k]) - e.r) <= TOL) s = 1;
    }
  }
  return s;
}

/** týž rozměr v rovnoběžném pohledu / řezu, kde jsou oba konce vidět; null = zůstává, kde je */
export function seenElsewhere(views: readonly P[], dim: DimSuggestion): DimSuggestion | null {
  if (!("p1" in dim) || (dim.kind !== "horizontal" && dim.kind !== "vertical")) return null;
  const v = views.find((x) => x.key === dim.view);
  if (!v?.cam || !v.ents?.length) return null;
  const k0 = dim.kind === "horizontal" ? 0 : 1;
  const ends = [dim.p1, dim.p2].map((p): Vec2 => [p[0], -p[1]]);
  const q = (w: P, pts: Vec2[], k: 0 | 1) => Math.min(...pts.map((p) => seen(w, p, k)));
  const now = q(v, ends, k0);
  if (now > 0) return null;
  let best: DimSuggestion | null = null;
  let bs = now;
  for (const w of views) {
    if (w === v || !w.cam || w.brk?.length || !w.ents?.length || Math.abs(dot(w.cam.d, v.cam.d)) < 0.9999) continue;
    const along = k0 === 0 ? v.cam.x : upOf(v.cam);
    const k = Math.abs(dot(along, w.cam.x)) > 0.9999 ? 0 : Math.abs(dot(along, upOf(w.cam))) > 0.9999 ? 1 : null;
    if (k === null) continue;
    const pts = ends.map((p) => projQ(w.cam!, lift(v, p)));
    const s = q(w, pts, k);
    if (s <= bs) continue;
    bs = s;
    best = { ...dim, kind: k === 0 ? "horizontal" : "vertical", view: w.key, p1: [pts[0][0], -pts[0][1]], p2: [pts[1][0], -pts[1][1]] };
  }
  return best ?? (now === 0 && v.sec ? acrossView(views, v, dim, k0, ends) : null);
}

/**
 * LT28-19 (vnější válec podvozku): řez odřízl oka na straně pozorovatele a jejich rozměr napříč visel v prázdném místě řezu.
 * Není-li hrana vidět ve směru řezu nikde, kótuje se v pohledu z jiné strany, kde je vidět viditelnými hranami.
 */
function acrossView(views: readonly P[], v: P, dim: Extract<DimSuggestion, { p1: unknown }>, k0: 0 | 1, ends: Vec2[]): DimSuggestion | null {
  const along = k0 === 0 ? v.cam!.x : upOf(v.cam!);
  const c = ends.map((p) => (k0 === 0 ? p[0] : -p[1]));
  for (const w of views) {
    if (w === v || !w.cam || w.brk?.length || !w.ents?.length || w.key === "iso") continue;
    const [dx, du] = [dot(along, w.cam.x), dot(along, upOf(w.cam))];
    const k: 0 | 1 | null = Math.abs(dx) > 0.9999 ? 0 : Math.abs(du) > 0.9999 ? 1 : null;
    if (k === null) continue;
    const at = c.map((x) => (k === 0 ? x * dx : -x * du));
    // konce viditelných hran kolmých na směr kóty v obou souřadnicích; co nejblíž k sobě
    const tips = at.map((x) => w.ents!.flatMap((e) => (e.t === "line" && !e.hidden && Math.abs(e.a[k] - x) <= TOL && Math.abs(e.b[k] - x) <= TOL ? [e.a, e.b] : [])));
    let best: [Vec2, Vec2] | null = null;
    let bs = Infinity;
    for (const a of tips[0]) for (const b of tips[1]) if (Math.abs(a[1 - k] - b[1 - k]) < bs) [best, bs] = [[a, b], Math.abs(a[1 - k] - b[1 - k])];
    if (best) return { ...dim, kind: k === 0 ? "horizontal" : "vertical", view: w.key, p1: [best[0][0], -best[0][1]], p2: [best[1][0], -best[1][1]] };
  }
  return null;
}

/** kóty, jejichž konec neleží na žádné viditelné hraně ani v její souřadnici (tvar odříznutý řezem, zadní strana dílu) – `výkres auto` zkusí další pohled */
export const danglingDims = (views: readonly P[], anns: readonly DrawingAnnotation[]): number =>
  anns.filter((a) => {
    if (a.type !== "dim" || (a.kind !== "horizontal" && a.kind !== "vertical")) return false;
    const v = views.find((x) => x.key === a.view);
    const k = a.kind === "horizontal" ? 0 : 1;
    return !!v && !v.brk?.length && !!v.ents?.length && [a.a, a.b].some((p) => seen(v, p, k) === 0 && !axisAt(v, p, k));
  }).length;
/** kóta k ose (střed díry): osa nebo střed oblouku v téže souřadnici */
const axisAt = (v: P, p: Vec2, k: 0 | 1) => (v.ents ?? []).some((e) => e.t === "arc" && Math.abs(e.c[k] - p[k]) <= TOL) || (v.axes ?? []).some(([a, b]) => Math.abs(a[k] - p[k]) <= TOL && Math.abs(b[k] - p[k]) <= TOL);
