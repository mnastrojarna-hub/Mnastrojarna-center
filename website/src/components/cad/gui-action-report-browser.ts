/**
 * Napojení automatického hlášení na chyby ostatních akcí GUI (vlna 25, kolo 3 – stopa hook): export, import, výkres.
 * Stejný zpravodaj stránky jako konzole a stavba prvků (`path=gui`); během textového běhu a 5 s po něm se nehlásí
 * (běh hlásí sám). Text chyby ani názvy souborů se nepředávají – viz cad/w25hook/gui-action-report.ts.
 */
import { getLang } from "@/cad/i18n";
import { guiActionRun, isErrorMessage, type GuiActionInfo } from "@/cad/w25hook/gui-action-report";
import { browserReporter } from "./auto-report-browser";
import { scriptOwnsBuild } from "./gui-auto-report-browser";

/** chyba akce GUI (export / import / výkres) → hlášení (jednou na otisk v relaci stránky) */
export function reportGuiAction(a: GuiActionInfo): void {
  try {
    if (scriptOwnsBuild()) return;
    const g = guiActionRun(a, getLang());
    void browserReporter()
      .observe(g.report, { script: g.script, path: "gui" })
      .catch(() => undefined);
  } catch {
    /* hlášení nikdy nezastaví práci */
  }
}

/** hláška výkresového prostředí: ✗ → hlášení (bez textu hlášky) */
export function reportDrawingMessage(m: string): void {
  if (isErrorMessage(m)) reportGuiAction({ action: "drawing", phase: "zprava" });
}
