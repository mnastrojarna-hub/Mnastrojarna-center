/**
 * Vlna 25 kolo 16 (cli, CLI16-03): přerušení (Ctrl+C / SIGTERM), časový limit a limit paměti ukončí vlákno běhu
 * `worker.terminate()` – dřív se ztratil celý rozpracovaný stav: výstup bez hlavičky J a P, žádná relace
 * (`--resume` → syrové ENOENT), v zakázce prázdný dokument.
 *
 * Teď vlákno po dokončené operaci (nejvýš jednou za `SNAP_MS`) pošle hlídači snímek: relaci (`session.mncad-ws`, včetně
 * rozpracovaného dokumentu a řádků deníku zakázky za dokončené řádky) a dokument pro hlavičku J. Při zásahu hlídač
 * k protokolu připojí J a P (`P` = jak pokračovat) a CLI snímek uloží jako `session.mncad-ws` – další běh pokračuje
 * `--resume` od prvního nedokončeného řádku. Bez snímku (zásah před první dokončenou operací) P řekne „spusť znovu“.
 */
import { tr } from "../i18n";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { journalRows, recordRunJournal } from "../engine/job-run";
import { attachAgentState } from "../engine/agent-state";
import type { AgentOp } from "../agent";
import type { CadDoc } from "../types";
import type { Entry, RunReport } from "../engine/protocol-types";
import { quiet } from "../w28hlaseni/quiet";

/** nejkratší odstup snímků (ms) – snímek je JSON relace, u velkého dílu desítky ms */
export const SNAP_MS = 1000;

export type RunSnap = { line: number; session: Uint8Array; doc: CadDoc };

/** relace jako po řádku `line`: uložená relace + rozpracovaný dokument běhu (+ řádky deníku zakázky) */
export async function snapshotSession(ws: MemoryWorkspace, cur: { doc: CadDoc; tab: string | null }, done: readonly number[], entries: readonly Entry[], script: string, startedAt: string): Promise<RunSnap> {
  const doc = structuredClone(cur.doc);
  const src = script.split(/\r?\n/);
  const rows = journalRows(done.map((line) => ({ line }) as unknown as AgentOp), entries, src, new Date().toISOString());
  recordRunJournal(doc, rows, startedAt, null);
  const copy = MemoryWorkspace.load(ws.save());
  if (cur.tab && copy.tabs().some((t) => t.id === cur.tab)) {
    await copy.activate(cur.tab);
    copy.commit(doc);
  } else await copy.openInTab(doc);
  return { line: done.length ? Math.max(...done) : 0, session: copy.save(), doc };
}

/** snímkovač vlákna běhu: volá se z `opEnd`; `post` pošle snímek hlídači */
export function snapshotter(ws: MemoryWorkspace, script: string, entries: () => readonly Entry[], post: (s: RunSnap) => void, now: () => number = Date.now): (line: number | null, cur?: { doc: CadDoc; tab: string | null }) => void {
  const done: number[] = [];
  const startedAt = new Date(now()).toISOString();
  let last = 0;
  let busy = false;
  return (line, cur) => {
    if (line !== null && !done.includes(line)) done.push(line);
    if (!cur || line === null || busy || now() - last < SNAP_MS) return;
    busy = true;
    last = now();
    void snapshotSession(ws, cur, done, entries(), script, startedAt)
      .then(post, (bug0) => quiet(bug0, "run-snapshot.snapshotter", undefined))
      .finally(() => {
        busy = false;
      });
  };
}

/** počet řádků skriptu (jako watchdog `scriptLines`) */
const linesOf = (text: string): number => (text ? text.replace(/\r?\n$/, "").split(/\r?\n/).length : 0);

/**
 * Protokol zásahu hlídače: hlavička J ze snímku (jinak bez dokumentu) a P s pokračováním; ℹ `run.resume` s řádky.
 * `session` = cesta relace pro radu (`--resume`).
 */
export function interruptedState(report: RunReport, snap: RunSnap | undefined, script: string, resumed: boolean, session: string, crash = false): RunReport {
  const total = linesOf(script);
  const r = attachAgentState(report, snap?.doc ?? null);
  const next = snap ? snap.line + 1 : 1;
  const p = snap
    ? crash && next <= total
      ? tr("jádro CAD spadlo – relace uložena po řádku {0}: pokračuj řádky {1}–{2} skriptu s --resume {3}, nebo celým skriptem s --continue (stejný --out); hotové části výpočtu zůstaly ve výstupní složce; nic nepředávej, výstupy běhu nejsou hotové", snap.line, next, total, session)
      : next <= total
      ? tr("běh nedokončen – relace uložena po řádku {0}: pokračuj řádky {1}–{2} skriptu s --resume {3} (nic nepředávej, výstupy běhu nejsou hotové); limit zvyš --timeout / --max-mem", snap.line, next, total, session)
      : tr("běh nedokončen v závěru (výstupy) – relace uložena po posledním řádku: spusť prázdný skript s --resume {0}, nebo zvyš --timeout / --max-mem; nic nepředávej", session)
    : resumed
      ? tr("běh nedokončen před prvním dokončeným řádkem – relace z --resume zůstala beze změny: spusť skript znovu (zvyš --timeout / --max-mem); nic nepředávej")
      : tr("běh nedokončen před prvním dokončeným řádkem – relace se neuložila: spusť skript znovu (zvyš --timeout / --max-mem); nic nepředávej");
  if (r.agent) r.agent.header = [r.agent.header[0], `P ${p}`];
  return r;
}
