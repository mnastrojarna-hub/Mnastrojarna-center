/**
 * Deník zakázky z akcí GUI (vlna 25, kolo 3 – souhra A15 myší × doklad původu A10). Deník dosud plnil jen textový běh
 * (engine/run.ts → job-run.ts); prvek přidaný dialogem (Díra, Pole, Vysunout…) nebo tlačítkem výkresu do deníku nepřibyl,
 * přehrání pak nevytvořilo stejný model a práce myší nikdy nedostala štítek NATIVNÍ (předat = BLOKOVÁNO).
 *
 * Akce GUI se zapíše jako textové příkazy z převodníku dokumentu (`docToScript`): skript dokumentu PO akci se porovná se
 * skriptem PŘED ní a do deníku se zapíše jen PŘÍRŮSTEK. Přehrání jsou tak přesně příkazy, které by uživatel napsal sám.
 * Řádky z GUI nesou `gui: true`; další akce GUI smí upravit jen tento konec deníku (úprava prvku, který GUI právě přidalo,
 * např. formulář po OK). Úprava starších prvků (z textového běhu), smazání nebo přeřazení přírůstkem není → do deníku nic,
 * přehrání nesouhlasí a výstup dostane NEOVĚŘENO. Žádné „vyprání“ cizího modelu: co nebylo v deníku před akcí, se do něj
 * akcí GUI nedostane – zapisuje se jen to, co akce přidala.
 */
import { docToScript } from "./doc-script";
import { fnv8 } from "./agent-strict-policy";
import { activeJob, appendJournal, type CadJob, type JobLogEntry } from "./job";
import { replayScript } from "./provenance";
import type { CadDoc } from "./types";

/** řádky skriptu dokumentu bez komentářů a prázdných řádků (stejné volby PŘED i PO akci) */
function scriptLines(doc: CadDoc): string[] | null {
  try {
    return docToScript(doc, { names: "all", comments: false })
      .text.split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"));
  } catch {
    return null;
  }
}

const text = (e: JobLogEntry) => (e.src ?? e.cmd).trim();
const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((l, i) => l === b[i]);

export type GuiJournal = { job: CadJob | null; rows: string[]; reason: null | "edit" | "unscriptable" };

const fpOf = (lines: readonly string[]) => fnv8(lines.join("\n"));

/**
 * Zakázka s novým deníkem za akci GUI `prev → next` (jen díl s aktivní zakázkou téhož id; textový běh si deník píše sám
 * a do aplikace se vrací přes `commitRaw`). `job` = null → deník beze změny; `reason` = proč akci zapsat nešlo.
 *
 * Konec deníku z GUI se při každé akci GUI přepíše celý podle skriptu dokumentu PO akci (od základu `guiBase` – skript
 * dokumentu před první akcí GUI). Úprava prvku, který GUI přidalo, i průběžná úprava bez kroku historie (pole formuláře)
 * se tak v deníku projeví; základ (z textového běhu) se změnit nesmí.
 */
export function guiJournal(prev: CadDoc, next: CadDoc, at: string): GuiJournal {
  const none: GuiJournal = { job: null, rows: [], reason: null };
  if (prev === next) return none;
  const jp = activeJob(prev);
  const jn = activeJob(next);
  if (!jp || !jn || jn.id !== jp.id) return none;
  if (jn.journal !== jp.journal && !same(jn.journal.map(text), jp.journal.map(text))) return none; // deník změnil někdo jiný
  if ((next.kind ?? "part") !== "part" || (prev.kind ?? "part") !== "part") return none;
  if (next.features === prev.features && next.drawings === prev.drawings) return none; // pohled, výběr, metadata
  const b = scriptLines(next);
  if (!b) return { ...none, reason: "unscriptable" };
  // konec deníku: řádky z GUI a mezi nimi řádky, které přehrání vynechá (`zakázka ověřit`, `stav`, export, ✗) – ty zůstanou
  const replayed = (e: JobLogEntry) => replayScript([e]).lines > 0;
  let start = jp.journal.length;
  while (start > 0 && (jp.journal[start - 1].gui || !replayed(jp.journal[start - 1]))) start--;
  while (start < jp.journal.length && !jp.journal[start].gui) start++; // konec začíná prvním řádkem z GUI
  const keep = jp.journal.slice(start).filter((e) => !e.gui);
  const J = [...jp.journal.slice(0, start), ...keep, ...jp.journal.slice(start).filter((e) => e.gui)];
  let k = J.length - start - keep.length;
  const tail = J.slice(J.length - k).map(text);
  let baseN: number;
  const g = jp.guiBase;
  if (k > 0 && g && g.n <= b.length && fpOf(b.slice(0, g.n)) === g.fp) baseN = g.n;
  else {
    const a = scriptLines(prev);
    if (!a) return { ...none, reason: "unscriptable" };
    if (same(a, b)) return none;
    // konec z GUI bez platného základu: smí se nahradit, jen když odpovídá konci skriptu PŘED akcí
    if (k > a.length || !same(a.slice(a.length - k), tail)) k = 0;
    baseN = a.length - k;
    if (b.length < baseN || !same(b.slice(0, baseN), a.slice(0, baseN))) return { ...none, reason: "edit" };
  }
  const rows = b.slice(baseN);
  if (same(rows, J.slice(J.length - k).map(text))) return none;
  const job: CadJob = { ...jp, journal: J.slice(0, J.length - k), guiBase: { n: baseN, fp: fpOf(b.slice(0, baseN)) } };
  appendJournal(job, rows.map((cmd) => ({ line: null, at, cmd, result: "ok" as const, gui: true as const })));
  return { job, rows, reason: null };
}

/**
 * Dokument po akci GUI s deníkem zakázky (zakázka se zkopíruje – `prev` i stavy Zpět zůstanou beze změny, Zpět tak vrátí
 * i deník). Bez aktivní zakázky nebo bez přírůstku vrací `next` beze změny.
 */
export function withGuiJournal(prev: CadDoc, next: CadDoc, now: () => number = Date.now): CadDoc {
  const g = guiJournal(prev, next, new Date(now()).toISOString());
  return g.job ? ({ ...next, job: g.job } as CadDoc) : next;
}

/**
 * Akce GUI, která má přesný textový ekvivalent (např. „Doplnit vše“ v panelu Kontrola kót = `výkres dokótovat`): zapíše
 * se jako běžný řádek deníku (jako napsaný příkaz, ne `gui`). Doklad původu ho přehraje; když přehrání nedá stejné kóty,
 * výstup dostane NEOVĚŘENO s důvodem – nikdy falešné NATIVNÍ.
 */
export function withJournalCmds(doc: CadDoc, cmds: readonly string[], now: () => number = Date.now): CadDoc {
  const job = activeJob(doc);
  if (!job || !cmds.length || (doc.kind ?? "part") !== "part") return doc;
  const at = new Date(now()).toISOString();
  const copy: CadJob = { ...job, journal: [...job.journal] };
  appendJournal(copy, cmds.map((cmd) => ({ line: null, at, cmd, result: "ok" as const })));
  return { ...doc, job: copy } as CadDoc;
}
