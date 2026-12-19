/**
 * Vlna 25 kolo 17b (mask) – ROZHODNUTÍ MAJITELE 19. 12. 2026: text hlášení zůstává tak, jak ho uživatel / agent napsal.
 * Jména, firmy, adresy, označení dílů a výkresů ani technický text se NEMASKUJÍ; maskují se jen tajemství (tokeny, hesla,
 * tajné části odkazu) a přímé kontakty (e-maily, telefony, domovská složka uživatele).
 * Cesty: `nahlásit "…"` ve skriptu (CLI / konzole / window.mncad – candidatesFromRun), `mncad report "…"`, nástroj MCP
 * `nahlasit`, `mncad report --input`, věta R24 / A21 / gate / pád (redactSentence) a ruční formulář (redactSecrets).
 * Příjem je jen místní server 127.0.0.1 nebo podvržený fetch – nikdy skutečný Supabase.
 */
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { candidatesFromRun, maskProse } from "../auto-report";
import type { RunReport } from "../engine/protocol-types";
import { parseCadIssue, type CadIssueRequest } from "../issue-report";
import { parseArgs, type McpArgs } from "../cli/args";
import { main, type Io } from "../cli/main";
import { NodeMcpEngine } from "../cli/mcp";
import { redactSentence } from "../w25hlas16/redact";
import { redactIssueRequest } from "./issue-input";
import { redactSecrets } from "./redact-secrets";
import { KEEP_CASES, MIXED_CASES, SECRET_CASES, TECH_SENTENCES } from "./sentences";

const leaks = (out: string, c: { secret: string[] }) => c.secret.filter((s) => out.includes(s));
/** všechna jádra a obaly, kterými jde volný text do hlášení */
const ALL: [string, (t: string) => string][] = [
  ["redactSecrets", (t) => redactSecrets(t)],
  ["redactSecrets(formulář)", (t) => redactSecrets(t, { keepFragments: true })],
  ["redactSentence", (t) => redactSentence(t, ["Lista", "Konzola"], 2000)],
  ["maskProse", (t) => maskProse(t)],
];
const ok = (t: string) => expect(() => parseCadIssue({ p_request_id: "00000000-0000-4000-8000-000000000001", p_report: { kind: "friction", source: "cli", version: "1", operation: "-", expected: t, actual: "-" } })).not.toThrow();

describe("(a) technické věty cs / en / de: ÚPLNĚ beze změny", () => {
  it("aspoň 300 vět, každý jazyk aspoň 80", () => {
    expect(TECH_SENTENCES.length).toBeGreaterThanOrEqual(300);
    for (const l of ["cs", "en", "de"] as const) expect(TECH_SENTENCES.filter((c) => c.lang === l).length).toBeGreaterThanOrEqual(80);
  });
  it("každá věta projde všemi cestami beze změny (materiály, úpravy, normy, závity, tolerance, GD&T, značení)", () => {
    const bad: string[] = [];
    for (const { text } of TECH_SENTENCES) for (const [n, f] of ALL) if (f(text) !== text) bad.push(`${n}: ${text} → ${f(text)}`);
    expect(bad).toEqual([]);
  });
  it("sonda majitele (techprobe): materiály, normy, závity, obchodní značky, zinkování", () => {
    for (const t of ["X153CrMoV12", "42CrMo4", "S235JR", "ISO 2768-mK", "M10×1,25-6H", "Toolox 44, Hardox 450, Vanadis 23, Böhler K340", "Fe/Zn8/A", "ISO 5817-B", "CuZn39Pb3 (CW614N)", "4711-02", "KL-123", "EN AW-6082 T6", "16MnCr5", "X5CrNi18-10"]) {
      const s = `Údaj ${t} v textu.`;
      for (const [n, f] of ALL) expect(f(s), n).toBe(s);
    }
  });
  it("pravidla telefonu a cesty nezasáhnou technické údaje", () => {
    const s = "Fe/Zn8/A, 0,8–1,2, 58-60 HRC, ČSN 11 373, 1.2379, H7/g6, 30° ±0°30′, +0,05/-0,02, 60+2 HRC, Ø40 H7/k6, 1:10, Tr 20×4";
    for (const [n, f] of ALL) expect(f(s), n).toBe(s);
  });
});

