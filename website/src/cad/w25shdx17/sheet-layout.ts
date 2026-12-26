/**
 * Vlna 25 kolo 17 (shdx, S17-10): rozvin plechu z dokumentu pro aplikaci i CLI (dřív jen v components/cad/ext/sheetmetal-ui.tsx,
 * takže `akce sheet.dxf`, `akce tabulka ohybů` a `svar tabulka` v CLI daly ✗ host.app-only a rozvin pro laser z CLI nešel).
 *
 * Hrany ohybů se dopočítají z topologie tělesa před každým prvkem (stejný klient jádra – v aplikaci Web Worker, v CLI
 * in-process), plochy pro tvářené prvky a křížový zlom také. Po dopočtu se jádru vrátí celý dokument (výběr, měření).
 */
import { flatLayout, type EdgeGeom, type EdgeResolver, type FaceResolver, type FlatLayout } from "../ext/sheetmetal-flat";
import type { TopologyResult } from "../kernel-protocol";
import type { CadDoc } from "../types";

export type LayoutKernel = { topology(doc: CadDoc): Promise<TopologyResult | null>; build(doc: CadDoc): Promise<unknown> };

export async function sheetLayout(doc: CadDoc, k: LayoutKernel): Promise<FlatLayout> {
  const topo = new Map<number, Promise<TopologyResult | null>>();
  const topoAt = (fi: number) => {
    if (!topo.has(fi)) topo.set(fi, k.topology({ ...doc, features: doc.features.slice(0, fi) }).catch(() => null));
    return topo.get(fi)!;
  };
  const resolve: EdgeResolver = async (fi, ei) => {
    const f = doc.features[fi];
    if (!f || f.type !== "ext") return null;
    const edges = (f.data.edges as number[] | undefined) ?? [];
    const geom = (f.data.edgeGeom as (EdgeGeom | null)[] | undefined) ?? [];
    const stored = geom[edges.indexOf(ei)];
    if (stored) return stored;
    const e = (await topoAt(fi))?.edges[ei];
    if (!e?.center || !e.dir || !e.length || (e.curve && !/line/i.test(e.curve))) return null;
    const h = e.length / 2;
    return { a: [e.center[0] - e.dir[0] * h, e.center[1] - e.dir[1] * h, e.center[2] - e.dir[2] * h], b: [e.center[0] + e.dir[0] * h, e.center[1] + e.dir[1] * h, e.center[2] + e.dir[2] * h] };
  };
  const resolveFace: FaceResolver = async (fi, fx) => {
    const fc = (await topoAt(fi))?.faces[fx];
    return fc?.planar && fc.center && fc.normal ? { origin: fc.center, normal: fc.normal } : null;
  };
  try {
    return await flatLayout(doc, resolve, doc.features.length, resolveFace);
  } finally {
    // jádro po dopočtu drží těleso zkrácené historie – vrátit model celého dílu (výběr ploch, měření)
    if (topo.size) await k.build(doc).catch(() => null);
  }
}

/** bezpečný název souboru rozvinu (stejný jako tlačítko aplikace) */
export const flatFileBase = (s: string) =>
  (s || "rozvin")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\w.-]+/g, "_")
    .slice(0, 60);
