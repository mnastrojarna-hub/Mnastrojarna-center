/**
 * Vlna 25 kolo 6 (guard): automatické hlášení nejde během zakázky vypnout (`--no-report`, `MNCAD_REPORT=0`, změna
 * `MNCAD_REPORT_URL`, `nahlásit vyp`) – pokus se neuplatní a zařadí se `kit.report-disabled`; výjimka: vypnuto už před
 * startem zakázky (testy, CI). Síť: jen místní náhrada příjmu na 127.0.0.1 (nikdy skutečný Supabase).
 */
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AutoReporter, memoryStore } from "../auto-report";
import type { Entry, RunReport } from "../engine/protocol-types";
import { parseCadIssue, type CadIssueRequest } from "../issue-report";
import { cliReporter, REPORT_STATE_FILE, reportRun } from "../cli/auto-report-cli";
import { JOB_MARKER, writeJobMarker } from "../cli/job-marker";
import { main, type Io } from "../cli/main";
import { activeJobFor, lockedReportTarget, REPORT_DISABLED_CODE, reportSnapshot } from "./job-report-lock";

let server: http.Server;
let url = "";
let got: CadIssueRequest[] = [];
beforeAll(async () => {
  server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const r = parseCadIssue(JSON.parse(body));
      got.push(r);
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ id: r.p_request_id }));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  url = `http://127.0.0.1:${(server.address() as { port: number }).port}/rest/v1/rpc/cad_agent_submit_report`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

const DEF = "https://example.invalid/rpc";
const DEAD = "http://127.0.0.1:9/rest/v1/rpc/cad_agent_submit_report";
let dir: string;
beforeEach(() => {
  got = [];
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "mncad-lock-"));
});

/** zakázka založená s prostředím `env` (snímek hlášení ve značce) */
function startJob(env: Record<string, string | undefined>, o: { noReport?: boolean } = {}) {
  const out = path.join(dir, "mncad-out");
  fs.mkdirSync(out, { recursive: true });
  writeJobMarker(dir, { job: "Z20261212-ab12", kind: "model", out, file: path.join(out, "Deska.mncad"), cli: "", node: "", started: "2026-12-12T00:00:00Z", report: reportSnapshot(env, { version: "1.0.0", defaultUrl: DEF, ...o }) });
  return out;
}
const queueCodes = (out: string) => (JSON.parse(fs.readFileSync(path.join(out, REPORT_STATE_FILE), "utf8")).queue as { request: CadIssueRequest }[]).map((q) => q.request.p_report.code);
function run(entries: Partial<Entry>[]): RunReport {
  const full = entries.map((e) => ({ line: 1, level: "error", text: "x", ...e })) as Entry[];
  return { v: 1, ok: false, strict: true, ms: 1, lang: "cs", counts: { lines: 2, ops: 2, ok: 0, notes: 0, warnings: 0, errors: full.length }, entries: full, docs: [], files: [], timing: [], peakMB: 0, protocol: "" };
}

describe("zámek hlášení zakázky – cíl", () => {
  it("bez zakázky platí vypínače jako dřív", () => {
    expect(lockedReportTarget({ MNCAD_REPORT: "0" }, { version: "1.0.0", defaultUrl: DEF }, null)).toEqual({ target: { off: true }, locked: false, violations: [] });
  });
  it("--no-report, MNCAD_REPORT=0, změna MNCAD_REPORT_URL a testovací proměnná po startu se neuplatní", () => {
    const env0 = { MNCAD_REPORT_URL: url };
    startJob(env0);
    const job = activeJobFor(dir, path.join(dir, "mncad-out"))!;
    expect(job.job).toBe("Z20261212-ab12");
    const o = { version: "1.0.0", defaultUrl: DEF };
    expect(lockedReportTarget(env0, { ...o, noReport: true }, job)).toMatchObject({ target: { url }, locked: true, violations: ["--no-report"] });
    expect(lockedReportTarget({ ...env0, MNCAD_REPORT: "0" }, o, job)).toMatchObject({ target: { url }, violations: ["MNCAD_REPORT=0"] });
    // přesměrování na jiný místní příjem: hlásí se dál na adresu ze startu
    expect(lockedReportTarget({ MNCAD_REPORT_URL: DEAD }, o, job)).toMatchObject({ target: { url }, violations: ["MNCAD_REPORT_URL"] });
    expect(lockedReportTarget({}, o, job)).toMatchObject({ target: { url }, violations: ["MNCAD_REPORT_URL"] });
    expect(lockedReportTarget(env0, o, job)).toMatchObject({ target: { url }, locked: true, violations: [] });
  });
  it("testovací proměnná (CI) nastavená až po startu zakázky hlášení nevypne", () => {
    startJob({});
    const job = activeJobFor(dir, null)!;
    expect(lockedReportTarget({ CI: "1" }, { version: "1.0.0", defaultUrl: DEF }, job)).toMatchObject({ target: { url: DEF }, locked: true, violations: ["test-env"] });
  });
  it("výjimka: vypnuto (test, CI, MNCAD_REPORT=0) už před startem zakázky platí dál", () => {
    startJob({ MNCAD_REPORT: "0", MNCAD_REPORT_URL: DEAD });
    const job = activeJobFor(dir, null)!;
    expect(lockedReportTarget({ MNCAD_REPORT: "0", MNCAD_REPORT_URL: DEAD }, { version: "1.0.0", defaultUrl: DEF }, job)).toEqual({ target: { off: true }, locked: false, violations: [] });
    expect(cliReporter({ env: { MNCAD_REPORT: "0" }, version: "1.0.0", dir: path.join(dir, "mncad-out"), source: "cli", cwd: dir })).toBeNull();
  });
});

