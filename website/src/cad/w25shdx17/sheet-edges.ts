/**
 * Vlna 25 kolo 17 (shdx, S17-09): hrany pro Ohyb z hrany / Lem.
 *
 * Dřív `prvek sheet.flange` bez `edges` selhal („Vyberte hranu…“), ačkoli nápověda uváděla výchozí „rovné hrany obrysu
 * plechu“, a `edges=all` vzal všech 12 hran desky včetně tloušťkových hran a hran spodní plochy → příruby nahoru i dolů,
 * obálka 128 × 134 × 56 a přesto „platné“. Teď:
 *  - bez hran (i `all`) = rovné hrany obrysu HORNÍ plochy plechu (plocha s normálou ve směru normály skici základního
 *    plechu) – jen ty, jejichž boční plocha je pruh tloušťky t;
 *  - ručně vybraná tloušťková hrana nebo obě strany téže hrany obrysu (horní i spodní) = ✗ s radou, ne nesmyslný tvar.
 */
import type * as R from "replicad";
import { tr } from "../i18n";
import type { Shape } from "../ext/registry";
import type { TopologyResult } from "../kernel-protocol";
import type { CadDoc, Feature, Vec3 } from "../types";
import { planeBasis } from "../defaults";
import { baseFeatureIndex, sheetParamsAt } from "../ext/sheetmetal-flat";

type Rep = typeof R;
type Face = Shape["faces"][number];
type Edge = Shape["edges"][number];

const vt = (v: { x: number; y: number; z: number }): Vec3 => [v.x, v.y, v.z];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** šířka plochy ve směru n (z vrcholů jejích hran) */
function extentAlong(f: Face, n: Vec3): number {
  let lo = Infinity;
  let hi = -Infinity;
  for (const e of f.edges)
    for (const p of [vt(e.startPoint), vt(e.endPoint)]) {
      const d = dot(p, n);
      lo = Math.min(lo, d);
      hi = Math.max(hi, d);
    }
  return Number.isFinite(lo) ? hi - lo : 0;
}

/**
 * Vede bodem p některá rovná hrana plochy? Boční plocha obrysu může být sloučená s čely už ohnutých přírub v téže rovině
 * (krabice ohýbaná nadvakrát: dvě příruby přes celou délku, pak zbylé dvě) – celá je pak vyšší než t, ale u hrany je to
 * pořád pruh tloušťky: přesně t pod hranou leží protější hrana (vlna 27, UK27-04).
 */
function edgeAt(f: Face, p: Vec3, tol: number): boolean {
  return f.edges.some((e) => {
    if (e.geomType !== "LINE") return false;
    const a = vt(e.startPoint);
    const d = sub(vt(e.endPoint), a);
    const l = Math.hypot(...d);
    if (l < 1e-9) return false;
    const k = dot(sub(p, a), d) / (l * l);
    if (k < 0 || k > 1) return false;
    return Math.hypot(...sub(sub(p, a), mul(d, k))) < tol;
  });
}

export type OutlineEdge = { index: number; flatN: Vec3; side: Face; mid: Vec3 };

/**
 * Rovná hrana obrysu plechu: úsečka mezi plochou plechu (větší rovinná sousední plocha) a boční plochou, která je
 * ve směru normály plochy plechu široká právě t (pruh tloušťky). Tloušťková hrana (obě sousední plochy jsou boční)
 * tím neprojde. null = není hrana obrysu.
 */
export function outlineEdge(r: Rep, body: Shape, index: number, t: number): OutlineEdge | null {
  const edge: Edge | undefined = body.edges[index];
  if (!edge || edge.geomType !== "LINE") return null;
  const adj = body.faces.filter((f) => f.geomType === "PLANE" && f.edges.some((e) => e.isSame(edge)));
  if (adj.length < 2) return null;
  const ranked = adj.map((f) => ({ f, area: r.measureArea(f) })).sort((x, y) => y.area - x.area);
  const flat = ranked[0].f;
  const side = ranked[ranked.length - 1].f;
  const flatN = norm(vt(flat.normalAt(flat.center)));
  const w = extentAlong(side, flatN);
  const a = vt(edge.startPoint);
  const b = vt(edge.endPoint);
  const mid: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const tol = Math.max(0.01, t * 0.02);
  if (Math.abs(w - t) > tol && !(w > t && edgeAt(side, sub(mid, mul(flatN, t)), tol))) return null;
  return { index, flatN, side, mid };
}

/**
 * Výchozí hrany ohybu z topologie jádra (stejné indexy jako výběr v aplikaci a `hrany=E3`): rovné hrany ležící v rovině
 * horní plochy plechu (největší rovinná plocha s normálou `up` – normála skici základního plechu), kolmé k `up`, k nimž
 * přiléhá boční rovinná plocha – pruh tloušťky t (její střed leží t/2 pod horní plochou, v rovině hrany). Hrana na začátku
 * ohybu (sousedí s válcovou plochou) ani tloušťková hrana tím neprojdou.
 */
