/**
 * B07c / Q-U12c (vlna 24, kolo 4, stopa v): kóta po výběru DVOU HRAN – nabídka variant místo jediného výkladu.
 *
 * Dosud dvě různoběžné hrany daly vždy úhel (dvě kolmé hrany díry = 90° místo hloubky) a rovnoběžné vzdálenost. Po výběru
 * druhé hrany GUI nabídne (panel nástroje Kóta, tlačítka `data-dim-variant`):
 *  - rovnoběžné hrany: vzdálenost · délka hrany 1 · délka hrany 2;
 *  - různoběžné: úhel · délka hrany 1 · délka hrany 2; u kolmých navíc HLOUBKA – vzdálenost od přímky jedné hrany ke
 *    vzdálenějšímu konci druhé (stěna díry od čela / dna). Délka hrany, která se s hloubkou kryje, se nenabízí dvakrát.
 * Výchozí volba: je-li jedna z hran skrytá (čárkovaná stěna díry) a hrany jsou kolmé, hloubka podél skryté hrany („u díry
 * rovnou hloubka“); v řezu kolmá hrana, která začíná uvnitř druhé (T – stěna od čela), také hloubka; jinak dosavadní výklad
 * (úhel / vzdálenost). Kótu staví `dimFromPicks` – stejná asociativita jako dosud
 * (hrana = kóta hrany, body na koncích hran = kóta vrcholů).
 */
import { dimFromPicks, type DimModes, type DimSel, type DrawingResult, type NewDim } from "./drawing";
import { tr } from "./i18n";
import type { Vec2 } from "./types";

export type DimVariantKey = "dist" | "angle" | "edge1" | "edge2" | "depth1" | "depth2";
export type DimVariant = { key: DimVariantKey; label: string; value: number };

type Line = { a: Vec2; b: Vec2; hidden?: boolean };
const sub = (p: Vec2, q: Vec2): Vec2 => [p[0] - q[0], p[1] - q[1]];
const len = (v: Vec2) => Math.hypot(v[0], v[1]);
const fmt = (n: number) => (Math.round(n * 100) / 100).toString().replace(".", ",");
const near = (p: Vec2, q: Vec2) => len(sub(p, q)) < 1e-6;

/** dvě hrany téhož pohledu (výběr nástroje Kóta) – jinak null */
function twoLines(sel: readonly DimSel[]): [Line, Line] | null {
  const [s1, s2] = sel;
  if (sel.length !== 2 || s1.pick.kind !== "line" || s2.pick.kind !== "line" || s1.view !== s2.view) return null;
  return [s1.pick, s2.pick];
}

/** vzdálenější konec hrany `e` od přímky `l` a jeho pata na přímce (pro hloubku) */
function depthOf(e: Line, l: Line): { p: Vec2; f: Vec2; value: number } {
  const u = sub(l.b, l.a);
  const L = len(u) || 1;
  const n: Vec2 = [u[0] / L, u[1] / L];
  const foot = (p: Vec2): Vec2 => {
    const t = (p[0] - l.a[0]) * n[0] + (p[1] - l.a[1]) * n[1];
    return [l.a[0] + n[0] * t, l.a[1] + n[1] * t];
  };
  const da = len(sub(e.a, foot(e.a)));
  const db = len(sub(e.b, foot(e.b)));
  const p = da >= db ? e.a : e.b;
  return { p, f: foot(p), value: Math.max(da, db) };
}

/** varianty kóty dvou hran (prázdné = výběr není dvojice hran téhož pohledu) */
export function twoEdgeVariants(sel: readonly DimSel[]): DimVariant[] {
  const ll = twoLines(sel);
  if (!ll) return [];
  const [e1, e2] = ll;
  const u1 = sub(e1.b, e1.a);
  const u2 = sub(e2.b, e2.a);
  const l1 = len(u1);
  const l2 = len(u2);
  if (l1 < 1e-9 || l2 < 1e-9) return [];
  const cos = (u1[0] * u2[0] + u1[1] * u2[1]) / (l1 * l2);
  const cross = (u1[0] * u2[1] - u1[1] * u2[0]) / (l1 * l2);
  const out: DimVariant[] = [];
  if (Math.abs(cross) < 1e-9) {
    const d = Math.abs(((e2.a[0] - e1.a[0]) * u1[1] - (e2.a[1] - e1.a[1]) * u1[0]) / l1);
    if (d < 1e-6) return []; // hrany na téže přímce
    out.push({ key: "dist", label: tr("vzdálenost {0}", fmt(d)), value: d });
  } else {
    const deg = (Math.acos(Math.min(1, Math.abs(cos))) * 180) / Math.PI;
    out.push({ key: "angle", label: tr("úhel {0}°", fmt(deg)), value: deg });
    if (Math.abs(cos) < 1e-6) {
      const d1 = depthOf(e1, e2);
      const d2 = depthOf(e2, e1);
      out.push({ key: "depth1", label: tr("hloubka {0} (hrana 1 od hrany 2)", fmt(d1.value)), value: d1.value });
      out.push({ key: "depth2", label: tr("hloubka {0} (hrana 2 od hrany 1)", fmt(d2.value)), value: d2.value });
    }
  }
  // délka hrany, která se kryje s hloubkou podél téže hrany (hrana začíná na druhé přímce), se nenabízí dvakrát
  const dup = (k: "depth1" | "depth2", l: number) => out.some((v) => v.key === k && Math.abs(v.value - l) < 1e-6);
  if (!dup("depth1", l1)) out.push({ key: "edge1", label: tr("délka hrany 1 {0}", fmt(l1)), value: l1 });
  if (!dup("depth2", l2)) out.push({ key: "edge2", label: tr("délka hrany 2 {0}", fmt(l2)), value: l2 });
  return out;
}

