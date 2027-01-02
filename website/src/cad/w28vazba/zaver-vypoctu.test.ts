/** Závěr výpočtu je výsledek návrhu, ne chyba programu: řádek P, automatické hlášení, výsledek vzdáleného přepočtu */
import { beforeEach, expect, it } from "vitest";
import { candidatesFromRun } from "../auto-report";
import { agentState } from "../engine/agent-state";
import { CODES } from "../engine/codes";
import type { RunReport } from "../engine/protocol-types";
import { setLang } from "../i18n";
import { MemoryStore } from "../live/php";
import { emptyDoc } from "../types";
import { newJobCode, putJob, putResult, type JobResult } from "../w27mcp/link";
import { makeServer } from "../w27mcp/server";
import { calcOnly, calcVerdict, runVerdict } from "./zaver-vypoctu";

beforeEach(() => setLang("cs"));
const run = (codes: [string, "warn" | "error"][], stopped?: { line: number; code: string }) =>
  ({
    ok: !codes.length, lines: 3, entries: codes.map(([code, level], i) => ({ line: i + 2, level, code, text: code })), docs: [], files: [], shares: [], console: "", protocol: "",
    counts: { ops: 2, ok: 1, notes: 0, warnings: codes.filter((c) => c[1] === "warn").length, errors: codes.filter((c) => c[1] === "error").length }, ...(stopped ? { stopped } : {}),
  }) as unknown as RunReport;
const P = (r: RunReport) => agentState(r, emptyDoc("D")).header[1];

it("všechny kódy *.fail / *.warn výpočtů jsou závěry, chyby programu a zadání ne", () => {
  const all = CODES.map((c) => c.code as string);
  expect(all.filter((c) => /\.(channel-)?fail$/.test(c) && calcVerdict(c) !== "bad")).toEqual([]);
  expect(all.filter((c) => /\.(channel-)?warn$/.test(c) && calcVerdict(c) !== "rough")).toEqual(["msg.warn"]);
  for (const c of ["feature.failed", "couple.input", "clash.real", "calc.stale", "solid.invalid", undefined]) expect(calcVerdict(c), c).toBeNull();
  expect(calcOnly([{ level: "warn", code: "heat.fail" }, { level: "note", code: "x" }])).toBe("bad");
  expect(calcOnly([{ level: "warn", code: "heat.fail" }, { level: "warn", code: "clash.real" }])).toBeNull();
});
it("řádek P: změnit návrh a nehlásit; s jinou chybou platí dosavadní pravidlo", () => {
  expect(P(run([["strength.overload", "warn"]]))).toMatch(/nevyhovuje.*ne chyba programu.*změň návrh/);
  expect(P(run([["strength.overload", "warn"]]))).not.toMatch(/BLOKOVÁNO|nebo nahlas/);
  expect(P(run([["heat.fail", "warn"]], { line: 2, code: "heat.fail" }))).toMatch(/změň návrh.*přísný běh se u závěru zastavil/);
  expect(P(run([["strength.mesh", "warn"]]))).toMatch(/orientační/);
  expect(P(run([["strength.overload", "warn"], ["feature.failed", "error"]]))).toMatch(/BLOKOVÁNO/);
  expect(P(run([["clash.real", "warn"]]))).toMatch(/otevřený bod/);
});
it("závěr výpočtu se sám nehlásí jako chyba, skutečná chyba ano", () => {
  const c = candidatesFromRun(run([["flow.fail", "warn"], ["feature.failed", "error"]]), { script: "a\nb\nc", path: "cli", source: "cli", version: "1" });
  expect(c.map((x) => x.report.code)).toEqual(["feature.failed"]);
});
it("jak běh dopadl: zastavení před koncem neprošlo, na posledním příkazu zbývá otevřený bod", () => {
  const w = { ok: false, counts: { errors: 0, warnings: 1 } };
  expect(runVerdict(w, "a\nb")).toBe("open");
  expect(runVerdict({ ...w, stopped: { line: 2 } }, "a\nb\n\n# konec")).toBe("open");
  expect(runVerdict({ ...w, stopped: { line: 1 } }, "a\nb")).toBe("failed");
  expect(runVerdict({ ok: false, counts: { errors: 1, warnings: 0 } }, "a")).toBe("failed");
  expect(runVerdict({ ok: true, counts: { errors: 0, warnings: 0 } }, "a")).toBe("passed");
});
it.each(["cs", "en", "de"] as const)("nástroj stav (%s) rozliší neprošel / otevřené body / prošel a starší stránku", async (lang) => {
  const store = new MemoryStore();
  const serve = makeServer({ version: "t", store, reportUrl: null });
  const code = newJobCode();
  await putJob(store, code, { v: 1, script: "kvádr 1 1 1", title: "", lang, at: 1 });
  const stav = async (r: Partial<JobResult>) => {
    await putResult(store, code, { v: 1, state: "done", at: 1, ...r });
    const x = await serve(new Request("http://x/mcp", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "stav", arguments: { code, lang } } }) }));
    const o = ((await x.json()) as { result: { content: { text: string }[]; structuredContent: { ok: boolean; state: string; verdict?: string; next: string } } }).result;
    return { first: o.content[0].text[0], text: o.content[0].text, ...o.structuredContent };
  };
  const counts = { ok: 3, warnings: 1, errors: 0 };
  expect(await stav({ ok: false, verdict: "open", counts })).toMatchObject({ first: "⚠", ok: true, state: "done", verdict: "open" });
  const calc = await stav({ ok: false, verdict: "open", calc: "bad", counts });
  expect(calc.text).toMatch(/ne chyba programu|not a program error|kein Programmfehler/);
  expect(calc.next).toMatch(/nehlas|do not report|nicht melden/);
  expect(await stav({ ok: true, verdict: "passed" })).toMatchObject({ first: "✓", verdict: "passed" });
  expect(await stav({ ok: false, verdict: "failed", counts })).toMatchObject({ first: "✗", ok: false, state: "failed" });
  // starší stránka verdikt neposílá
  expect(await stav({ ok: false, counts, text: "MCAD/1 STOP lines=3" })).toMatchObject({ verdict: "failed" });
  expect(await stav({ ok: false, counts, text: "MCAD/1 WARN lines=3" })).toMatchObject({ verdict: "open" });
  expect(await stav({ ok: true })).toMatchObject({ verdict: "passed" });
});
