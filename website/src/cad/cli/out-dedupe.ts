/**
 * Výstupy závěru běhu bez dvojího zápisu (vlna 25 kolo 3): skript s `export step` zapsal „X.step“ a závěr běhu
 * (`--formats auto` / výslovné formáty) pak téhož dílu zapsal ještě „X (2).step“ – dva soubory jednoho modelu, agent neví,
 * který předat. STEP téhož dokumentu a TÉŽE revize modelu (`modelRev`), zapsaný už během skriptu, se v závěru nezapíše znovu.
 * Formáty bez revize modelu v záznamu (PDF – list se mohl změnit, .mncad – nese i výkresy a deník) se zapisují vždy.
 */
import type { CadDoc } from "../types";
import type { OutFile } from "../engine/protocol-types";
import { modelRev } from "../engine/result-key";

const SAME_REV_FORMATS = new Set(["step"]);

/** výstup formátu `fmt` dokumentu `doc` už tento běh zapsal pro nynější revizi modelu */
export function writtenThisRun(written: readonly OutFile[], doc: CadDoc, fmt: string): boolean {
  if (!SAME_REV_FORMATS.has(fmt)) return false;
  const rev = modelRev(doc);
  return written.some((f) => f.format === fmt && f.doc === doc.name && f.modelRev === rev);
}

/**
 * Štítek původu výstupů, které zapisuje závěr běhu (`--formats`), ne skript: dokument se zakázkou se před zápisem přehraje
 * (engine/provenance-replay.ts `ensureProof`, deník už nese řádky tohoto běhu) – jinak by STEP závěru nesl NEOVĚŘENO a hlavička
 * J jiný původ než týž STEP z `export step` (vlna 25 kolo 3, A13). Selhání přehrání výstup nezastaví: štítek pak zůstane
 * NEOVĚŘENO s důvodem.
 */
export async function proveForOutputs(host: import("../engine/host").EngineHost, ws: import("../engine/workspace").Workspace, doc: CadDoc): Promise<void> {
  const { jobOf } = await import("../job");
  const { docImports } = await import("../provenance");
  if (!jobOf(doc) && !docImports(doc).length) return;
  try {
    const { ensureProof } = await import("../engine/provenance-replay");
    await ensureProof(host, ws, doc);
  } catch {
    /* štítek zůstane podle dokumentu (NEOVĚŘENO) */
  }
}
