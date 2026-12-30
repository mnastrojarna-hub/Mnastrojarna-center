/**
 * Deník, který si CLI vede samo (KT28-20): běh bez `zakázka začít` dřív nenechal v dokumentu žádnou stopu, takže jeho původ nešel
 * doložit ani dodatečně. Teď každý dokument, který běh CLI založí nebo změní, nese deník provedených řádků (`CadDoc.autoJob`).
 *
 *  - Není to zakázka: `jobOf` / `activeJob` ho nevidí, takže se kvůli němu nic nezpřísní, nezastaví, nepřehrává ani neoznačí ve
 *    výstupech. Čtou ho jen `zakázka stav`, `zakázka ověřit`, `zakázka deník` a `mcad overit` (job.ts `journalOf`).
 *  - Obsahuje jen řádky, které běžely. Název, zadání ani cokoli, co uživatel neřekl, se nedoplňuje; dokument, který měl obsah už
 *    dřív, nedostane vymyšlený začátek – přehrání se pak liší a původ zůstane NEOVĚŘENO.
 *  - Hesla se do něj nezapisují a do sdíleného odkazu ani do vložené komponenty nejde (share.ts, assembly.ts).
 */
import { docHasContent } from "../draft/doc";
import type { Workspace } from "../engine/workspace";
import { appendJournal, jobOf, journalOf, newJobId, type CadJob, type JobKind, type JobLogEntry } from "../job";
import { genesisEntry } from "../job-genesis";
import { docsFingerprint } from "../job-start";
import { rulesFingerprint } from "../agent-strict-policy";
import type { CadDoc } from "../types";

export type AutoRun = {
  id: string;
  at: string;
  /** dokumenty záložek před během – beze změny deník nedostanou */
  before: ReadonlySet<CadDoc>;
  /** názvy dokumentů, které měly obsah už před během a deník ne */
  old: ReadonlySet<string>;
  /** založení prázdného dokumentu, nad kterým běh začal */
  genesis: JobLogEntry | null;
};

/** nejvíc řádků deníku zapsaných jedním během do všech dokumentů dohromady; nad ním jen do aktivního (stovky dílů z jednoho skriptu) */
const MAX_ROWS = 20_000;

const docsOf = (ws: Workspace): CadDoc[] => ws.tabs().flatMap((t) => ws.docOf?.(t.id) ?? []);

export function beginAutoJournal(ws: Workspace, now: number): AutoRun {
  const docs = docsOf(ws);
  const start = ws.present();
  const at = new Date(now).toISOString();
  return {
    id: newJobId(now),
    at,
    before: new Set(docs),
    old: new Set(docs.filter((d) => docHasContent(d) && !journalOf(d)).map((d) => d.name)),
    genesis: docHasContent(start) || journalOf(start) ? null : genesisEntry(start, at),
  };
}

/** heslo odkazu do deníku nepatří (řádek `sdílet` se nepřehrává, jeho znění k původu není potřeba) */
const noSecret = (s: string): string => s.replace(/(^|\s)(heslo|password|passwort|kennwort)\s+("[^"]*"|„[^“]*“|\S+)/giu, "$1$2 ***");
const clean = (r: JobLogEntry): JobLogEntry => ({ ...r, cmd: noSecret(r.cmd), ...(r.src ? { src: noSecret(r.src) } : {}) });

const kindOf = (d: CadDoc): JobKind => (d.kind === "assembly" ? "assembly" : d.kind === "draft" ? "drawing" : "model");

/** deník dokumentu doplněný o řádky běhu (dosavadní deník se nemění) */
export function autoJournal(d: CadDoc, run: AutoRun, rows: readonly JobLogEntry[]): CadJob {
  const had = d.autoJob;
  const job: CadJob = had
    ? { ...had, journal: [...had.journal] }
    : { v: 1, id: run.id, kind: kindOf(d), started: run.at, rules: rulesFingerprint(), docs: docsFingerprint(), journal: run.genesis && !run.old.has(d.name) ? [run.genesis] : [] };
  return appendJournal(job, rows.map(clean));
}

/** konec běhu: deník do dokumentů, které běh založil nebo změnil a které nemají zakázku (na místě, bez kroku historie) */
export function recordAutoJournal(ws: Workspace, run: AutoRun, rows: readonly JobLogEntry[]): void {
  if (!rows.length) return;
  const changed = docsOf(ws).filter((d) => !run.before.has(d) && !jobOf(d) && docHasContent(d));
  const docs = changed.length * rows.length > MAX_ROWS ? changed.filter((d) => d === ws.present()) : changed;
  for (const d of docs) d.autoJob = autoJournal(d, run, rows);
}

/** dokument uvnitř běhu s deníkem po nynější řádek (uložení, ověření a výpis deníku před koncem běhu) */
export const withAutoJournal = (d: CadDoc, run: AutoRun, rows: readonly JobLogEntry[]): CadDoc => (jobOf(d) ? d : { ...d, autoJob: autoJournal(d, run, rows) });