export function defaultFlangeEdges(topo: Pick<TopologyResult, "faces" | "edges" | "bbox">, up0: Vec3, t: number): number[] {
  const up = norm(up0);
  const top = topo.faces.filter((f) => f.planar && f.normal && f.center && dot(norm(f.normal), up) > 0.999).sort((a, b) => (b.area ?? 0) - (a.area ?? 0))[0];
  if (!top?.center) return [];
  const [b0, b1] = topo.bbox;
  const tol = Math.max(0.01, 1e-4 * Math.hypot(b1[0] - b0[0], b1[1] - b0[1], b1[2] - b0[2]), t * 0.02);
  const dTop = dot(top.center, up);
  const sides = topo.faces.filter((f) => f.planar && f.normal && f.center && Math.abs(dot(norm(f.normal), up)) < 1e-3 && Math.abs(dot(f.center, up) - (dTop - t / 2)) < tol);
  const out: number[] = [];
  for (const e of topo.edges) {
    if (!e.center || !e.dir || e.radius || (e.curve && !/line/i.test(e.curve))) continue;
    const dir = norm(e.dir);
    if (Math.abs(dot(e.center, up) - dTop) > tol || Math.abs(dot(dir, up)) > 1e-3) continue;
    const side = sides.find((s) => Math.abs(dot(norm(s.normal!), dir)) < 1e-3 && Math.abs(dot(sub(s.center!, e.center!), norm(s.normal!))) < tol);
    if (side) out.push(e.index);
  }
  return out;
}

/** Ručně vybrané hrany: tloušťková hrana nebo obě strany téže hrany obrysu → text chyby (null = v pořádku). */
export function flangeEdgeProblem(r: Rep, body: Shape, edges: readonly number[], t: number): string | null {
  const infos: OutlineEdge[] = [];
  for (const i of edges) {
    const e = body.edges[i];
    if (!e || e.geomType !== "LINE") continue; // stávající hláška sheetEdge (neexistuje / oblouk)
    const o = outlineEdge(r, body, i, t);
    if (!o) return tr("Hrana E{0} není rovná hrana obrysu plechu (je to tloušťková hrana nebo hrana mimo plochu plechu) – vyberte hranu na ploše plechu, nebo nechte hrany prázdné (= rovné hrany horní plochy).", i + 1);
    infos.push(o);
  }
  for (let i = 0; i < infos.length; i++)
    for (let j = i + 1; j < infos.length; j++) {
      const a = infos[i];
      const b = infos[j];
      if (dot(a.flatN, b.flatN) > -0.999 || !a.side.isSame(b.side)) continue;
      const d = sub(a.mid, b.mid);
      if (Math.abs(Math.abs(dot(d, a.flatN)) - t) < Math.max(0.01, t * 0.02))
        return tr("Hrany E{0} a E{1} jsou horní a spodní strana téže hrany obrysu – příruba by šla nahoru i dolů; vyberte jen jednu stranu (hrany=horní, nebo Ohnout na opačnou stranu).", a.index + 1, b.index + 1);
    }
  return null;
}

/** normála skici základního plechu (směr „horní“ plochy); bez základního plechu / skici +Z */
export function sheetUp(doc: CadDoc, before = doc.features.length): Vec3 {
  const bi = baseFeatureIndex(doc, before);
  const base = bi >= 0 ? doc.features[bi] : null;
  const sid = base && base.type === "ext" ? String(base.data?.sketchId ?? "") : "";
  const sk = doc.features.find((f): f is Extract<Feature, { type: "sketch" }> => f.type === "sketch" && f.id === sid);
  return sk ? planeBasis(sk.plane).n : [0, 0, 1];
}

/**
 * Engine (featureOp): `prvek sheet.flange` / `sheet.hem` bez hran (i `edges=all`) dostane výchozí hrany z topologie –
 * zapíšou se do prvku jako čísla, takže je vidí i rozvin, tabulka ohybů a znovuotevření. Vrací text pro protokol, nebo null.
 */
export function fillDefaultSheetEdges(doc: CadDoc, f: Feature, topo: Pick<TopologyResult, "faces" | "edges" | "bbox"> | null): string | null {
  if (f.type !== "ext" || (f.ext !== "sheet.flange" && f.ext !== "sheet.hem")) return null;
  const cur = f.data?.edges;
  if (Array.isArray(cur) && cur.length) return null;
  if (!topo) return null;
  const idx = defaultFlangeEdges(topo, sheetUp(doc), sheetParamsAt(doc, doc.features.length).t);
  if (!idx.length) return null;
  f.data = { ...(f.data ?? {}), edges: idx };
  return tr("→ {0}: hrany nezadány – výchozí rovné hrany obrysu horní plochy plechu: {1}", f.name, idx.map((i) => `E${i + 1}`).join(", "));
}
