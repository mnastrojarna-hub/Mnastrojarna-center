/**
 * Vlna 25 kolo 18 (stopa pravda): napojení zdroje hodnot (value-source.ts) na verdikt A21 `předat` – jediné místo, které
 * volá w25gui/brief-op.ts (jedna cesta pro konzoli, CLI, HTTP, MCP i řádek JSON).
 */
import type { CadDoc } from "../types";
import type { BriefVerdict } from "../w25gui/brief-check";
import type { BriefModelCheck } from "../w25a21/brief-model";
import { materialDeclaredMissing } from "../w25verd17/material-missing";
import { sourceGaps, sourceVerdict } from "./value-source";

export function pravdaVerdict(v: BriefVerdict, i: { briefs: readonly string[]; doc: CadDoc; mc: BriefModelCheck; model: readonly { values: number[] }[]; prodSheet: boolean; sourceNums: readonly number[] }): void {
  if (!i.briefs.length) return;
  const gaps = sourceGaps({
    briefs: i.briefs,
    doc: i.doc,
    measured: i.mc.measured,
    sourced: [...i.sourceNums, ...i.mc.extra],
    prodSheet: i.prodSheet,
    modelValues: [...i.model.flatMap((m) => m.values), ...(i.mc.realized ?? [])],
    discretion: v.discretion,
    materialDeclared: materialDeclaredMissing(i.briefs).length > 0,
  });
  sourceVerdict(v, gaps);
}
