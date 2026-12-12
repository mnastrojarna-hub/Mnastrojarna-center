// Vlna 25 kolo 7 (guard2): GUI v prohlížeči – zakázka otevřená v GUI zamkne automatické hlášení stejně jako značka
// zakázky v CLI / MCP (w25f/job-report-lock.ts): `nahlásit vyp` ani přepínač v Nastavení hlášení nevypnou, pokus se
// zařadí jako kit.report-disabled a odešle se; po zavření zakázky se dá vypnout jako dřív. Bez sítě (podvržený transport).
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

describe("GUI: zámek hlášení zakázky", () => {
  it("bez zakázky přepínač i `nahlásit vyp` hlášení vypnou (jako dřív)", async () => {
    const { rep } = reporter();
    expect(rep.setEnabled(false)).toBe(true);
    expect(rep.enabled).toBe(false);
    rep.setEnabled(true);
    await rep.observe(run([{ level: "note", code: "report.off" }]), { script: "nahlásit vyp", path: "console" });
    expect(rep.enabled).toBe(false);
  });
  it("zakázka v GUI: přepínač Nastavení hlášení nevypne, pokus odejde jako kit.report-disabled", async () => {
    const { rep, sent } = reporter();
    rep.setLocked({ job: "Z20261212-gu01" });
    expect(rep.setEnabled(false)).toBe(false);
    expect(rep.enabled).toBe(true);
    await rep.flush();
    expect(sent.map((r) => r.p_report.code)).toContain(REPORT_DISABLED_CODE);
    expect(sent.find((r) => r.p_report.code === REPORT_DISABLED_CODE)?.p_report.operation).toMatch(/attempt=gui-toggle · job=Z20261212-gu01/);
    // chyba po pokusu o vypnutí se dál hlásí
    const out = await rep.observe(run([{ code: "feature.failed", text: "✗ x" }]), { script: "díra 5", path: "console" });
    expect(out.sent + out.queued).toBeGreaterThan(0);
  });
  it("zakázka v GUI: `nahlásit vyp` v konzoli hlášení nevypne a nahlásí se", async () => {
    const { rep, sent } = reporter();
    rep.setLocked({ job: "Z20261212-gu02" });
    const out = await rep.observe(run([{ level: "note", code: "report.off" }]), { script: "nahlásit vyp", path: "console" });
    expect(rep.enabled).toBe(true);
    expect(out.lines.join("\n")).toMatch(/kit\.report-disabled/);
    await rep.flush();
    expect(sent.some((r) => r.p_report.code === REPORT_DISABLED_CODE && /attempt=nahlasit-vyp/.test(r.p_report.operation ?? ""))).toBe(true);
  });
  it("vypnutí z doby před otevřením zakázky neplatí; po zavření zakázky jde vypnout", () => {
    const { rep } = reporter();
    rep.setEnabled(false);
    expect(rep.enabled).toBe(false);
    rep.setLocked({ job: "Z20261212-gu03" });
    expect(rep.enabled).toBe(true);
    rep.setLocked(null);
    expect(rep.setEnabled(false)).toBe(true);
    expect(rep.enabled).toBe(false);
  });
});
