/**
 * Vlna 25 kolo 9 (stopa r24m, P3 ověření kola 8): `mncad serve` (HTTP POST /run) vrací i text předávací zprávy MNCADu.
 *
 * Běh s `předat` dostane v těle odpovědi pole `handover: { message, file, sha256 }` – stejný text jako `predani.txt` v CLI a
 * v odpovědi MCP `run`. Se složkou běhu (`--out`) se zpráva zapíše a podepíše do deníku předání (w25r24m/handover-seal.ts),
 * bez ní (paměťový běh) se jen vrátí. Běh bez `předat` pole nemá (a ve složce si deník zapíše stav modelu).
 */
import fs from "node:fs";
import path from "node:path";
import type { RunReport } from "../engine/protocol-types";
import { HANDOVER_FILE, handoverDataOf, handoverMessage } from "../w25h/handover-message";
import { handoverAfterRun } from "../w25h/answer-check";
import { sha256 } from "./handover-seal";
import { noteBug } from "../w28hlaseni/quiet";

export type ServeHandover = { message: string; file: string | null; sha256: string };

export function serveHandover(report: RunReport, outDir: string | null, root: string | null): ServeHandover | null {
  const d = handoverDataOf(report);
  if (outDir) {
    handoverAfterRun(report, null, outDir, root ?? outDir);
    if (!d) return null;
    const file = path.join(outDir, HANDOVER_FILE);
    try {
      const message = fs.readFileSync(file, "utf8");
      return { message, file, sha256: sha256(message) };
    } catch (bug0) {
      noteBug(bug0, "serve-handover.serveHandover");
      /* níže bez souboru */
    }
  }
  if (!d) return null;
  const message = handoverMessage(d, report.files, { path: (f) => f.name, j: report.agent?.header?.[0] ?? null, entries: report.entries });
  return { message, file: null, sha256: sha256(message) };
}
