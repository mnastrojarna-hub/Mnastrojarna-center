/**
 * Vlna 25 kolo 6 (stopa replay): vyřešený tvar řádku běhu pro deník zakázky (w25replay/replay-class.ts, třída `external`).
 * Příkaz, jehož výsledek závisí na stavu mimo dokument (poslední odkaz běhu, dnešní datum), zapíše po úspěšném provedení
 * deterministický tvar téhož kroku (`výkres qr odkaz "https://…"`, `výkres revize B "…" datum "12. 12. 2026"`). Deník
 * (engine/job-run.ts `journalRows`) ho uloží do `JobLogEntry.rec` a přehrání deníku ho použije místo původního řádku.
 *
 * Záznam patří k záznamům JEDNOHO běhu (klíč = pole `entries` sestavovatele protokolu) – žádný stav procesu, který by přešel
 * do jiného běhu nebo do přehrání.
 */
import type { Entry } from "../engine/protocol-types";

const recs = new WeakMap<readonly Entry[], Map<number, string>>();

export function recordReplay(entries: readonly Entry[], line: number | null, text: string): void {
  if (line === null || !text.trim()) return;
  let m = recs.get(entries);
  if (!m) recs.set(entries, (m = new Map()));
  m.set(line, text.trim());
}

const owns = new WeakMap<readonly Entry[], Map<number, { name: string; rev: string }>>();
/** vlastní dokument (.mncad) otevřený řádkem běhu (vlna 27, MG27-03) – do deníku `JobLogEntry.own` */
export function recordOwn(entries: readonly Entry[], line: number | null, own: { name: string; rev: string }): void {
  if (line === null) return;
  let m = owns.get(entries);
  if (!m) owns.set(entries, (m = new Map()));
  m.set(line, own);
}
export const recordedOwn = (entries: readonly Entry[], line: number | null) => (line === null ? undefined : owns.get(entries)?.get(line));

export const recordedReplay = (entries: readonly Entry[], line: number | null): string | undefined => (line === null ? undefined : recs.get(entries)?.get(line));
