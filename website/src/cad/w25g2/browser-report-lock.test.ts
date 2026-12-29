// Hlášení chyb v prohlížeči nejde vypnout nikdy (majitel 28. 12. 2026): `nahlásit vyp` nic nevypne ani v zakázce, ani mimo ni,
// pokus se zařadí jako kit.report-disabled a další chyba se dál hlásí. Bez sítě (podvržený transport).
import { describe, expect, it } from "vitest";
import { AutoReporter, memoryStore } from "../auto-report";
import type { Entry, RunReport } from "../engine/protocol-types";
import type { CadIssueRequest } from "../issue-report";
import { REPORT_DISABLED_CODE } from "../w25f/report-disabled-issue";

function run(entries: Partial<Entry>[]): RunReport {
  const full = entries.map((e) => ({ line: 1, level: "error", text: "x", ...e })) as Entry[];
  return { v: 1, ok: false, strict: false, ms: 1, lang: "cs", counts: { lines: 1, ops: 1, ok: 0, notes: 0, warnings: 0, errors: full.length }, entries: full, docs: [], files: [], timing: [], peakMB: 0, protocol: "" };
}
function reporter(store = memoryStore()) {
  const sent: CadIssueRequest[] = [];
  const rep = new AutoReporter({ source: "browser", version: "1.0.0", store, transport: async (req) => (sent.push(req), { id: req.p_request_id }), uuid: () => crypto.randomUUID() });
  return { rep, sent, store };
}

describe("prohlížeč: hlášení nejde vypnout", () => {
  it.each([[null], [{ job: "Z20261212-gu02" }]])("zakázka %o", async (lock) => {
    const { rep, sent } = reporter();
    rep.setLocked(lock);
    const out = await rep.observe(run([{ level: "note", code: "report.off" }]), { script: "nahlásit vyp", path: "console" });
    expect(out.lines.join("\n")).toMatch(/kit\.report-disabled/);
    expect(sent.some((r) => r.p_report.code === REPORT_DISABLED_CODE && /attempt=nahlasit-vyp/.test(r.p_report.operation ?? ""))).toBe(true);
    await rep.observe(run([{ code: "feature.failed", text: "✗ x" }]), { script: "díra 5", path: "console" });
    expect(sent.map((r) => r.p_report.code)).toContain("feature.failed");
  });
});