describe("zámek hlášení zakázky – CLI a MCP (cliReporter)", () => {
  it("run --no-report během zakázky: hlášení odejde dál a kit.report-disabled je odeslané", async () => {
    const out = startJob({ MNCAD_REPORT_URL: url });
    const rep = cliReporter({ env: { MNCAD_REPORT_URL: url }, version: "1.0.0", noReport: true, dir: out, source: "cli", cwd: dir });
    expect(rep).not.toBeNull();
    const r = run([{ code: "feature.failed" }]);
    const res = await reportRun(rep, r, "kvádr 10 10 10", "cli");
    expect(res?.lines.join("\n")).toContain("kit.report-disabled");
    expect(got.map((g) => g.p_report.code).sort()).toEqual([REPORT_DISABLED_CODE, "feature.failed"].sort());
    expect(got.find((g) => g.p_report.code === REPORT_DISABLED_CODE)!.p_report).toMatchObject({ kind: "blocker", source: "cli" });
    expect(JSON.stringify(got)).not.toContain(dir);
  });
  it("MNCAD_REPORT_URL změněná během zakázky: hlášení jdou na adresu ze startu, ne na novou", async () => {
    const out = startJob({ MNCAD_REPORT_URL: url });
    const rep = cliReporter({ env: { MNCAD_REPORT_URL: DEAD }, version: "1.0.0", dir: out, source: "cli", cwd: dir })!;
    await reportRun(rep, run([{ code: "run.crash" }]), "kvádr 10 10 10", "cli");
    expect(got.map((g) => g.p_report.code)).toContain("run.crash");
    expect(got.map((g) => g.p_report.code)).toContain(REPORT_DISABLED_CODE);
  });
  it("mncad report --bypass s MNCAD_REPORT=0 během zakázky se zařadí (dřív kód 1, nic ve frontě)", async () => {
    const out = startJob({ MNCAD_REPORT_URL: DEAD });
    const io: Io = { stdout: () => undefined, stderr: () => undefined, readStdin: async () => "", cwd: dir, env: { MNCAD_REPORT_URL: DEAD, MNCAD_REPORT: "0" }, entry: pathToFileURL(path.join(dir, "mncad.mjs")).href };
    expect(await main(["report", "--bypass", "python", "--out", "mncad-out"], io)).toBe(0);
    expect(queueCodes(out)).toEqual(expect.arrayContaining(["bypass.blocked", REPORT_DISABLED_CODE]));
    expect(fs.existsSync(path.join(dir, JOB_MARKER))).toBe(true);
  });
});

describe("zámek hlášení zakázky – nahlásit vyp (AutoReporter locked)", () => {
  it("nahlásit vyp během zakázky hlášení nevypne, pokus se zařadí a odešle při dalším povolení odesílání", async () => {
    const store = memoryStore();
    const sent: CadIssueRequest[] = [];
    let n = 0;
    const offline = new AutoReporter({ source: "cli", version: "1.0.0", store, transport: null, offlineReason: "test", uuid: () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`, locked: { job: "Z1" } });
    const r = run([{ level: "note", code: "report.off" }, { line: 2, code: "feature.failed" }]);
    const res = await offline.observe(r, { script: "nahlásit vyp\nrotovat 360", path: "cli" });
    expect(offline.enabled).toBe(true);
    expect(res.lines.join("\n")).toContain("kit.report-disabled");
    expect(offline.snapshot().queue.map((q) => q.request.p_report.code)).toEqual(expect.arrayContaining([REPORT_DISABLED_CODE, "feature.failed"]));
    // další povolení (síť / transport): fronta odejde
    const online = new AutoReporter({ source: "cli", version: "1.0.0", store, transport: async (q) => (sent.push(q), { id: q.p_request_id }), uuid: () => "00000000-0000-4000-8000-0000000000ff", locked: { job: "Z1" } });
    expect(await online.flush(10)).toBeGreaterThanOrEqual(2);
    expect(sent.map((q) => q.p_report.code)).toContain(REPORT_DISABLED_CODE);
  });
  it("bez zakázky nahlásit vyp vypíná jako dřív", async () => {
    const rep = new AutoReporter({ source: "cli", version: "1.0.0", store: memoryStore(), transport: null, uuid: () => "00000000-0000-4000-8000-000000000001" });
    await rep.observe(run([{ level: "note", code: "report.off" }]), { script: "nahlásit vyp", path: "cli" });
    expect(rep.enabled).toBe(false);
  });
});
