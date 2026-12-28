/**
 * Výstupy závěru běhu bez dvojího zápisu (vlna 25 kolo 3): skript s `export step` zapsal „X.step“ a závěr běhu
 * (`--formats auto` / výslovné formáty) pak téhož dílu zapsal ještě „X (2).step“ – dva soubory jednoho modelu, agent neví,
 * který předat. STEP téhož dokumentu a TÉŽE revize modelu (`modelRev`), zapsaný už během skriptu, se v závěru nezapíše znovu.
 * Formáty bez revize modelu v záznamu (PDF – list se mohl změnit, .mncad – nese i výkresy a deník) se zapisují vždy.
 */
import type { CadDoc } from "../types";
import type { FileSink, OutWrite } from "../engine/host";
import type { OutFile } from "../engine/protocol-types";
import { modelRev } from "../engine/result-key";
import { noteBug } from "../w28hlaseni/quiet";

const SAME_REV_FORMATS = new Set(["step"]);

/** výstup formátu `fmt` dokumentu `doc` už tento běh zapsal pro nynější revizi modelu */
export function writtenThisRun(written: readonly OutFile[], doc: CadDoc, fmt: string): boolean {
  if (!SAME_REV_FORMATS.has(fmt)) return false;
  const rev = modelRev(doc);
  return written.some((f) => f.format === fmt && f.doc === doc.name && f.modelRev === rev);
}

/** formáty, které má dokument v běhu jako JEDEN soubor (PDF všech listů, model) – závěr běhu je zapíše pod týmž názvem */
const ONE_FILE_FORMATS = new Set(["pdf", "step", "stp", "stl", "mncad"]);

/**
 * Zápis závěru běhu (`--formats`) bez druhé kopie (vlna 25 kolo 4, A13 bod 4 – T01: `Priruba_vykres.pdf` ze skriptu
 * a `Příruba výkres.pdf` ze závěru): zapsal-li skript tohoto běhu PDF / STEP / STL / .mncad dokumentu právě jednou, závěr
 * ho zapíše pod TÝMŽ názvem – soubor se nahradí posledním stavem běhu (cli/file-sink.ts, `memoryFileSink({ replace })`).
 * Víc souborů téhož formátu (výkresy po sadách) se nesjednocuje.
 */
export function runAliasSink(target: FileSink, written: () => readonly OutFile[], prior?: () => readonly { name: string; doc: string; format: string }[]): FileSink {
  return {
    write(f: OutWrite) {
      if (!ONE_FILE_FORMATS.has(f.format)) return target.write(f);
      let same: readonly { name: string }[] = written().filter((x) => x.doc === f.doc && x.format === f.format);
      // vlna 25 kolo 8 (jobfix): běh bez vlastního souboru téhož formátu (MCP `export` po `předat`) – název platný ve složce
      if (!same.length && prior) same = prior().filter((x) => x.doc === f.doc && x.format === f.format);
      return target.write(same.length === 1 && same[0].name !== f.name ? { ...f, name: same[0].name } : f);
    },
  };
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
  } catch (bug0) {
    noteBug(bug0, "out-dedupe.proveForOutputs");
    /* štítek zůstane podle dokumentu (NEOVĚŘENO) */
  }
}
