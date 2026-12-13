/** `měřit díry` v enginu: slepé díry s rovinou vstupu prvku nad stěnou díry hlásí hloubku od roviny vstupu (hole-entry.ts). */
import type { MeasureKernel } from "../agent-measure-run";
import type { MeasureReport } from "../measure";
import type { CadDoc } from "../types";
import { withEntryPlanes } from "./hole-entry";

export async function holesFromEntryPlane(kernel: MeasureKernel, d: CadDoc, rep: MeasureReport): Promise<MeasureReport> {
  if (rep.kind !== "holes" || d.kind === "assembly" || !rep.holes.some((c) => !c.through && c.depth !== undefined)) return rep;
  if (rep.label) return rep; // komponenta sestavy (měří se jiný dokument)
  const body = await kernel.measure({ kind: "body", src: { kind: "part" }, label: "" }, { doc: d });
  if (body.kind !== "body") return rep;
  return { ...rep, holes: withEntryPlanes(d, rep.holes, body.body.bbox) };
}
