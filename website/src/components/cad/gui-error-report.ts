/**
 * Vlna 25, kolo 4 (stopa gui, A19 / HL-1): chyba ukázaná v GUI → automatické hlášení (`path=gui`, jedno na otisk
 * v relaci stránky). Inventář míst a tvar hlášení: cad/w25gui/gui-error-sites.ts. Zrušení uživatelem se nehlásí;
 * během textového běhu a 5 s po něm také ne (běh hlásí sám). Text chyby ani názvy se nepředávají.
 */
import { getLang } from "@/cad/i18n";
import { guiErrorRun, isUserCancel, type GuiSiteId } from "@/cad/w25gui/gui-error-sites";
import { browserReporter } from "./auto-report-browser";
import { scriptOwnsBuild } from "./gui-auto-report-browser";
import { noteBug, quiet } from "@/cad/w28hlaseni/quiet";

/** chyba místa `id` (inventář) ukázaná uživateli → hlášení; `e` jen kvůli rozpoznání zrušení */
export function reportGuiError(id: GuiSiteId, e?: unknown): void {
  try {
    if (isUserCancel(e) || scriptOwnsBuild()) return;
    const g = guiErrorRun(id, getLang());
    void browserReporter()
      .observe(g.report, { script: g.script, path: "gui" })
      .catch((bug0) => quiet(bug0, "gui-error-report.reportGuiError.2", undefined));
  } catch (bug0) {
    noteBug(bug0, "gui-error-report.reportGuiError");
    /* hlášení nikdy nezastaví práci */
  }
}
