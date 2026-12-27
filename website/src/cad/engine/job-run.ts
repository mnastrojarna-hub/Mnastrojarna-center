/**
 * Deník zakázky z běhu (vlna 25 – cad/job.ts): na konci každého běhu enginu (aplikace, CLI, HTTP) se do zakázky aktivního
 * dokumentu připíše řádek za každý řádek skriptu s příkazem – čas, příkaz, výsledek (ok / note / warn / error / stop) a kódy
 * ✗ / ⚠. Zápis je na místě (bez kroku historie), takže ho nese i `.mncad` uložený po běhu a sdílený odkaz.
 */
import type { AgentOp } from "../agent";
import { appendJournal, jobOf, type JobLogEntry, type JobResult } from "../job";
import type { CadDoc } from "../types";
import type { Entry } from "./protocol-types";
import { recordedOwn, recordedReplay } from "../w25replay/replay-record";

const RANK: Record<JobResult, number> = { ok: 0, note: 1, warn: 2, error: 3, stop: 4 };

/** řádky deníku z operací a záznamů běhu (řádek za každý řádek skriptu s příkazem, vzestupně) */
export function journalRows(ops: readonly AgentOp[], entries: readonly Entry[], srcLines: readonly string[], at: string, stopped?: { line: number | null } | null): JobLogEntry[] {
  // navazující řádky `2d …` jsou jedna operace (`lines` – TXT-04), v deníku ale každý svůj řádek (doklad původu je přehraje)
  const lines = [...new Set(ops.flatMap((o) => [o.line, ...("lines" in o && Array.isArray(o.lines) ? (o.lines as unknown[]).filter((x): x is number => typeof x === "number") : [])]))].sort((a, b) => a - b);
  return lines.map((line) => {
    let result: JobResult = "ok";
    const codes = new Set<string>();
    for (const e of entries) {
      const ls = e.lines?.length ? e.lines : [e.line];
      if (!ls.includes(line)) continue;
      const r: JobResult | null = e.level === "error" ? "error" : e.level === "warn" ? "warn" : e.level === "note" ? "note" : null;
      if (r && RANK[r] > RANK[result]) result = r;
      if ((e.level === "error" || e.level === "warn") && e.code) codes.add(e.code);
    }
    if (stopped && stopped.line === line) result = "stop";
    // vlna 25 kolo 6: vyřešený tvar řádku závislého na stavu mimo dokument (w25replay/replay-record.ts)
    const rec = result === "error" || result === "stop" ? undefined : recordedReplay(entries, line);
    const own = result === "error" || result === "stop" ? undefined : recordedOwn(entries, line);
    return { line, at, cmd: (srcLines[line - 1] ?? "").trim(), result, ...(codes.size ? { codes: [...codes] } : {}), ...(rec ? { rec } : {}), ...(own ? { own } : {}) };
  });
}

/** řádek posledního `zakázka začít` běhu (null = běh zakázku nezačal) */
export const jobStartLine = (ops: readonly AgentOp[]): number | null => ops.reduce<number | null>((a, o) => (o.k === "job" && o.cmd.op === "start" ? o.line : a), null);

/**
 * Připíše řádky běhu do zakázky dokumentu – aktivní, nebo ukončené až tímto během (`startedAt` = začátek běhu, ISO). Zakázka
 * začatá tímto během dostane řádky až od `zakázka začít` (`startLine`) – co běh dělal před ní, k zakázce nepatří.
 */
export function recordRunJournal(doc: CadDoc | null, rows: readonly JobLogEntry[], startedAt: string, startLine: number | null = null): void {
  const job = jobOf(doc);
  if (!job || !rows.length) return;
  if (job.ended && job.ended < startedAt) return;
  const own = job.started >= startedAt && startLine !== null ? rows.filter((r) => r.line !== null && r.line >= startLine) : rows;
  if (own.length) appendJournal(job, own);
}
