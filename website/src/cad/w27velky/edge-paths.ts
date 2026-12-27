/**
 * Vlna 27 (MG27-06): průmět tělesa bez skrytých hran (samostatná koule, kulička ložiska). `drawProjection` replicadu na prázdném
 * seznamu hran skončí chybou „Unexpected numItems value: 0“ – viditelné hrany se proto převedou na cesty SVG přímo.
 */
import * as r from "replicad";

type P = [number, number];
const f = (q: P) => `${q[0].toFixed(6)} ${q[1].toFixed(6)}`;
const near = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-5;

export function edgePaths(shape: r.Shape3D, cam: r.ProjectionCamera): { visible: string[]; hidden: string[] } {
  const e = r.makeProjectedEdges(shape, cam);
  return { visible: pathsOf(e.visible), hidden: pathsOf(e.hidden) };
}
function pathsOf(edges: r.Edge[]): string[] {
  const out: string[] = [];
  /** oblouky: body po čtvrtinách, poloměr a smysl; obrys rozdělený švem plochy se spojí zpět v jeden oblouk */
  const arcs: { p: P[]; rad: number }[] = [];
  for (const e of edges) {
    const kind = String(e.geomType);
    const n = kind === "LINE" ? 1 : kind === "CIRCLE" ? 4 : 48;
    // y listu míří dolů
    const p = Array.from({ length: n + 1 }, (_, i) => ((q): P => [q.x, -q.y])(e.pointAt(i / n)));
    const [a, b, c] = p;
    const k = kind === "CIRCLE" ? (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) : 0;
    if (Math.abs(k) < 1e-12) {
      out.push(`M ${f(p[0])} ${p.slice(1).map((q) => `L ${f(q)}`).join(" ")}`);
      continue;
    }
    const rad = (Math.hypot(b[0] - a[0], b[1] - a[1]) * Math.hypot(c[0] - a[0], c[1] - a[1]) * Math.hypot(c[0] - b[0], c[1] - b[1])) / (2 * Math.abs(k));
    let g = { p: k > 0 ? p : [...p].reverse(), rad };
    for (let i = 0; i < arcs.length; i++) {
      const o = arcs[i];
      if (Math.abs(o.rad - g.rad) > 1e-6 * g.rad) continue;
      if (near(o.p[o.p.length - 1], g.p[0])) g = { ...g, p: [...o.p, ...g.p.slice(1)] };
      else if (near(g.p[g.p.length - 1], o.p[0])) g = { ...g, p: [...g.p, ...o.p.slice(1)] };
      else continue;
      arcs.splice(i, 1);
      i = -1;
    }
    arcs.push(g);
  }
  for (const g of arcs) out.push(`M ${f(g.p[0])} ${g.p.slice(1).map((q) => `A ${g.rad.toFixed(6)} ${g.rad.toFixed(6)} 0 0 1 ${f(q)}`).join(" ")}`);
  return out;
}
