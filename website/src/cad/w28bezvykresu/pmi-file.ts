/** Plochy souboru STEP jednoho dílu v pořadí ploch modelu (F1 …) s reprezentací a tvarem výrobku, ke kterým patří – společné pro zápis i čtení tolerancí. */
import { isRef, parseBody, partOf, type StepIndex, type StepVal } from "../formats/step-tree";
import { fileItems } from "../w27barvy/step-items";

export const refOf = (v: StepVal | undefined): number => (v !== undefined && isRef(v) ? v.ref : -1);
export const refList = (v: StepVal | undefined): number[] => (Array.isArray(v) ? v.map(refOf).filter((x) => x > 0) : []);

export type FileFace = { id: number; /** SHAPE_REPRESENTATION s tělesem */ rep: number; /** PRODUCT_DEFINITION_SHAPE */ pds: number; ctx: number };

export function fileFaces(ix: StepIndex): FileFace[] {
  const sdr = (ix.byType.get("SHAPE_DEFINITION_REPRESENTATION") ?? []).map((id) => parseBody(ix, id)).map((a) => ({ pds: refOf(a[0]), rep: refOf(a[1]) }));
  const links = (ix.byType.get("SHAPE_REPRESENTATION_RELATIONSHIP") ?? []).map((id) => parseBody(ix, id)).map((a) => [refOf(a[2]), refOf(a[3])]);
  const reps = sdr.flatMap((s) => [s.rep, ...links.flatMap(([a, b]) => (a === s.rep ? [b] : b === s.rep ? [a] : []))].map((rep) => ({ rep, pds: s.pds, items: new Set(refList(parseBody(ix, rep)[1])) })));
  return fileItems(ix).flatMap((it) => {
    const r = reps.find((x) => x.items.has(it.id));
    return it.faces.map((id) => ({ id, rep: r?.rep ?? -1, pds: r?.pds ?? -1, ctx: it.ctx }));
  });
}

/** délková jednotka kontextu (v souborech MCADu milimetr); -1 = kontext ji neuvádí */
export function lengthUnit(ix: StepIndex, ctx: number): number {
  const units = refList(partOf(ix, ctx, "GLOBAL_UNIT_ASSIGNED_CONTEXT")?.[0]);
  return units.find((u) => partOf(ix, u, "LENGTH_UNIT")) ?? -1;
}
