/**
 * Export 3D modelu v aplikaci jako úloha RunTrackeru (vlna 22, bod 22h): menu Soubor › Export i `window.mncad.exportFile`.
 *
 *  * úloha se řadí do téže fronty jako textové běhy (run-host.ts `appRuns`) – nikdy neexportuje rozpracovaný stav běhu;
 *  * fáze (engine/export-job.ts): přestavba modelu → převod → kontrola zpětným načtením (STEP / BREP – stejná kontrola jako
 *    textové `export step`) → zápis / stažení; čas, průběh po prvcích, výsledek a revize modelu zůstanou v seznamu Exporty;
 *  * zrušená nebo odmítnutá úloha cílový soubor nezapíše; prázdný soubor (0 B), který založil dialog, se odstraní, existující
 *    soubor s daty zůstane beze změny (export-discard.ts, vlna 25 kolo 2).
 *
 * Bez Reactu – závislosti (jádro, zápis, dialog) dodá aplikace, testy dodají náhrady (export-run.test.ts).
 */
import { tr } from "@/cad/i18n";
import { exportModelRev, runExportJob, type ExportFormat3d, type ExportJobResult } from "@/cad/engine/export-job";
import type { KernelApi } from "@/cad/engine/kernel";
import { inputRevOf, isRunCancelled, type RunHandle, type RunSource, type RunTracker } from "@/cad/engine/run-queue";
import { modelId, recordExport } from "@/cad/doc-outputs";
import type { CadDoc, ExportRecord } from "@/cad/types";
import { discardEmptyTarget, discardNote } from "./export-discard";

/** cíl zápisu z dialogu „Uložit jako“ (`handle` = File System Access API, null = stažení do složky Stažené) */
export type ExportTarget = { name: string; handle: unknown | null };

export type ExportRunDeps = {
  kernel: Pick<KernelApi, "check" | "exportFile" | "exportStats">;
  /** dokument a jeho klíč v okamžiku startu úlohy (po doběhnutí dřívějších běhů) */
  doc(): CadDoc;
  docKey(): string;
  /** zápis dat do cíle (FS Access / stažení) */
  write(target: ExportTarget, data: Uint8Array): Promise<void>;
  /** zrušení výpočtu v jádře (běžící převod / přestavba) */
  cancelKernel(): void;
  /** odběr průběhu jádra (prvek k z n) po dobu úlohy */
  onProgress?(fn: (p: { index: number; total: number; name?: string } | null) => void): () => void;
};

/**
 * Úloha exportu ve frontě. `target` = cíl z dialogu (vybraný PŘED zařazením – uživatelské gesto), null = data jen volajícímu
 * (`window.mncad.exportFile`). Výsledek: data, kontrola, revize modelu, časy fází; zrušeno → `RunCancelled`.
 */
export function exportRun(tracker: RunTracker, o: { format: ExportFormat3d; label: string; source: RunSource; target: ExportTarget | null }, deps: ExportRunDeps): RunHandle<ExportJobResult<number>> {
  const h = tracker.enqueue({ kind: "export", source: o.source, label: o.label, onCancel: () => deps.cancelKernel() }, async (ctl) => {
    const d = deps.doc();
    const key = deps.docKey();
    ctl.set({ doc: d.name, docKey: key, inputRev: inputRevOf(key, d), result: { format: o.format, ...(o.target ? { file: o.target.name } : {}), modelRev: exportModelRev(d) } });
    const off = deps.onProgress?.((p) => p && ctl.progress(p.index, p.total, p.name));
    try {
      const r = await runExportJob(d, o.format, {
        kernel: deps.kernel,
        signal: ctl.signal,
        phase: (p) => ctl.phase(p),
        write: async (data) => {
          if (o.target) await deps.write(o.target, data);
          return data.length;
        },
      });
      const written = r.data !== null;
      ctl.set({ result: { ok: written && (!r.check || r.check.ok), bytes: r.data?.length ?? 0, modelRev: r.modelRev, written, ...(!written ? { note: tr("soubor nebyl zapsán") } : {}), ...(r.check ? { check: { ok: r.check.ok, text: r.check.line.replace(/^[✓⚠✗ℹ]\s*/, ""), ...(r.check.level === "note" ? { note: true } : {}) } } : {}) } });
      if (!written) {
        const how = await discardEmptyTarget(o.target);
        ctl.set({ result: { note: discardNote(how), ...(how === "removed" ? { removed: true } : {}) } });
        ctl.finish("error");
      }
      return r;
    } catch (e) {
      const how = await discardEmptyTarget(o.target);
      ctl.set({ result: { ok: false, written: false, note: discardNote(how), ...(how === "removed" ? { removed: true } : {}) } });
      throw e;
    } finally {
      off?.();
    }
  });
  // Úloha zrušená ve frontě nedostala možnost zapsat výsledek.
  h.done.catch((e) => {
    if (!isRunCancelled(e) || h.entry.startedAt !== undefined) return;
    void discardEmptyTarget(o.target).then((how) => tracker.update(h.id, { result: { ok: false, written: false, note: discardNote(how), ...(how === "removed" ? { removed: true } : {}) } }));
  });
  return h;
}

/**
 * Záznam dokončeného exportu do dokumentu `cur` (vlna 22, body 12 a 22h). Úloha exportovala dokument `job.doc` (stav při jejím
 * startu); uživatel mohl model během převodu změnit. Záznam proto nese revizi a otisk EXPORTOVANÉHO modelu (ne `cur`) – soubor
 * ze starší revize se ukáže jako zastaralý, nikdy jako „odpovídá modelu“ – a celý záznam úlohy (id, stav, čas, fáze, kontrola),
 * který zůstane s dokumentem i po zavření relace. `changed` = model se během exportu změnil (hláška, žádná lišta ✓).
 */
export function recordExportJob(cur: CadDoc, o: { format: string; file: string; job: ExportJobResult<unknown>; id?: string; ms?: number }): { doc: CadDoc; rec: ExportRecord; changed: boolean } {
  const c = o.job.check;
  const ms = o.ms ?? o.job.phases.reduce((a, p) => a + p.ms, 0);
  const { doc, rec } = recordExport(cur, {
    what: "model",
    format: o.format,
    file: o.file,
    from: o.job.doc,
    job: { ...(o.id ? { id: o.id } : {}), state: "done", ms, phases: o.job.phases.map((p) => ({ phase: p.phase, ms: p.ms })), ...(c ? { check: { ok: c.ok, text: c.line.replace(/^[✓⚠✗ℹ]\s*/, "") } } : {}) },
  });
  return { doc, rec, changed: modelId(cur).sig !== modelId(o.job.doc).sig };
}
