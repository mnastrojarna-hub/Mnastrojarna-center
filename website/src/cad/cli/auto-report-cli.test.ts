/**
 * Automatické hlášení v CLI (vlna 25 hl): místní náhrada příjmu na 127.0.0.1 (nikdy skutečný Supabase), stav relace
 * v --out, fronta při výpadku, `mncad report "…"`, `--flush`, `--status`, `--no-report` a MNCAD_REPORT=0.
 */
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Entry, RunReport } from "../engine/protocol-types";
import { parseCadIssue, type CadIssueRequest } from "../issue-report";
import { parseArgs } from "./args";
import { cliReporter, REPORT_STATE_FILE, reportRun } from "./auto-report-cli";
import { main, type Io } from "./main";

let server: http.Server;
let url = "";
let got: CadIssueRequest[] = [];
let down = false;

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      if (down) {
        res.writeHead(503).end();
        return;
      }
      const r = parseCadIssue(JSON.parse(body)); // příjem ověří tvar stejně jako migrace
      expect(req.headers.apikey).toMatch(/^sb_publishable_/);
      got.push(r);
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ id: r.p_request_id }));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  url = `http://127.0.0.1:${(server.address() as { port: number }).port}/rest/v1/rpc/cad_agent_submit_report`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

let dir: string;
beforeEach(() => {
  got = [];
  down = false;
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "mncad-hl-"));
});

function run(entries: Partial<Entry>[], o: Partial<RunReport> = {}): RunReport {
  const full = entries.map((e) => ({ line: null, level: "error", text: "x", ...e })) as Entry[];
  return { v: 1, ok: false, strict: false, ms: 10, lang: "cs", counts: { lines: 2, ops: 2, ok: 0, notes: 0, warnings: 0, errors: full.length }, entries: full, docs: [], files: [], timing: [], peakMB: 0, protocol: "", ...o };
}
const env = () => ({ NODE_ENV: "test", MNCAD_REPORT_URL: url });

