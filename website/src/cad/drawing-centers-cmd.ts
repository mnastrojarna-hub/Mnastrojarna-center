/**
 * Ruční značka středu oblouku (R16, vlna 24 kolo 3): příkaz agenta `výkres značka středu pohled <p> střed x y [r R]` a nástroj
 * „Značka středu“ ve výkresovém prostředí (klik na oblouk). Značka je svázaná s obloukem pohledu (střed a poloměr), ne volná
 * čára – po změně modelu se kreslí podle nového oblouku a kontrola R16 ji páruje se středem (cad/drawing-centers.ts).
 */
import type { DrawingOptions, DrawingResult, PlacedView, ViewEnt } from "./drawing";
import { annViewName, agentToView, findView, viewToAgent } from "./drawing-marks";
import { tr } from "./i18n";
import { uid, type DrawingAnnotation, type Vec2 } from "./types";

type ArcEnt = Extract<ViewEnt, { t: "arc" }>;
export type CenterMarkAnn = Extract<DrawingAnnotation, { type: "centerline" }> & { mark: { c: Vec2; r: number } };

const fmtN = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",").replace(/^-/, "−");
const fmtP = (p: Vec2) => `[${fmtN(p[0])}; ${fmtN(p[1])}]`;

/** značka středu oblouku `e` pohledu `v` (a–b = vodorovné rameno kříže v souřadnicích pohledu) */
export function centerMarkAnn(v: Pick<PlacedView, "key">, e: Pick<ArcEnt, "c" | "r">): CenterMarkAnn {
  return { id: uid(), view: v.key, type: "centerline", a: [e.c[0] - e.r, e.c[1]], b: [e.c[0] + e.r, e.c[1]], mark: { c: e.c, r: e.r } };
}

/**
 * Značka středu podle zadání agenta: oblouk / kružnice pohledu se středem `c` (mm modelu v rovině pohledu, y nahoru) a poloměrem
 * `r` (je-li ve středu víc kružnic). Bez shody chyba se seznamem oblouků pohledu – nic se tiše nepřichytí jinam.
 */
export function makeCenterMark(res: Pick<DrawingResult, "views">, o: Partial<DrawingOptions>, view: string, c: Vec2, r?: number): { ann: CenterMarkAnn; where: string } {
  if (view.startsWith("detail:")) throw new Error(tr("značka středu se zadává v pohledu, ne v detailu – použijte pohled, ze kterého je detail"));
  const v = findView(res, o, view);
  const name = annViewName(v.key, o);
  const q = agentToView(c);
  const tol = Math.max(0.02, 0.5 / v.s);
  const arcs = (v.ents ?? []).filter((e): e is ArcEnt => e.t === "arc");
  const at = arcs.filter((e) => Math.hypot(e.c[0] - q[0], e.c[1] - q[1]) <= tol);
  const radii = [...new Set(at.map((e) => Math.round(e.r * 1000) / 1000))].sort((x, y) => x - y);
  const rr = r !== undefined ? radii.find((x) => Math.abs(x - r) <= Math.max(tol, 0.01 * r)) : radii.length === 1 ? radii[0] : undefined;
  if (rr === undefined) {
    const list = [...new Map(arcs.map((e) => [`${e.c[0].toFixed(2)},${e.c[1].toFixed(2)},${e.r.toFixed(2)}`, e])).values()].slice(0, 12).map((e) => `${tr("střed")} ${fmtP(viewToAgent(e.c))} R${fmtN(e.r)}`).join(", ") || "—";
    throw new Error(radii.length > 1 && r === undefined ? tr("v bodě {0} je více oblouků (R {1}) – zadejte r", fmtP(c), radii.map(fmtN).join(", ")) : tr("v pohledu {0} není oblouk se středem {1}{2} – oblouky: {3}", name, fmtP(c), r !== undefined ? ` R${fmtN(r)}` : "", list));
  }
  const e = at.find((x) => Math.abs(x.r - rr) < 1e-3)!;
  return { ann: centerMarkAnn(v, e), where: tr("{0}, střed {1} R{2}", name, fmtP(viewToAgent(e.c)), fmtN(e.r)) };
}

/**
 * Oblouk / kružnice pohledu pod kurzorem (nástroj „Značka středu“): bod `q` v souřadnicích pohledu blíž než `tol` k oblouku
 * nebo k jeho středu; nejbližší vyhrává. Skryté hrany se neberou.
 */
export function pickArc(v: Pick<PlacedView, "ents">, q: Vec2, tol: number): ArcEnt | null {
  let best: ArcEnt | null = null;
  let bd = Infinity;
  for (const e of v.ents ?? []) {
    if (e.t !== "arc" || e.hidden) continue;
    const dc = Math.hypot(q[0] - e.c[0], q[1] - e.c[1]);
    const t = Math.atan2(q[1] - e.c[1], q[0] - e.c[0]);
    const rel = ((((e.da > 0 ? t - e.a0 : e.a0 - t) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI));
    const onArc = Math.abs(e.da) >= 2 * Math.PI - 1e-6 || rel <= Math.abs(e.da) + 1e-6;
    const d = Math.min(dc, onArc ? Math.abs(dc - e.r) : Infinity);
    if (d <= tol && d < bd) {
      bd = d;
      best = e;
    }
  }
  return best;
}
