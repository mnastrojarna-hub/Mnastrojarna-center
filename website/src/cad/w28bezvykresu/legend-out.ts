/** STEP dílu s barvami podle tolerancí: názvy barev a legenda (volá asm-kernel.ts `paintStepOf`) */
import type { CadDoc } from "../types";
import { paintStep, type PaintRun } from "../w27barvy/step-paint";
import { tableTitle } from "./legend";
import { addStepLegend, stepText } from "./legend-step";
import { legendOf } from "./paint";
import { tableOf } from "./sig";
import { rowLabel } from "./table";

export function stepWithLegend(doc: CadDoc, bytes: Uint8Array, runs: readonly PaintRun[]): Uint8Array {
  const rows = legendOf(doc);
  const p = paintStep(bytes, runs, new Map(rows.map((r) => [r.color, stepText(rowLabel(r))])));
  return p.styled && rows.length ? addStepLegend(p.bytes, tableTitle(tableOf(doc)), rows.map((r) => ({ color: r.color, label: rowLabel(r), n: r.faces.length }))) : p.bytes;
}
