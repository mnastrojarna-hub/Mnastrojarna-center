/**
 * Napojení automatického hlášení na klikání v GUI (vlna 25, kolo 2 – zbytek HL-1): po každé stavbě dokumentu v aplikaci
 * (formulář prvku, pás karet, úprava ve stromu) pošle NOVÉ ✗ / ⚠ prvků stejným zpravodajem jako konzole (`path=gui`);
 * pád stavby (ne zrušení) jako `run.crash`. Stavby během textového běhu (konzole, window.mncad) a do 5 s po něm se přeskočí – ty hlásí běh sám.
 */
import { guiBuildReport } from "@/cad/gui-auto-report";
import type { BuildResult, CadDoc } from "@/cad/types";
import { isCancelled } from "@/cad/kernel-client";
import { browserCrashReport, browserReporter } from "./auto-report-browser";
import { appRuns } from "./run-host";
import { buildWatchNow, crashText } from "./build-watch";
import { GuiReportMemory } from "@/cad/w25a15/gui-report";
import { quiet } from "@/cad/w28hlaseni/quiet";

const seen = new Set<string>();
/** otisky prvků z běhů enginu (konzole, window.mncad) – ty hlásí běh sám, ani po 5 s je GUI znovu nehlásí (vlna 25 a15) */
const engineMemory = new GuiReportMemory();

/** konec běhu enginu (konzole / API): jeho prvky hlásí běh sám */
export function noteEngineRun(doc: CadDoc): void {
  engineMemory.noteEngineDoc(doc);
}
/** stavba do této doby po konci textového běhu patří ještě jemu (výsledek běhu se v GUI přestaví) – hlásí ho běh */
const AFTER_SCRIPT_MS = 5_000;

/** stavba patří textovému běhu: běží, čeká, nebo právě skončil */
export function scriptOwnsBuild(now = Date.now()): boolean {
  return appRuns.list("script").some((e) => e.endedAt === undefined || now - e.endedAt < AFTER_SCRIPT_MS);
}

/** stavba z GUI skončila výsledkem `res` pro dokument `d` (klíč záložky `docKey`) */
export function guiBuildDone(d: CadDoc, res: BuildResult, docKey: string): void {
  if (scriptOwnsBuild()) return;
  const g = guiBuildReport(d, res, seen, docKey, engineMemory.set);
  if (!g) return;
  void browserReporter()
    .observe(g.report, { script: g.script, path: "gui" })
    .catch((bug0) => quiet(bug0, "gui-auto-report-browser.guiBuildDone", undefined));
}

/** stavba z GUI skončila výjimkou: zrušení uživatelem se nehlásí, pád jádra ano */
export function guiBuildFailed(e: unknown): void {
  // vlna 25 A06: pád jádra při stavbě nese záznam (prvek, fáze, revize, čas) – build-watch.ts
  const c = buildWatchNow()?.takeCrash();
  if (isCancelled(e) || scriptOwnsBuild()) return;
  browserCrashReport(c ? new Error(crashText(c)) : e, "", "gui");
}