describe("(b) jména osob, firmy, adresy, čísla výkresů: záměrně beze změny (rozhodnutí majitele)", () => {
  it("aspoň 30 vět ve třech jazycích", () => {
    expect(KEEP_CASES.length).toBeGreaterThanOrEqual(30);
    for (const l of ["cs", "en", "de"] as const) expect(KEEP_CASES.filter((c) => c.lang === l).length).toBeGreaterThanOrEqual(9);
  });
  it.each(KEEP_CASES.map((c, i) => [i, c.text] as [number, string]))("#%i beze změny: %s", (_i, text) => {
    for (const [n, f] of ALL) expect(f(text), n).toBe(text);
  });
});

describe("(c) tokeny, hesla, e-maily, telefony, tajné odkazy, domovské složky: maskované 100 %", () => {
  it("aspoň 30 vět ve třech jazycích", () => {
    expect(SECRET_CASES.length).toBeGreaterThanOrEqual(30);
    for (const l of ["cs", "en", "de"] as const) expect(SECRET_CASES.filter((c) => c.lang === l).length).toBeGreaterThanOrEqual(9);
  });
  it.each(SECRET_CASES.map((c, i) => [i, c] as [number, (typeof SECRET_CASES)[number]]))("#%i nic tajného neprojde", (_i, c) => {
    for (const [n, f] of ALL) {
      if (n === "redactSecrets(formulář)" && /#/.test(c.placeholder)) continue; // formulář #fragment záměrně nechá a odmítne (níže)
      const out = f(c.text);
      expect(leaks(out, c), `${n}: ${out}`).toEqual([]);
      expect(out, n).toContain(c.placeholder);
      ok(out);
    }
  });
  it("formulář: soukromý odkaz s #fragmentem nechá, aby ho kontrola příjmu odmítla (e2e cad-w25-ver)", () => {
    const out = redactSecrets("https://mnastrojarna.cz/s#Ab3kZ9xQ2m", { keepFragments: true });
    expect(out).toBe("https://mnastrojarna.cz/s#Ab3kZ9xQ2m");
    expect(() => parseCadIssue({ p_request_id: "00000000-0000-4000-8000-000000000001", p_report: { kind: "friction", source: "browser", version: "1", operation: "-", expected: out, actual: "-" } })).toThrow(/private link/);
  });
  it("idempotentní: druhé očištění nic nezmění", () => {
    for (const c of [...SECRET_CASES, ...MIXED_CASES]) {
      const once = redactSentence(c.text, [], 2000);
      expect(redactSentence(once, [], 2000)).toBe(once);
    }
  });
});

describe("(d) smíšené: zmizí jen tajemství / kontakt, technika zůstane přesně", () => {
  it("aspoň 20 vět", () => expect(MIXED_CASES.length).toBeGreaterThanOrEqual(20));
  it.each(MIXED_CASES.map((c, i) => [i, c] as [number, (typeof MIXED_CASES)[number]]))("#%i", (_i, c) => {
    expect(redactSecrets(c.text)).toBe(c.expect);
    expect(redactSentence(c.text, [], 2000)).toBe(c.expect);
    expect(maskProse(c.text)).toBe(c.expect);
    ok(c.expect);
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
  it("nahlásit \"…\" ve skriptu (CLI, konzole, window.mncad): text beze změny, jen tajemství a kontakty pryč", () => {
    const texts = [...TECH_SENTENCES.slice(0, 40).map((c) => c.text), ...KEEP_CASES.map((c) => c.text), ...MIXED_CASES.map((c) => c.text)];
    const want = [...TECH_SENTENCES.slice(0, 40).map((c) => c.text), ...KEEP_CASES.map((c) => c.text), ...MIXED_CASES.map((c) => c.expect)];
    const cands = candidatesFromRun(frictionRun(texts, ["Konzola Alfa"]), { script: "kvádr 10 10 10", path: "cli", source: "cli", version: "1.0.0" } as Parameters<typeof candidatesFromRun>[1]);
    expect(cands.map((c) => c.report.expected)).toEqual(want);
    const sec = candidatesFromRun(frictionRun(SECRET_CASES.map((c) => c.text)), { script: "x", path: "cli", source: "cli", version: "1" } as Parameters<typeof candidatesFromRun>[1]);
    sec.forEach((c, i) => expect(leaks(c.report.expected, SECRET_CASES[i]), c.report.expected).toEqual([]));
    // jméno dílu z této zakázky zůstane (rozhodnutí majitele)
    const named = candidatesFromRun(frictionRun(["díl Konzola Alfa se neuložil"], ["Konzola Alfa"]), { script: "x", path: "cli", source: "cli", version: "1" } as Parameters<typeof candidatesFromRun>[1]);
    expect(named[0].report.expected).toBe("díl Konzola Alfa se neuložil");
  });

  it("mncad report \"…\" (doklad ověřovatele v1-expected) i nástroj MCP nahlasit: text beze změny, tajemství a kontakty pryč", async () => {
    const v1 = [
      "Ing. Petra Dvořáková z firmy Strojírna Kovo s.r.o., tel. +420 603 123 456, IČ 12345678 chce výkres 4711-02 do pátku",
      "pošli to na petra.dvorakova@kovo.cz nebo www.kovo.cz/zakazky?id=99 a ulice Dlouhá 12, Brno",
      "otvor pro Jana Nováka nesedí, viz https://example.test/s#abc a token sb_secret_abcdef123456",
      "Zákazník Karel Svoboda (karel@firma.example) – díl HX-2000/B, heslo Abc123xyz!",
      "Materiál 1.2379 (X153CrMoV12), kalit na 54 HRC, nitridovat, popsat laserem, |⌖|Ø0,05 Ⓜ|A|B|, ISO 2768-mK",
    ];
    for (const t of v1) expect(await main(["report", t, "--out", dir], io())).toBe(0);
    expect(got).toHaveLength(5);
    const sent = got.map(all).join("\n");
    for (const s of ["petra.dvorakova", "id=99", "#abc", "sb_secret", "603 123", "karel@", "Abc123xyz"]) expect(sent).not.toContain(s);
    expect(sent).toContain("Ing. Petra Dvořáková z firmy Strojírna Kovo s.r.o., tel. <phone>, IČ 12345678 chce výkres 4711-02 do pátku");
    expect(sent).toContain("pošli to na <email> nebo www.kovo.cz/zakazky?<secret> a ulice Dlouhá 12, Brno");
    expect(sent).toContain("otvor pro Jana Nováka nesedí, viz https://example.test/s#<secret> a token <token>");
    expect(sent).toContain("Zákazník Karel Svoboda (<email>) – díl HX-2000/B, heslo <secret>");
    expect(sent).toContain(v1[4]);

    got = [];
    const a = parseArgs(["mcp", "--out", "mcp-out"]) as McpArgs;
    const eng = new NodeMcpEngine(io(), a);
    const mcp = [...KEEP_CASES.slice(0, 4).map((c) => [c.text, c.text]), ...MIXED_CASES.slice(0, 4).map((c) => [c.text, c.expect]), [TECH_SENTENCES[5].text, TECH_SENTENCES[5].text]];
    for (const [t] of mcp) expect((await eng.report(t)).isError).toBeFalsy();
    expect(got.length).toBe(mcp.length);
    got.forEach((r, i) => expect(r.p_report.expected).toBe(mcp[i][1]));
  });

  it("mncad report --input: hotové hlášení agenta se očistí před odesláním (podvržený fetch, žádná síť)", async () => {
    const sentBodies: CadIssueRequest[] = [];
    vi.stubGlobal("fetch", async (_u: string, init: { body: string }) => {
      const b = JSON.parse(init.body) as CadIssueRequest;
      sentBodies.push(b);
      return new Response(JSON.stringify({ id: b.p_request_id }), { status: 200, headers: { "content-type": "application/json" } });
    });
    const f = path.join(dir, "r.json");
    const c = MIXED_CASES[16]; // de: Toleranzrahmen … Tel. …
    fs.writeFileSync(f, JSON.stringify({ p_request_id: "4e3b2a1c-51f0-424a-a232-03e741404b82", p_report: { kind: "friction", source: "cli", version: "1.0", operation: "Bohrung Ø20 H7 für Klaus Weber", expected: c.text, actual: "Tel. 089 12345678, Hauptstraße 5, 80331 München\nWerkstoff 1.2379, härten auf 54 HRC", code: "user.friction", step: 3 } }));
    expect(await main(["report", "--input", f], io())).toBe(0);
    expect(sentBodies).toHaveLength(1);
    expect(all(sentBodies[0])).not.toContain("12345678");
    expect(sentBodies[0].p_report).toMatchObject({
      kind: "friction", code: "user.friction", step: 3, operation: "Bohrung Ø20 H7 für Klaus Weber", expected: c.expect,
      actual: "Tel. <phone>, Hauptstraße 5, 80331 München\nWerkstoff 1.2379, härten auf 54 HRC",
    });
    expect(redactIssueRequest(sentBodies[0])).toEqual(sentBodies[0]); // idempotentní
  });
});
