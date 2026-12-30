/** STEP dílu s barvami podle tolerancí: názvy barev a legenda (volá asm-kernel.ts `paintStepOf`) */
import type { CadDoc } from "../types";
import { paintStep, type PaintRun } from "../w27barvy/step-paint";
import { tableTitle } from "./legend";
import { addStepLegend, stepText } from "./legend-step";
import { drawStepLegend, type Box3 } from "./legend-draw";
import { legendOf } from "./paint";
import { tableOf } from "./sig";
import { rowLabel } from "./table";

export function stepWithLegend(doc: CadDoc, bytes: Uint8Array, runs: readonly PaintRun[]): Uint8Array {
  const rows = legendOf(doc);
  const p = paintStep(bytes, runs, new Map(rows.map((r) => [r.color, stepText(rowLabel(r))])));
  return p.styled && rows.length ? addStepLegend(p.bytes, tableTitle(tableOf(doc)), rows.map((r) => ({ color: r.color, label: rowLabel(r), n: r.faces.length }))) : p.bytes;
}

/** táž legenda viditelně v prostoru vedle dílu (BD28-19); kreslí se až po zápisu tolerancí, který mění schéma souboru */
export function legendInStep(doc: CadDoc, bytes: Uint8Array, box: Box3): Uint8Array {
  const g = doc.mbd?.general;
  return drawStepLegend(bytes, box, tableTitle(tableOf(doc)), legendOf(doc).map((r) => ({ color: r.color, label: rowLabel(r), n: r.faces.length })), [g?.tol, g?.ra].filter(Boolean).join(" · "));
}
