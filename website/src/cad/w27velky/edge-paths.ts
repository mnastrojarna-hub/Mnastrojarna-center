/**
 * Vlna 27 (MG27-06): průmět tělesa bez skrytých hran (samostatná koule, kulička ložiska). `drawProjection` replicadu na prázdném
 * seznamu hran skončí chybou „Unexpected numItems value: 0“ – viditelné hrany se proto převedou na cesty SVG přímo.
 */
import * as r from "replicad";
import { edgeSteps } from "../w28motor/edge-points";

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
    const p = edgeSteps(e, n).map((q): P => [q[0], -q[1]]);
    const [a, b, c] = p;
    const k = kind === "CIRCLE" ? (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) : 0;
    if (Math.abs(k) < 1e-12) {
      out.push(polyPath(p));
      continue;
    }
    const rad = (Math.hypot(b[0] - a[0], b[1] - a[1]) * Math.hypot(c[0] - a[0], c[1] - a[1]) * Math.hypot(c[0] - b[0], c[1] - b[1])) / (2 * Math.abs(k));
    arcs.push({ p: k > 0 ? p : [...p].reverse(), rad });
  }
  return [...out, ...arcsToPaths(arcs)];
}
/** lomená čára jako cesta */
export const polyPath = (p: readonly P[]): string => `M ${f(p[0])} ${p.slice(1).map((q) => `L ${f(q)}`).join(" ")}`;
/** oblouky (body po částech, kladný smysl) → cesty; navazující oblouky téže kružnice se spojí v jeden */
export function arcsToPaths(list: readonly { p: P[]; rad: number }[]): string[] {
  const arcs: { p: P[]; rad: number }[] = [];
  for (const a of list) {
    let g = a;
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
  return arcs.map((g) => `M ${f(g.p[0])} ${g.p.slice(1).map((q) => `A ${g.rad.toFixed(6)} ${g.rad.toFixed(6)} 0 0 1 ${f(q)}`).join(" ")}`);
}

type Compounds = Record<`${"" | "Rg1Line" | "OutLine"}${"V" | "H"}Compound`, () => { IsNull(): boolean }>;
/**
 * Průmět s tečnými hranami zvlášť (přechod zaoblení do plochy – hladké hrany HLR `Rg1Line`): `drawProjection` je slévá
 * s ostrými hranami do jedné cesty, proto se výpočet pustí přímo a hrany se převedou po třídách.
 */
export function splitPaths(shape: r.Shape3D, cam: r.ProjectionCamera): { visible: string[]; hidden: string[]; tangent: string[] } {
  // typy OCCT v replicadu tyto třídy neuvádějí – stejná posloupnost jako makeProjectedEdges
  const oc = r.getOC() as unknown as Record<string, new (...a: unknown[]) => never> & { BRepLib: { BuildCurves3d(s: unknown): unknown } };
  const algo = new oc.HLRBRep_Algo() as { Add(s: unknown, n: number): void; Projector(p: unknown): void; Update(): void; Hide(): void; delete?(): void };
  const proj = new oc.HLRAlgo_Projector(cam.wrapped) as { delete?(): void };
  let out: Compounds & { delete?(): void };
  try {
    algo.Add(shape.wrapped, 0);
    algo.Projector(proj);
    algo.Update();
    algo.Hide();
    out = new oc.HLRBRep_HLRToShape(algo) as typeof out;
    const edges = (k: keyof Compounds): r.Edge[] => {
      const c = out[k]();
      const l = c.IsNull() ? [] : ((r.cast(c as never) as unknown as { edges: r.Edge[] }).edges ?? []);
      for (const e of l) oc.BRepLib.BuildCurves3d(e.wrapped);
      return l;
    };
    return { visible: pathsOf([...edges("VCompound"), ...edges("OutLineVCompound")]), tangent: pathsOf(edges("Rg1LineVCompound")), hidden: pathsOf([...edges("HCompound"), ...edges("OutLineHCompound")]) };
  } finally {
    proj.delete?.();
    algo.delete?.();
  }
}