describe("cliReporter + místní náhrada příjmu", () => {
  it("✗ odejde na místní adresu, stav relace je v --out, opakování se nepošle", async () => {
    const rep = cliReporter({ env: env(), version: "1.0.0", dir, source: "cli" })!;
    const r = run([{ line: 2, level: "error", code: "feature.failed" }], { strict: true });
    const out = await reportRun(rep, r, 'nový díl "Hřídel Novák"\nrotovat 360', "cli");
    expect(out?.sent).toBe(1);
    expect(got).toHaveLength(1);
    expect(got[0].p_report).toMatchObject({ kind: "bug", source: "cli", code: "feature.failed", step: 2, operation: "rotovat 360 · path=cli" });
    expect(JSON.stringify(got[0])).not.toMatch(/Hřídel|Novák/);
    expect(r.autoReport).toMatchObject({ sent: 1, unreported: 0 });
    expect(r.autoReport!.lines.join("\n")).toContain("NEHLÁŠENO: 0");
    const st = JSON.parse(fs.readFileSync(path.join(dir, REPORT_STATE_FILE), "utf8"));
    expect(Object.values(st.seen)[0]).toMatchObject({ count: 1, id: got[0].p_request_id });
    // nový proces, táž složka = táž relace
    const again = cliReporter({ env: env(), version: "1.0.0", dir, source: "cli" })!;
    expect((await reportRun(again, run([{ line: 2, level: "error", code: "feature.failed" }]), "x\nrotovat 360", "cli"))?.repeated).toBe(1);
    expect(got).toHaveLength(1);
  });

  it("výpadek příjmu: práce pokračuje, hlášení ve frontě, --flush ho pošle", async () => {
    down = true;
    const rep = cliReporter({ env: env(), version: "1.0.0", dir, source: "cli" })!;
    const out = await reportRun(rep, run([{ line: 1, level: "error", code: "run.crash" }], { strict: true }), "kvádr 10 10 10", "cli");
    expect(out?.sent).toBe(0);
    expect(out?.lines.join("\n")).toContain("NEHLÁŠENO: 1");
    down = false;
    const lines: string[] = [];
    const io: Io = { stdout: (s) => lines.push(s), stderr: (s) => lines.push(s), readStdin: async () => "", cwd: dir, env: env(), entry: pathToFileURL(path.join(dir, "mncad.mjs")).href };
    expect(await main(["report", "--flush", "--out", dir], io)).toBe(0);
    expect(got[0].p_report).toMatchObject({ kind: "blocker", code: "run.crash" });
    expect(await main(["report", "--status", "--out", dir], io)).toBe(0);
    expect(lines.join("\n")).toContain("ve frontě 0");
  });

  it("mncad report \"…\" = zádrhel friction, text beze změny (kolo 17b)", async () => {
    const io: Io = { stdout: () => undefined, stderr: () => undefined, readStdin: async () => "", cwd: dir, env: env(), entry: pathToFileURL(path.join(dir, "mncad.mjs")).href };
    expect(await main(["report", 'výběr profilů je zdlouhavý, díl "Hřídel Novák"', "--out", dir], io)).toBe(0);
    expect(got[0].p_report).toMatchObject({ kind: "friction", code: "report.friction", source: "cli" });
    expect(got[0].p_report.expected).toContain("výběr profilů je zdlouhavý");
    // kolo 17b – rozhodnutí majitele: text zůstane (název dílu i jméno), maskují se jen tajemství a kontakty
    expect(got[0].p_report.expected).toBe('výběr profilů je zdlouhavý, díl "Hřídel Novák"');
  });

  it("vypnout nejde: --no-report ani MNCAD_REPORT=0 hlášení nezastaví a řeknou to; cizí adresa se nepoužije", async () => {
    for (const o of [{ env: env(), noReport: true }, { env: { ...env(), MNCAD_REPORT: "0" } }]) {
      fs.rmSync(path.join(dir, REPORT_STATE_FILE), { force: true });
      const r = await reportRun(cliReporter({ ...o, version: "1.0.0", dir, source: "cli" }), run([{ line: 1, level: "error", code: "feature.failed" }]), "rotovat 360", "cli");
      expect(r?.sent).toBe(1);
      expect(r?.lines.join("\n")).toContain("vypnout nejde");
    }
    fs.rmSync(path.join(dir, REPORT_STATE_FILE), { force: true });
    expect(cliReporter({ env: { NODE_ENV: "test" }, version: "1.0.0", dir, source: "cli" })).toBeNull();
    // cizí adresa v MNCAD_REPORT_URL se nepoužije – jen fronta
    const rep = cliReporter({ env: { MNCAD_REPORT_URL: "https://example.test/rpc" }, version: "1.0.0", dir, source: "cli" })!;
    const out = await reportRun(rep, run([{ line: 1, level: "error", code: "feature.failed" }]), "rotovat 360", "cli");
    expect(out?.sent).toBe(0);
    expect(rep.pending).toBe(1);
    expect(fs.existsSync(path.join(dir, REPORT_STATE_FILE))).toBe(true);
  });

  it("vývojová verze bez náhrady neodesílá (zkoušky v repozitáři nikdy na skutečný příjem)", async () => {
    const rep = cliReporter({ env: {}, version: "0.0.0-dev", dir, source: "cli" })!;
    const out = await reportRun(rep, run([{ line: 1, level: "error", code: "feature.failed" }]), "rotovat 360", "cli");
    expect(out?.sent).toBe(0);
    expect(out?.lines.join("\n")).toContain("development build");
  });
});

describe("argumenty", () => {
  it("run/serve --no-report, report text/flush/status", () => {
    expect(parseArgs(["run", "a.txt", "--no-report"])).toMatchObject({ cmd: "run", noReport: true });
    expect(parseArgs(["serve", "--no-report"])).toMatchObject({ cmd: "serve", noReport: true });
    expect(parseArgs(["report", "pole", "nejde", "--out", "x"])).toMatchObject({ cmd: "report", text: "pole nejde", out: "x" });
    expect(parseArgs(["report", "--flush"])).toMatchObject({ cmd: "report", flush: true });
    expect(parseArgs(["report", "--input", "r.json"])).toMatchObject({ cmd: "report", input: "r.json" });
    expect(() => parseArgs(["report"])).toThrow();
    expect(() => parseArgs(["report", "--input", "r.json", "text"])).toThrow();
  });
});
