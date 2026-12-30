/** Zkoušky rozděleného jádra (VE28-11): načte zadané podoby jádra ve vláknu testu a postaví ukázkové díly. */
import fs from "node:fs";
import path from "node:path";
import { newFeature, type NewFeatureType } from "../defaults";
import { configureKernel, handleKernel, resetKernel } from "../kernel-ops";
import type { KernelReq } from "../kernel-protocol";
import { newPartDoc } from "../settings";
import type { CadDoc, Feature, SketchEntity } from "../types";
import type { SplitCore } from "./core-parts";

export const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
export const LIST = path.join(__dirname, "funkce-startu.json");
export const wasmBytes = () => fs.readFileSync(WASM);

/** nová instance jádra; `file` = jiný soubor místo celého jádra */
export async function kernelWith(o: { file?: string; split?: () => SplitCore }): Promise<void> {
  resetKernel();
  configureKernel({ locateFile: () => o.file ?? WASM, ...(o.split ? { split: o.split } : {}) });
  await ask({ op: "init" });
}

let seq = 0;
export async function ask(m: Record<string, unknown> & { op: string }): Promise<Record<string, unknown>> {
  let out: { ok?: boolean; result?: unknown; error?: string } = {};
  await handleKernel({ id: ++seq, ...structuredClone(m) } as unknown as KernelReq, (r) => void ("ok" in r && (out = r as typeof out)));
  if (!out.ok) throw new Error(`${m.op}: ${out.error}`);
  return out.result as Record<string, unknown>;
}

const part = (...f: [NewFeatureType, Partial<Feature>?][]): CadDoc => {
  const doc = newPartDoc();
  for (const [t, x] of f) doc.features = [...doc.features, newFeature(doc, t, x)];
  return doc;
};
const rect = (x: object = {}): SketchEntity => ({ id: "a", type: "rect", cx: 0, cy: 0, w: 60, h: 40, r: 0, angle: 0, ...x });
const line = (id: string, a: [number, number], b: [number, number]): SketchEntity => ({ id, type: "line", a, b });
const sketch = (plane: string, ...entities: SketchEntity[]): CadDoc => {
  const doc = newPartDoc();
  doc.features = [{ id: "s1", name: "Skica 1", type: "sketch", plane: { base: plane, offset: 0 } as never, entities }];
  doc.features = [...doc.features, newFeature(doc, "extrude")];
  return doc;
};

/** díly, které musí jít s první částí jádra */
export const FIRST: Record<string, CadDoc> = {
  prazdny: newPartDoc(),
  kvadr: part(["box"]),
  kvadrStred: part(["box", { size: [100, 80, 12.5], centered: true, position: [5, -3, 7] } as never]),
  valec: part(["cylinder"]),
  valecX: part(["cylinder", { axis: "X", radius: 5, height: 300 } as never]),
  koule: part(["sphere"]),
  kuzel: part(["cone"]),
  spicka: part(["cone", { radius2: 0, axis: "Y" } as never]),
  profil: sketch("XY", rect()),
  profilOblouk: sketch("XZ", rect({ r: 5, angle: 20 })),
  profilDira: sketch("YZ", rect(), { id: "b", type: "circle", cx: 5, cy: 0, r: 6 }),
  kruh: sketch("XY", { id: "b", type: "circle", cx: 5, cy: 0, r: 6 }),
  cary: sketch("XY", line("l1", [0, 0], [50, 0]), line("l2", [50, 0], [50, 20]), line("l3", [50, 20], [0, 30]), line("l4", [0, 30], [0, 0])),
};
/** díly, které potřebují celé jádro */
export const LATER: Record<string, CadDoc> = {
  dira: part(["box"], ["hole", { position: [20, 15, 20] } as never]),
  spojeni: part(["box"], ["cylinder", { position: [60, 20, 0] } as never]),
  zaobleni: part(["box"], ["fillet", { edges: [0, 1, 2] } as never]),
  srazeni: part(["cylinder"], ["chamfer", { edges: [0] } as never]),
  skorepina: part(["box"], ["shell", { faces: [5] } as never]),
};

/** otázky, které stránka posílá u nového dílu */
export async function visit(doc: CadDoc): Promise<unknown[]> {
  const b = (await ask({ op: "build", doc })) as { mesh?: { vertices: Float32Array; triangles: Uint32Array } | null; metrics?: unknown; status?: unknown };
  const out: unknown[] = [b.metrics ?? null, b.status ?? null, b.mesh ? [...b.mesh.vertices] : null, b.mesh ? [...b.mesh.triangles] : null];
  if (!b.mesh) return out;
  out.push(await ask({ op: "topology", doc }), await ask({ op: "check", doc }), await ask({ op: "validity", doc }), await ask({ op: "datumGfx", doc }), await ask({ op: "face", index: 0 }).catch((e: Error) => e.message));
  out.push(await ask({ op: "build", doc, light: true, meshQuality: "draft" }).then((r) => (r as { metrics?: unknown }).metrics ?? null));
  return JSON.parse(JSON.stringify(out, (k, v) => (k === "ms" ? undefined : v))) as unknown[]; // doby výpočtu se liší
}
