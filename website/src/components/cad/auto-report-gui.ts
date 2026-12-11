/**
 * Vlna 25 a15 (4a.6 č. 3, A19): automatické hlášení ✗ / ⚠ prvku přidaného nebo upraveného MYŠÍ (formulář, strom, klik).
 * Jádro je v `cad/w25a15/gui-report.ts`; tady jen napojení na stránku: stejný zpravodaj stránky jako konzole a window.mncad
 * (`browserReporter`), cesta `gui`. Hlásí se jen stavba po úpravě v GUI (ne během běhu enginu ani po něm – ten hlásí sám).
 */
import { getLang } from "@/cad/i18n";
import type { BuildResult, CadDoc } from "@/cad/types";
import { GuiReportMemory, guiIssues, guiRun } from "@/cad/w25a15/gui-report";
import { browserReporter } from "./auto-report-browser";

const memory = new GuiReportMemory();
let engineEndAt = 0;

/** konec běhu enginu (konzole / API): jeho prvky hlásí běh sám */
export function noteEngineRun(doc: CadDoc): void {
  memory.noteEngineDoc(doc);
  engineEndAt = Date.now();
}

/**
 * Po stavbě dokumentu v GUI. `guiEditAt` = čas poslední úpravy z GUI (krok historie), `engineBusy` = běží engine.
 * Na pozadí – nic nečeká, chyba odeslání nic nezastaví (fronta v localStorage).
 */
export function guiBuildReport(doc: CadDoc, res: BuildResult, o: { guiEditAt: number; engineBusy: boolean; ms?: number }): void {
  if (o.engineBusy || !o.guiEditAt || o.guiEditAt <= engineEndAt) return;
  const issues = guiIssues(doc, res, memory.set);
  if (!issues.length) return;
  memory.noteReported(doc, issues);
  const { report, script } = guiRun(issues, getLang(), o.ms ?? 0);
  void browserReporter()
    .observe(report, { script, path: "gui" })
    .catch(() => undefined);
}
