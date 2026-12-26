/** Vlna 24, kolo 4, stopa a – pomocník testů: textový program nad dokumentem v Node (bez jádra) – skica, entity, vazby, kóty, úpravy. */
import { parseAgentText } from "../agent";
import { applySketchOp } from "../agent-sketch";
import { applyEdit, type EditCtx } from "../agent-edit";
import { emptyDoc, type CadDoc, type Feature } from "../types";

export type Sk = Extract<Feature, { type: "sketch" }>;
export type TextRun = { doc: CadDoc; log: string[]; errors: string[] };

/** Provede řádky textových příkazů (skica, entity, vazby, kóty, úpravy skici); chyba řádku = položka `errors` (jako ✗ protokolu). */
export async function runText(text: string, doc0: CadDoc = emptyDoc("t"), ctx: EditCtx = {}): Promise<TextRun> {
  const prog = parseAgentText(text);
  let doc: CadDoc = { ...doc0, features: [...doc0.features] };
  const log: string[] = [];
  const errors = prog.errors.map((e) => `${e.line}: ${e.message}`);
  for (const op of prog.ops) {
    try {
      if (op.k === "feature") doc.features.push(op.feature);
      else if (op.k === "entities" || op.k === "constraints" || op.k === "dims") log.push(...applySketchOp(doc.features, op, ctx.openSketchId));
      else if (op.k === "edit") {
        const r = await applyEdit(doc, op.cmd, ctx, op.sketch);
        doc = r.doc;
        log.push(...r.log);
      } else throw new Error(`nečekaná operace ${op.k}`);
    } catch (e) {
      errors.push(`${op.line}: ${(e as Error).message}`);
    }
  }
  return { doc, log, errors };
}
export const sketchOf = (doc: CadDoc, i = -1): Sk => {
  const sks = doc.features.filter((f): f is Sk => f.type === "sketch");
  return sks[i < 0 ? sks.length + i : i];
};
