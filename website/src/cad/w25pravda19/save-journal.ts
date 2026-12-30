/**
 * Vlna 25 kolo 19 (stopa pravda, N19-17): `uložit` uvnitř běhu = stejná revize modelu, deníku a exportu.
 *
 * Nález: deník zakázky se do dokumentu připisoval až NA KONCI běhu (engine/job-run.ts `recordRunJournal`), takže `uložit`
 * v půli běhu zapsal model nynějšího stavu, ale deník bez řádků tohoto běhu (16 řádků místo 24 u exportu téhož běhu).
 * Ověření výstupu z uloženého projektu (`zakázka ověřit "výstup" "projekt.mcad"`, `mcad overit`) pak přehrálo starší
 * deník a selhalo – model a historie v souboru nepatřily k téže revizi.
 *
 * Teď běh enginu zaregistruje svůj průběžný deník (`registerRunJournal`) a `uložit` / `export mcad` zapíše dokument s deníkem
 * až po NYNĚJŠÍ řádek včetně (`docWithRunJournal`) – stejné řádky, jaké běh připíše na konci. Dokument běhu se nemění
 * (kopie jen pro soubor), takže konec běhu nepřipíše nic dvakrát.
 */
import type { AgentOp } from "../agent";
import type { CadDoc } from "../types";
import type { Entry } from "../engine/protocol-types";
import { journalRows, recordRunJournal } from "../engine/job-run";
import { jobOf } from "../job";
import { saveRefused } from "../w26menu/refused-sheet";
import { withAutoJournal, type AutoRun } from "../w28denik/auto-journal";

type RunJournal = { ops: readonly AgentOp[]; entries: () => readonly Entry[]; srcLines: readonly string[]; startedAt: string; startLine: number | null; now: () => number; /** pracovní prostor běhu – zamítnuté změny výkresu do souboru (AU26-03) */ ws?: object; /** deník, který si CLI vede samo (KT28-20) */ auto?: AutoRun };
const runs = new WeakMap<object, RunJournal>();

/** běh enginu: průběžný deník pod klíčem builderu protokolu (`ctx.report`) */
export function registerRunJournal(report: object, j: RunJournal): void {
  runs.set(report, j);
}

/** dokument k uložení: deník zakázky doplněný o řádky tohoto běhu až po řádek `line` včetně (bez běhu / zakázky beze změny) */
export function docWithRunJournal(report: object, doc: CadDoc, line: number | null): CadDoc {
  const j = runs.get(report);
  if (!j || line === null || (!jobOf(doc) && !j.auto)) return doc;
  const ops = j.ops.filter((o) => o.line <= line);
  if (!ops.length) return doc;
  if (j.auto && !jobOf(doc)) return withAutoJournal(doc, j.auto, journalRows(ops, j.entries(), j.srcLines, new Date(j.now()).toISOString(), null));
  const copy = structuredClone(doc);
  const startLine = j.startLine !== null && j.startLine <= line ? j.startLine : null;
  recordRunJournal(copy, journalRows(ops, j.entries(), j.srcLines, new Date(j.now()).toISOString(), null), j.startedAt, startLine);
  if (j.ws) saveRefused(j.ws, report, [], copy, j.srcLines);
  return copy;
}
