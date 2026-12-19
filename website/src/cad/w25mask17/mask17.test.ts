/**
 * Vlna 25 kolo 17b (mask, VER16-HL-A): volný text uživatele / agenta jde do hlášení vždy očištěný – osoby, firmy, adresy,
 * telefony, IČ a označení dílů nikdy doslova; technické údaje (Ø20 H7, M8, Ra 3,2, 2×) zůstanou čitelné.
 * Cesty: `nahlásit "…"` ve skriptu (CLI / konzole / window.mncad – candidatesFromRun), `mncad report "…"`, nástroj MCP
 * `nahlasit`, `mncad report --input`, věta R24 / A21 / gate / pád (redactSentence) a ruční formulář (redactPersonal).
 * Příjem je jen místní server 127.0.0.1 nebo podvržený fetch – nikdy skutečný Supabase.
 */
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { candidatesFromRun } from "../auto-report";
import type { RunReport } from "../engine/protocol-types";
import { parseCadIssue, type CadIssueRequest } from "../issue-report";
import { parseArgs, type McpArgs } from "../cli/args";
import { main, type Io } from "../cli/main";
import { NodeMcpEngine } from "../cli/mcp";
import { redactSentence } from "../w25hlas16/redact";
import { redactIssueRequest } from "./issue-input";
import { redactPersonal } from "./redact-personal";
import { MASK_CASES, TECH_CASES, type MaskCase } from "./sentences";

const leaks = (out: string, c: { secret: string[] }) => c.secret.filter((s) => out.includes(s));
const lost = (out: string, c: { keep: string[] }) => c.keep.filter((k) => !out.includes(k));

