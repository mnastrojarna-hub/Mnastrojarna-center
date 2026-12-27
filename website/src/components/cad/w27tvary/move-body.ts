/** TV27-05: posun a otočení jednoho z více těles úchopem v modelu. */
import { bodiesAt } from "@/cad/bodies";
import type { BuildResult, CadDoc, Vec3 } from "@/cad/types";
import { bodyBox, bodyGhost } from "./body-mesh";
import { setGhosts } from "./store";

const bodyOf = (doc: CadDoc, id: string, result: BuildResult | null) => {
  if (!result?.mesh || (result.bodies?.length ?? 0) < 2) return null;
  const i = doc.features.findIndex((f) => f.id === id);
  const name = i < 0 ? null : (doc.features[i].body ?? bodiesAt(doc, i).active);
  return result.bodies!.find((b) => b.name === name) ?? null;
};
export function bodyGizmo(doc: CadDoc, id: string, result: BuildResult | null): { box: [Vec3, Vec3] } | null {
  const b = bodyOf(doc, id, result);
  const box = b && bodyBox(result!.mesh!, b);
  return box ? { box } : null;
}
export function moveGhost(doc: CadDoc, id: string, result: BuildResult | null, m: ArrayLike<number>) {
  const b = bodyOf(doc, id, result);
  setGhosts("move", b ? [bodyGhost("move", result!.mesh!, b, "#E8862E", { opacity: 0.4, m })] : null);
}
