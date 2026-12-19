/**
 * Kolo 11 (msg3, Z5): tentýž skript spuštěný znovu s `--open` na dokument, ve kterém už jednou proběhl, by prvky tiše
 * zdvojil (kvádr + díra podruhé → feat 2→4, jen ⚠). Otisk skriptu = deník zakázky otevřeného dokumentu: běh (řádky se
 * stejným `at`), jehož každý řádek je shodný s řádkem téhož čísla v novém skriptu a který pokryl všechny tvořicí řádky
 * nového skriptu, je opakování. Engine pak nic neprovede a vrátí ✗ job.script-repeated s návodem (--resume + jen nové
 * řádky, nebo nový dokument bez --open).
 */
import type { AgentOp } from "../agent";
import { jobOf } from "../job";

/** operace, které do dokumentu přidávají prvky / geometrii (opakování je zdvojí) */
const CREATES = new Set<AgentOp["k"]>(["feature", "features", "select", "library", "insert", "surf", "body"]);
/** operace, které začínají nový dokument – opakování pak nic nezdvojí */
const FRESH = new Set<string>(["new", "doc", "open"]);

export type RepeatHit = { at: string; lines: number };

/** běh deníku dokumentu `doc`, který odpovídá skriptu (`srcLines` = řádky textu, `ops` = rozbor), jinak null */
export function scriptRepeat(doc: { job?: unknown } | null | undefined, srcLines: readonly string[], ops: readonly AgentOp[]): RepeatHit | null {
  const job = jobOf(doc);
  if (!job?.journal.length) return null;
  if (ops.some((o) => FRESH.has(o.k))) return null;
  const creating = ops.filter((o) => CREATES.has(o.k)).map((o) => o.line);
  if (!creating.length) return null;
  const runs = new Map<string, typeof job.journal>();
  for (const r of job.journal) {
    if (r.gui || r.line === null) continue;
    const g = runs.get(r.at) ?? [];
    g.push(r);
    runs.set(r.at, g);
  }
  for (const [at, rows] of runs) {
    const same = rows.every((r) => (srcLines[(r.line as number) - 1] ?? "").trim() === (r.src ?? r.cmd).trim());
    if (!same) continue;
    const have = new Set(rows.map((r) => r.line));
    if (creating.every((l) => have.has(l))) return { at, lines: rows.length };
  }
  return null;
}