describe("VER16-HL-A: sada vět cs / en / de", () => {
  it("aspoň 30 vět ve třech jazycích, každá s osobním nebo obchodním údajem", () => {
    expect(MASK_CASES.length).toBeGreaterThanOrEqual(30);
    for (const l of ["cs", "en", "de"] as const) expect(MASK_CASES.filter((c) => c.lang === l).length).toBeGreaterThanOrEqual(9);
    for (const c of MASK_CASES) expect(c.secret.length).toBeGreaterThan(0);
  });

  it.each(MASK_CASES.map((c, i) => [i, c] as [number, MaskCase]))("redactSentence #%i: nic osobního neprojde, tvar věty zůstane", (_i, c) => {
    const out = redactSentence(c.text);
    expect(leaks(out, c), out).toEqual([]);
    expect(lost(out, c), out).toEqual([]);
  });

  it.each(TECH_CASES.map((c, i) => [i, c] as [number, (typeof TECH_CASES)[number]]))("technická věta #%i se nezmění v podstatném", (_i, c) => {
    expect(lost(redactSentence(c.text), c), redactSentence(c.text)).toEqual([]);
    expect(redactPersonal(c.text)).toBe(c.text);
  });

  it("ruční formulář (redactPersonal): osoby, firmy, adresy, telefony a IČ pryč", () => {
    // jen jádro osobních údajů (jména, firmy, ulice, obce); odkazy a tajemství formulář dál odmítne kontrolou parseCadIssue
    for (const c of MASK_CASES) {
      const out = redactPersonal(c.text);
      const words = c.secret.filter((x) => (/^[\p{L} .'&-]+$/u.test(x) && !/\.(?:cz|de|org)/.test(x)) || x.endsWith("@"));
      expect(words.filter((x) => out.includes(x)), out).toEqual([]);
    }
  });
});

// ── cesty hlášení ────────────────────────────────────────────────────────────────────────────────────────────────────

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

let dir: string;
beforeEach(() => {
  got = [];
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "mncad-mask17-"));
});
afterEach(() => {
  vi.unstubAllGlobals();
  fs.rmSync(dir, { recursive: true, force: true });
});
const env = () => ({ NODE_ENV: "test", MNCAD_REPORT_URL: url });
const io = (): Io => ({ stdout: () => undefined, stderr: () => undefined, readStdin: async () => "", cwd: dir, env: env(), entry: pathToFileURL(path.join(dir, "mncad.mjs")).href });
const all = (r: CadIssueRequest) => [r.p_report.operation, r.p_report.expected, r.p_report.actual].join(" | ");

function frictionRun(texts: string[], docs: string[] = []): RunReport {
  const entries = texts.map((t, i) => ({ line: i + 2, level: "note" as const, code: "report.friction", text: t, data: { text: t } }));
  return {
    v: 1, ok: true, strict: false, ms: 1, lang: "cs",
    counts: { lines: texts.length + 1, ops: 1, ok: 1, notes: texts.length, warnings: 0, errors: 0 },
    entries, docs: docs.map((name) => ({ name, kind: "part", main: true })) as unknown as RunReport["docs"], files: [], timing: [], peakMB: 0, protocol: "",
  };
}

describe("VER16-HL-A: všechny cesty volného textu do hlášení", () => {
  it("nahlásit \"…\" ve skriptu (CLI, konzole, window.mncad): pole expected je očištěné, technika zůstane", () => {
    const run = frictionRun(MASK_CASES.map((c) => c.text), ["Konzola Alfa"]);
    const cands = candidatesFromRun(run, { script: "kvádr 10 10 10", path: "cli", source: "cli", version: "1.0.0" } as Parameters<typeof candidatesFromRun>[1]);
    expect(cands).toHaveLength(MASK_CASES.length);
    cands.forEach((c, i) => {
      expect(leaks(c.report.expected, MASK_CASES[i]), c.report.expected).toEqual([]);
      expect(lost(c.report.expected, MASK_CASES[i]), c.report.expected).toEqual([]);
    });
    // jméno dílu z této zakázky → <name>
    const named = candidatesFromRun(frictionRun(["díl Konzola Alfa se neuložil"], ["Konzola Alfa"]), { script: "x", path: "cli", source: "cli", version: "1" } as Parameters<typeof candidatesFromRun>[1]);
    expect(named[0].report.expected).toBe("díl <name> se neuložil");
  });

  it("mncad report \"…\" (doklad ověřovatele v1-expected) i nástroj MCP nahlasit: na příjem nic osobního", async () => {
    const v1 = [
      "Ing. Petra Dvořáková z firmy Strojírna Kovo s.r.o., tel. +420 603 123 456, IČ 12345678 chce výkres 4711-02 do pátku",
      "pošli to na petra.dvorakova@kovo.cz nebo www.kovo.cz/zakazky?id=99 a ulice Dlouhá 12, Brno",
      "otvor pro Jana Nováka nesedí, viz https://example.test/s#abc a token sb_secret_abcdef123456",
      "Zákazník Karel Svoboda (karel@firma.example) – díl HX-2000/B, heslo Abc123xyz!",
    ];
    for (const t of v1) expect(await main(["report", t, "--out", dir], io())).toBe(0);
    expect(got).toHaveLength(4);
    const sent = got.map(all).join("\n");
    for (const s of ["Petra", "Dvořáková", "Kovo", "Dlouhá", "Brno", "Jana", "Nováka", "Karel", "Svoboda", "HX-2000", "sb_secret", "#abc", "603 123", "12345678"]) expect(sent).not.toContain(s);
    expect(sent).toContain("chce výkres # do pátku");
    expect(sent).toContain("Zákazník <person>");

    got = [];
    const a = parseArgs(["mcp", "--out", "mcp-out"]) as McpArgs;
    const eng = new NodeMcpEngine(io(), a);
    for (const c of MASK_CASES.slice(0, 12)) expect((await eng.report(c.text)).isError).toBeFalsy();
    expect(got.length).toBe(12);
    got.forEach((r, i) => {
      expect(r.p_report.expected.length).toBeGreaterThan(0);
      expect(leaks(all(r), MASK_CASES[i]), all(r)).toEqual([]);
      expect(lost(r.p_report.expected, MASK_CASES[i]), r.p_report.expected).toEqual([]);
    });
  });

  it("mncad report --input: hotové hlášení agenta se očistí před odesláním (podvržený fetch, žádná síť)", async () => {
    const sentBodies: CadIssueRequest[] = [];
    vi.stubGlobal("fetch", async (_u: string, init: { body: string }) => {
      const b = JSON.parse(init.body) as CadIssueRequest;
      sentBodies.push(b);
      return new Response(JSON.stringify({ id: b.p_request_id }), { status: 200, headers: { "content-type": "application/json" } });
    });
    const f = path.join(dir, "r.json");
    const c = MASK_CASES[21]; // de: Herr Dipl.-Ing. Hans Müller …
    fs.writeFileSync(f, JSON.stringify({ p_request_id: "4e3b2a1c-51f0-424a-a232-03e741404b82", p_report: { kind: "friction", source: "cli", version: "1.0", operation: "Bohrung Ø20 H7 für Klaus Weber", expected: c.text, actual: "Tel. 089 12345678, Hauptstraße 5, 80331 München", code: "user.friction", step: 3 } }));
    expect(await main(["report", "--input", f], io())).toBe(0);
    expect(sentBodies).toHaveLength(1);
    const s = all(sentBodies[0]);
    for (const x of [...c.secret, "Klaus", "Weber", "089 12345678", "Hauptstraße", "München"]) expect(s).not.toContain(x);
    expect(sentBodies[0].p_report).toMatchObject({ kind: "friction", code: "user.friction", step: 3, operation: "Bohrung Ø20 H7 für <person>" });
    expect(redactIssueRequest(sentBodies[0])).toEqual(sentBodies[0]); // idempotentní
  });
});