/** bod leží na úsečce l mimo její konce (T-spoj) */
function onSegInside(q: Vec2, l: Line): boolean {
  const u = sub(l.b, l.a);
  const L = len(u);
  if (L < 1e-9) return false;
  const t = ((q[0] - l.a[0]) * u[0] + (q[1] - l.a[1]) * u[1]) / (L * L);
  const off = Math.abs((q[0] - l.a[0]) * u[1] - (q[1] - l.a[1]) * u[0]) / L;
  return off < 1e-6 && t * L > 1e-6 && (1 - t) * L > 1e-6;
}

/** hrana výběru je skrytá (čárkovaná) – podle čáry pohledu se shodnými konci */
function hiddenIn(d: Pick<DrawingResult, "views">, view: string, l: Line): boolean {
  const ents = d.views.find((v) => v.key === view)?.ents ?? [];
  return ents.some((e) => e.t === "line" && !!e.hidden && ((near(e.a, l.a) && near(e.b, l.b)) || (near(e.a, l.b) && near(e.b, l.a))));
}

/** výchozí varianta: kolmé hrany se skrytou (stěna díry) = hloubka podél skryté hrany; jinak úhel / vzdálenost */
export function defaultEdgeVariant(d: Pick<DrawingResult, "views">, sel: readonly DimSel[]): DimVariantKey | null {
  const ll = twoLines(sel);
  const v = twoEdgeVariants(sel);
  if (!ll || !v.length) return null;
  const [e1, e2] = ll.map((l) => ({ ...l, hidden: hiddenIn(d, sel[0].view, l) }));
  if (v.some((x) => x.key === "depth1")) {
    if ((e1.hidden || e2.hidden) && !(e1.hidden && e2.hidden)) return e1.hidden ? "depth1" : "depth2";
    // stěna díry / kapsy v řezu: hrana začíná UVNITŘ druhé hrany (T – stěna od čela do materiálu), ne v jejím rohu (L)
    const tee = (e: Line, l: Line) => [e.a, e.b].some((q) => onSegInside(q, l));
    if (tee(e2, e1)) return "depth2";
    if (tee(e1, e2)) return "depth1";
  }
  return v[0].key;
}

/** kóta zvolené varianty (místo kóty `at` v mm listu); null = varianta pro tento výběr není */
export function twoEdgeDim(d: Pick<DrawingResult, "views">, sel: readonly DimSel[], at: Vec2, m: DimModes, key: DimVariantKey): NewDim | null {
  const ll = twoLines(sel);
  if (!ll || !twoEdgeVariants(sel).some((v) => v.key === key || (key === "edge1" && v.key === "depth1") || (key === "edge2" && v.key === "depth2"))) return null;
  const [s1, s2] = sel;
  const view = s1.view;
  if (key === "angle" || key === "dist") return dimFromPicks(d, [s1, s2], at, m);
  if (key === "edge1") return dimFromPicks(d, [s1], at, m);
  if (key === "edge2") return dimFromPicks(d, [s2], at, m);
  const [e, l] = key === "depth1" ? ll : [ll[1], ll[0]];
  const dp = depthOf(e, l);
  const nd = dimFromPicks(d, [{ view, pick: { kind: "point", p: dp.p } }, { view, pick: { kind: "point", p: dp.f } }], at, m);
  if (!nd) return null;
  // pata na přímce, která není vrcholem vybrané hrany, se po změně modelu jako vrchol neověřuje (kóta bodů bez vazby vrcholů)
  const vertex = [l.a, l.b, e.a, e.b].some((q) => near(q, dp.f));
  return vertex ? nd : ({ ...nd, geo: undefined } as NewDim);
}
