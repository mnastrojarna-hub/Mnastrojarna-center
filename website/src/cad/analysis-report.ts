/**
 * TXT-09: textový výsledek analýz nad sítí dílu (úkosy, tloušťka stěn, křivost) – jeden řádek, stejný v aplikaci
 * (agent-api-host.ts) i bez ní (CLI mncad, engine/ops/api.ts). Barevná mapa („zobrazit“) je jen v aplikaci.
 */
import { curvatureReport, draftReport, thicknessReport, type ApiCmd } from "./agent-api";
import { curvatureColors, wallThickness } from "./analysis";
import { draftAnalysis } from "./mold";
import type { MeshData } from "./types";

/** analýzy, které počítají jen ze sítě tělesa */
export type MeshAnalyzeCmd = Extract<ApiCmd, { kind: "analyze"; what: "draft" | "thickness" | "curvature" }>;

export const isMeshAnalyze = (c: ApiCmd): c is MeshAnalyzeCmd => c.kind === "analyze" && (c.what === "draft" || c.what === "thickness" || c.what === "curvature");

/** řádek výsledku s ✓ / ✗ (tloušťka nezměřená = ✗) */
export function meshAnalysisLine(cmd: MeshAnalyzeCmd, mesh: MeshData): string {
  if (cmd.what === "draft") return "✓ " + draftReport(draftAnalysis(mesh, cmd.dir, cmd.min), cmd.dir, cmd.min);
  if (cmd.what === "thickness") {
    const w = wallThickness(mesh, cmd.limit);
    return (w.avg > 0 ? "✓ " : "✗ ") + thicknessReport(w, cmd.limit);
  }
  return "✓ " + curvatureReport(curvatureColors(mesh));
}
