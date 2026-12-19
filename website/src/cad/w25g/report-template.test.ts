/**
 * Vlna 25 kolo 7 (qr, ver5 bod 10): pole `actual` automatického hlášení nesmí nést nevyplněný zástupce „{n}“ u žádného kódu
 * registru (programová kontrola přes všechny CODES) a nesmí nést název dílu / soubor z argumentu.
 */
import { describe, expect, it } from "vitest";
import { candidatesFromRun } from "../auto-report";
import { CODES, codeEntry, type Code } from "../engine/codes";
import type { Entry, RunReport } from "../engine/protocol-types";

const ARGS = ["Hřídel Novák", "výkres-ZK2024-118.pdf", "C:\\Zakazky\\Firma\\x.step", "42", "zákazník Novák", "Ø40"];
const run = (entries: Entry[]): RunReport =>
  ({ v: 1, ok: false, strict: false, ms: 10, lang: "cs", counts: { lines: 1, ops: 1, ok: 0, notes: 0, warnings: 1, errors: 1 }, entries, docs: [], files: [], timing: [], peakMB: 1, protocol: "" }) as unknown as RunReport;

describe("auto-hlášení: šablona kódu vyplněná, bez zástupců", () => {
  it("žádný kód (✗ i ⚠) nedá v actual „{n}“ ani název z argumentu", () => {
    const withArgs = CODES.filter((c) => /\{\d+\}/.test(c.key));
    expect(withArgs.length).toBeGreaterThan(50);
    const bad: string[] = [];
    for (const c of withArgs) {
      const e = { ...codeEntry(c.code as Code, { line: 1, args: ARGS }), level: "error" as const };
      const cand = candidatesFromRun(run([e]), { script: "stav", path: "cli", source: "cli", version: "0.0.0" });
      for (const x of cand) {
        if (/\{\d+\}/.test(x.report.actual)) bad.push(`${c.code}: ${x.report.actual}`);
        if (/Novák|ZK2024|Zakazky/.test(x.report.actual)) bad.push(`${c.code} (data): ${x.report.actual}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("handover.pending: obsah zůstane (slova šablony), argument maskovaný", () => {
    const e = codeEntry("handover.pending" as Code, { line: 1, args: ["kóta „Ø40“ bez původu"] });
    const [c] = candidatesFromRun(run([{ ...e, level: "warn" }]), { script: "předat", path: "cli", source: "cli", version: "0.0.0" });
    expect(c.report.actual).not.toMatch(/\{\d+\}/);
    expect(c.report.actual).toMatch(/handover\.pending/);
  });
});
