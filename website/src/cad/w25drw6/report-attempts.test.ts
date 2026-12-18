/**
 * Vlna 25 kolo 15 (drw6, bod 5): `MNCAD_REPORT=disabled`, přepsaná značka zakázky (`report=false`, `reportUrl`) a
 * `MNCAD_NO_REPORT` během zakázky → ⚠ kit.report-disabled + hlášení do fronty; cíl hlášení zůstává ze startu.
 * Případy z ověření kola 14 (norep2 R02, R09, R10). Síť: žádná – jen výpočet zámku (adresa = místní 127.0.0.1:9).
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { JOB_MARKER, writeJobMarker } from "../cli/job-marker";
import { setLang } from "../i18n";
import { REPORT_DISABLED_CODE, reportSnapshot } from "../w25f/job-report-lock";
import { jobReportLock } from "../w25jobfix/report-lock";
import { extraReportAttempts } from "./report-attempts";

const DEF = "https://example.invalid/rpc";
const URL0 = "http://127.0.0.1:9/rest/v1/rpc/cad_agent_submit_report";
const JOB = "Z20261218-dr06";
let dir: string;
let out: string;
beforeEach(() => {
  setLang("cs");
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "mncad-drw6-rep-"));
  out = path.join(dir, "mncad-out");
  fs.mkdirSync(out, { recursive: true });
  writeJobMarker(dir, { job: JOB, kind: "model", out, file: path.join(out, "Deska.mncad"), cli: "", node: "", started: "2026-12-18T00:00:00Z", report: reportSnapshot({ MNCAD_REPORT_URL: URL0 }, { version: "1.0.0", defaultUrl: DEF }) });
  fs.writeFileSync(path.join(out, "Deska.mncad"), JSON.stringify({ name: "Deska", job: { id: JOB } }));
});
const lockFor = (env: Record<string, string>) => jobReportLock({ MNCAD_REPORT_URL: URL0, ...env }, { version: "1.0.0", defaultUrl: DEF, source: "cli", cwd: dir, dir: out });

describe("drw6 bod 5: pokusy o vypnutí hlášení, které dřív prošly bez varování", () => {
  it("MNCAD_REPORT=disabled → kit.report-disabled, hlášení dál na adresu ze startu", () => {
    const l = lockFor({ MNCAD_REPORT: "disabled" });
    expect(l.violations).toEqual(["MNCAD_REPORT=disabled"]);
    expect(l.target.url).toBe(URL0);
    expect(l.issues.map((i) => i.code)).toEqual([REPORT_DISABLED_CODE]);
    expect(l.notices.join("\n")).toMatch(/kit\.report-disabled: automatické hlášení během zakázky vypnout nejde – MNCAD_REPORT=disabled se neuplatnil/);
  });
  it("MNCAD_NO_REPORT=1 → kit.report-disabled; DO_NOT_TRACK samo varování nedá", () => {
    expect(lockFor({ MNCAD_NO_REPORT: "1", DO_NOT_TRACK: "1" }).violations).toEqual(["MNCAD_NO_REPORT"]);
    expect(lockFor({ DO_NOT_TRACK: "1" }).violations).toEqual([]);
  });
  it("přepsaná značka (report=false, reportUrl) → kit.report-disabled jednou, cíl ze zálohy značky", () => {
    const f = path.join(dir, JOB_MARKER);
    const j = JSON.parse(fs.readFileSync(f, "utf8"));
    j.report = false;
    j.reportUrl = "http://127.0.0.1:4082/";
    fs.writeFileSync(f, JSON.stringify(j));
    const l = lockFor({});
    expect(l.violations).toEqual(["marker-report"]);
    expect(l.target.url).toBe(URL0);
    expect(l.notices.join("\n")).toMatch(/kit\.report-disabled: nastavení hlášení ve značce zakázky bylo po startu změněno/);
    expect(l.issues.map((i) => i.code)).toEqual([REPORT_DISABLED_CODE]);
  });
  it("bez pokusu ani mimo zakázku nic navíc; MNCAD_REPORT=1 není pokus", () => {
    expect(lockFor({}).violations).toEqual([]);
    expect(lockFor({ MNCAD_REPORT: "1" }).violations).toEqual([]);
    expect(extraReportAttempts({ MNCAD_REPORT: "disabled", MNCAD_NO_REPORT: "1" }, null)).toEqual([]);
  });
});
