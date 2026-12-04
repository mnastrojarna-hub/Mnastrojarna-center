/**
 * Body ručních kót na geometrii pohledu (vlna 24 kolo 4, R15b / R13; kolo 6 – REG4-2-4).
 *
 * * `pointOn` – kde bod leží: vrchol / střed kružnice, na hraně nebo kružnici (s tečným směrem), nebo mimo geometrii.
 * * `undeterminedPoints` – body délkové kóty, jejichž polohu ve směru měření model neurčuje (R13). Kolo 6: bod na hraně,
 *   který leží zároveň na ose díry / válce v pohledu (osa není rovnoběžná se směrem kóty) nebo na středu prvku (kotva –
 *   cad/drawing-anchors.ts), JE určený modelem – kóta polohy díry k její ose v bočním pohledu („přední 0 10 50 10“) je
 *   platná. Dřív vložení kóty hlásilo „přichyceno ke geometrii“ a protokol 1 : 1 tutéž kótu „NESHODA – kóta měří bod,
 *   který model neurčuje“; teď obě cesty volají tuto funkci (vložení v cad/drawing-marks.ts, protokol v reference/protocol.ts).
 *
 * Bez cyklu importů: jen cad/drawing.ts (výběr entity pohledu) a typy.
 */
import { pickViewEnt, type DimAnn, type PlacedView } from "./drawing";
import type { AnchorView } from "./drawing-anchors";
import type { Vec2 } from "./types";

/** tolerance shody bodů [mm modelu] – jako dohledání kót v cad/drawing.ts */
const TOL = 0.01;

/**
 * Kde bod leží na geometrii pohledu (vlna 24 kolo 4, R15b / R13): `v` = vrchol / střed kružnice, `e` = na hraně nebo
 * kružnici (s tečným směrem v bodě), null = mimo geometrii (volný bod).
 */
export function pointOn(v: Pick<PlacedView, "ents">, p: Vec2, tol = 2 * TOL): { k: "v" } | { k: "e"; dir: Vec2 } | null {
  const ents = v.ents ?? [];
  const pk = pickViewEnt(ents, p, tol, "point");
  if (pk?.kind === "point") return { k: "v" };
  const e = pickViewEnt(ents, p, tol, "any");
  if (e?.kind === "line") {
    const l = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) || 1;
    return { k: "e", dir: [(e.b[0] - e.a[0]) / l, (e.b[1] - e.a[1]) / l] };
  }
  if (e?.kind === "circle") {
    const l = Math.hypot(p[0] - e.c[0], p[1] - e.c[1]) || 1;
    return { k: "e", dir: [-(p[1] - e.c[1]) / l, (p[0] - e.c[0]) / l] };
  }
  return null;
}

/** směr měření délkové kóty (jednotkový vektor v souřadnicích pohledu) */
const measureDir = (a: Extract<DimAnn, { a: Vec2 }>): Vec2 => {
  if (a.kind === "horizontal") return [1, 0];
  if (a.kind === "vertical") return [0, 1];
  const l = Math.hypot(a.b[0] - a.a[0], a.b[1] - a.a[1]) || 1;
  return [(a.b[0] - a.a[0]) / l, (a.b[1] - a.a[1]) / l];
};

/**
 * Bod leží na ose díry / válce pohledu (`PlacedView.axes`), která NENÍ rovnoběžná se směrem měření `d`, nebo na kotvě
 * prvku (střed díry / válce) – poloha bodu ve směru měření je pak daná modelem (osa prvku), i když bod leží na hraně.
 */
function onFeatureAxis(v: PlacedView, p: Vec2, d: Vec2, tol = 2 * TOL): boolean {
  if (((v as AnchorView).anchors ?? []).some((x) => Math.hypot(x.p[0] - p[0], x.p[1] - p[1]) <= tol)) return true;
  for (const [a, b] of v.axes ?? []) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1e-9) continue;
    const u: Vec2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    const w: Vec2 = [p[0] - a[0], p[1] - a[1]];
    const t = u[0] * w[0] + u[1] * w[1];
    if (t < -tol || t > L + tol || Math.abs(u[0] * w[1] - u[1] * w[0]) > tol) continue;
    if (Math.abs(u[0] * d[0] + u[1] * d[1]) < 1 - 1e-3) return true;
  }
  return false;
}

/**
 * Body délkové kóty (ne kóty hrany), jejichž poloha ve směru měření není dána modelem (R13, kolo 4 – OPP2-6): bod mimo
 * geometrii, nebo bod na hraně / kružnici, po které se dá posouvat ve směru měření (bod „někde na horní hraně“ u vodorovné
 * kóty). Vrchol, střed, bod na hraně kolmé ke směru měření, krajní bod kružnice a (kolo 6) bod na ose díry / válce napříč
 * směrem měření určené jsou. Prázdné = hodnota je z modelu.
 */
export function undeterminedPoints(views: readonly PlacedView[], a: DimAnn): { p: Vec2; why: "free" | "slide" }[] {
  if (a.view === "sheet" || !("a" in a) || a.kind === "angle" || ("edge" in a && a.edge)) return [];
  const v = views.find((x) => x.key === a.view);
  if (!v?.ents) return [];
  const d = measureDir(a as Extract<DimAnn, { a: Vec2 }>);
  const out: { p: Vec2; why: "free" | "slide" }[] = [];
  for (const p of [a.a, a.b]) {
    const on = pointOn(v, p);
    if (!on) {
      if (!onFeatureAxis(v, p, d)) out.push({ p, why: "free" });
    } else if (on.k === "e" && Math.abs(on.dir[0] * d[0] + on.dir[1] * d[1]) > 1e-3 && !onFeatureAxis(v, p, d)) out.push({ p, why: "slide" });
  }
  return out;
}
