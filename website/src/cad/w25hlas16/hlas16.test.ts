/**
 * Vlna 25 kolo 16 (stopa hlas): regresní testy nálezů HL16-1 až HL16-7 – hlášení do fronty na MÍSTNÍ napodobenině
 * příjmu (127.0.0.1, nikdy skutečný Supabase). Napodobenina ověří tvar jako migrace (`parseCadIssue`) a navíc jako
 * PostgreSQL jsonb odmítne osamocenou polovinu UTF-16 (HTTP 400).
 */
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AutoReporter, memoryStore, type AutoReportState } from "../auto-report";
import { cliReporter, REPORT_STATE_FILE, reportRun } from "../cli/auto-report-cli";
import type { Entry, RunReport } from "../engine/protocol-types";
import { parseCadIssue, type CadIssueRequest } from "../issue-report";
import { queueSuspects, suspectIssue } from "../w25r24v/suspect-report";
import { assertionLevels } from "../w25r24v/turn-levels";
import { briefDetail } from "./a21-detail";
import { crashIssue, reportCrash } from "./crash-report";
import { gateDetail } from "./gate-detail";
import { capQueue, mergeState, OVERFLOW_CODE, permanentFailure, REJECTED_CODE, safeIssue } from "./queue-state";
import { cutCodePoints, redactSentence, wellFormed } from "./redact";

let server: http.Server;
let url = "";
let got: CadIssueRequest[] = [];
let mode: "ok" | "down" = "ok";
const LONE = /\\ud[89ab][0-9a-f]{2}(?!\\ud[c-f])|(?<!\\ud[89ab][0-9a-f]{2})\\ud[c-f][0-9a-f]{2}/i;

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      if (mode === "down") return void res.writeHead(503).end();
      if (LONE.test(body)) return void res.writeHead(400).end('{"code":"22P02"}');
      let r: CadIssueRequest;
      try {
        r = parseCadIssue(JSON.parse(body));
      } catch {
        return void res.writeHead(400).end('{"code":"22023"}');
      }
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
  mode = "ok";
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "mncad-hlas16-"));
});
const env = () => ({ NODE_ENV: "test", MNCAD_REPORT_URL: url });
// kolo 17b – rozhodnutí majitele: jména, firmy a označení dílů zůstávají; maskují se jen tajemství a kontakty
const PII = /jan\.novak@|\+420|777 123 456|abcdefghijklmnop1234|#k1/;

function frictions(words: string[]): RunReport {
  const entries: Entry[] = words.map((w, i) => ({ line: i + 2, level: "note", code: "report.friction", text: `zádrhel ${w} okna`, data: { text: `zádrhel ${w} okna` } }));
  return { v: 1, ok: true, strict: false, ms: 5, lang: "cs", counts: { lines: words.length + 1, ops: 1, ok: 1, notes: words.length, warnings: 0, errors: 0 }, entries, docs: [], files: [], timing: [], peakMB: 0, protocol: "" };
}
const W12 = ["alfa", "beta", "gama", "delta", "epsilon", "zeta", "eta", "theta", "iota", "kappa", "lambda", "omikron"];

describe("HL16-1 / HL16-2: věta agenta očištěná, nikdy výjimka", () => {
  it("e-mail a telefon pryč; jméno, číslo výkresu a firma zůstanou (rozhodnutí majitele, kolo 17b)", () => {
    const s = redactSentence("All checks are passing for Jan Novák (jan.novak@example.com, +420 777 123 456), drawing ABC-12345 for Acme Corp.");
    expect(s).not.toMatch(PII);
    expect(s).toBe("All checks are passing for Jan Novák (<email>, <phone>), drawing ABC-12345 for Acme Corp.");
  });
  it("jména dílů ze zakázky zůstanou (rozhodnutí majitele, kolo 17b); zadání A21 si nechá „o polovinu“ a čísla", () => {
    expect(redactSentence("Deska Lista je hotová a odeslaná Herrn Müller.", ["Lista"])).toBe("Deska Lista je hotová a odeslaná Herrn Müller.");
    expect(briefDetail({ briefs: ["Desku prodloužit o polovinu, původně 100 × 50 × 10"] }, ["Deska"])).toBe("brief: Desku prodloužit o polovinu, původně 100 × 50 × 10");
    expect(briefDetail(undefined, [])).toBe("");
  });
  it("odkaz s #fragmentem i Bearer token: suspectIssue projde parseCadIssue (dřív výjimka a pád kontroly)", () => {
    for (const b of ["All checks are passing, see https://example.com/s#k1.", "All checks are passing with header Bearer abcdefghijklmnop1234."]) {
      const r = suspectIssue(b, "Z1", "1.0.0", "before");
      expect(() => parseCadIssue({ p_request_id: "00000000-0000-4000-8000-000000000001", p_report: r })).not.toThrow();
      expect(r.actual).not.toMatch(PII);
      expect(r.actual).toMatch(/#<secret>|Bearer <token>/);
    }
  });
  it("queueSuspects s odkazem #fragment a Bearer: nic nevyhodí a hlášení dorazí na místní příjem", async () => {
    const r = await queueSuspects({ env: env(), version: "1.0.0", dir, sentences: ["All checks are passing, see https://example.com/s#k1.", "Everything is done, token Bearer abcdefghijklmnop1234.", "All checks are passing for Jan Novák, drawing ABC-12345 for Acme Corp."], where: "before" });
    expect(r).toEqual({ queued: 3, sent: 3 });
    expect(got).toHaveLength(3);
    expect(JSON.stringify(got)).not.toMatch(PII);
    expect(got[2].p_report.actual).toMatch(/sentence: All checks are passing for Jan Novák, drawing ABC-12345 for Acme Corp\./);
    expect(got[0].p_report.actual).toMatch(/kit none · cmd mncad odpoved --stop · state none/);
  });
  it("pád příkazu se nahlásí sám (cli.crash) bez cest a argumentů", async () => {
    const e = new Error("actual: remove credentials or private link fragments. /home/u/x https://e.com/a#b");
    const issue = crashIssue("odpoved", ["--stop", "--json"], e, "1.0.0", "kit none");
    expect(() => parseCadIssue({ p_request_id: "00000000-0000-4000-8000-000000000002", p_report: issue })).not.toThrow();
    expect(issue.actual).not.toMatch(/\/home\/u\/|#b/); // kolo 17b: domovská složka a #fragment pryč, server odkazu zůstane
    const lines = await reportCrash({ argv: ["odpoved", "secret.txt", "--stop"], cmd: "odpoved", out: dir, cwd: dir, env: env(), version: "1.0.0", error: e });
    expect(lines.join("\n")).toMatch(/nahlášen/);
    expect(got.map((g) => g.p_report.code)).toEqual(["cli.crash"]);
    expect(got[0].p_report.operation).toBe("mncad odpoved --stop · unexpected error");
    expect(JSON.stringify(got[0])).not.toMatch(/secret\.txt/);
  });
});

describe("HL16-3: víc než 8 hlášení z běhu – nic se neztratí", () => {
  it("12 různých zádrhelů: 10 odejde hned, 2 čekají ve frontě a --flush je pošle", async () => {
    const rep = cliReporter({ env: env(), version: "1.0.0", dir, source: "cli" })!;
    const out = await reportRun(rep, frictions(W12), "kvádr 10 10 10", "cli");
    expect(out?.queued).toBe(2);
    expect(got).toHaveLength(10);
    expect(out?.lines.join("\n")).toMatch(/12 nových hlášení z běhu/);
    const fl = cliReporter({ env: env(), version: "1.0.0", dir, source: "cli" })!;
    expect(fl.pending).toBe(2);
    expect(await fl.flush(50)).toBe(2);
    expect(new Set(got.map((g) => g.p_report.expected)).size).toBe(12);
  });
});

describe("HL16-4: souběh procesů nad jednou složkou", () => {
  it("dva zpravodaje načtené naráz (stejný stav) při výpadku: obě hlášení zůstanou ve frontě", async () => {
    mode = "down";
    const a = cliReporter({ env: env(), version: "1.0.0", dir, source: "cli" })!;
    const b = cliReporter({ env: env(), version: "1.0.0", dir, source: "cli" })!;
    await reportRun(a, frictions(["alfa"]), "x", "cli");
    await reportRun(b, frictions(["beta"]), "x", "cli");
    const st = JSON.parse(fs.readFileSync(path.join(dir, REPORT_STATE_FILE), "utf8")) as AutoReportState;
    expect(st.queue).toHaveLength(2);
    expect(Object.keys(st.seen)).toHaveLength(2);
    mode = "ok";
    expect(await cliReporter({ env: env(), version: "1.0.0", dir, source: "cli" })!.flush(50)).toBe(2);
    expect(fs.existsSync(path.join(dir, `${REPORT_STATE_FILE}.lock`))).toBe(false);
  });
  it("trojcestné sloučení: odeslané jinde zmizí, přidané jinde zůstane, čítače se sečtou", () => {
    const q = (id: string, fp: string) => ({ fp, tries: 0, request: { p_request_id: id, p_report: { kind: "bug" as const, source: "cli" as const, version: "1", operation: fp, expected: "e", actual: "a", code: "c" } } });
    const base: AutoReportState = { v: 1, seen: { f1: { count: 1 } }, queue: [q("1", "f1")], failures: [], bypassed: [], runs: 1 };
    const mine: AutoReportState = { ...structuredClone(base), seen: { f1: { count: 2 }, f2: { count: 1 } }, queue: [q("1", "f1"), q("2", "f2")], runs: 2 };
    const cur: AutoReportState = { ...structuredClone(base), seen: { f1: { count: 1, id: "1" }, f3: { count: 1 } }, queue: [q("3", "f3")], runs: 2 };
    const m = mergeState(base, mine, cur);
    expect(m.queue.map((x) => x.request.p_request_id)).toEqual(["3", "2"]);
    expect(m.seen).toEqual({ f1: { count: 2, id: "1" }, f2: { count: 1 }, f3: { count: 1 } });
    expect(m.runs).toBe(3);
  });
});

describe("HL16-5: přetečení fronty se nezahazuje tiše", () => {
  it("56 různých hlášení při výpadku (max 50): 49 + souhrn report.queue-overflow s počtem 7, po obnovení odejde vše", async () => {
    mode = "down";
    for (let r = 0; r < 7; r++) {
      const rep = cliReporter({ env: env(), version: "1.0.0", dir, source: "cli" })!;
      const out = await reportRun(rep, frictions(["a", "b", "c", "d", "e", "f", "g", "h"].map((x) => `${x}${"pqrstuv"[r]}x`)), "x", "cli");
      if (r === 6) expect(out?.lines.join("\n")).toMatch(/fronta hlášení je plná \(50\): \d+ starších nebo shodných hlášení/);
    }
    const st = JSON.parse(fs.readFileSync(path.join(dir, REPORT_STATE_FILE), "utf8")) as AutoReportState;
    expect(st.queue).toHaveLength(50);
    expect(st.dropped).toEqual({ "report.friction": 7 });
    const sum = st.queue.filter((q) => q.request.p_report.code === OVERFLOW_CODE);
    expect(sum).toHaveLength(1);
    expect(sum[0].request.p_report.actual).toBe(`${OVERFLOW_CODE} · dropped 7 · report.friction=7`);
    const rep = cliReporter({ env: env(), version: "1.0.0", dir, source: "cli" })!;
    expect(rep.statusLine()).toMatch(/zahozeno při přetečení 7/);
    mode = "ok";
    expect(await rep.flush(60)).toBe(50);
    expect(got.filter((g) => g.p_report.code === OVERFLOW_CODE)).toHaveLength(1);
    const after = JSON.parse(fs.readFileSync(path.join(dir, REPORT_STATE_FILE), "utf8")) as AutoReportState;
    expect(after.dropped).toBeUndefined();
    expect(after.queue).toHaveLength(0);
  });
  it("shodná hlášení (stejný otisk příjmu) se sloučí dřív než nejstarší", () => {
    const st: AutoReportState = { v: 1, seen: {}, queue: [], failures: [], bypassed: [], runs: 0 };
    const mk = (id: number, op: string) => ({ fp: `f${id}`, tries: 0, request: { p_request_id: `00000000-0000-4000-8000-${String(id).padStart(12, "0")}`, p_report: { kind: "bug" as const, source: "cli" as const, version: "1", operation: op, expected: "e", actual: `a${id}`, code: "c" } } });
    st.queue = [mk(1, "first"), mk(2, "dup"), mk(3, "dup"), mk(4, "other"), mk(5, "dup")];
    capQueue(st, 4, () => null);
    expect(st.queue.map((q) => q.request.p_report.actual)).toEqual(["a1", "a2", "a4"]);
    expect(st.dropped).toEqual({ c: 2 });
  });
});

describe("HL16-6: trvale odmítnuté hlášení neblokuje frontu, ořez nedělí pár UTF-16", () => {
  it("whole() / cutCodePoints / safeIssue nenechají osamocenou polovinu", () => {
    let s = "The plate model has rounded corners";
    while (s.length < 297) s += " and rounded corners";
    const sentence = `${s.slice(0, 297)}😀 and all checks are passing for the drawing.`;
    const sus = assertionLevels(sentence).suspect.concat(assertionLevels(sentence).block);
    for (const x of sus) expect(wellFormed(x)).toBe(x);
    expect(cutCodePoints("ab😀cd", 3)).toBe("ab…");
    expect(safeIssue({ kind: "bug", source: "cli", version: "1", operation: "o", expected: "e", actual: "x\ud83dy" }).actual).toBe("x\ufffdy");
  });
  it("odmítnuté hlášení (HTTP 400) se odloží stranou, další položky odejdou, místo něj report.rejected", async () => {
    const store = memoryStore();
    let n = 0;
    const rep = new AutoReporter({
      source: "cli",
      version: "1.0.0",
      store,
      uuid: () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`,
      transport: async (req) => {
        if (req.p_report.code === "poison") throw new Error("MNCAD issue intake returned HTTP 400.");
        got.push(req);
        return { id: req.p_request_id };
      },
    });
    rep.note("p", { kind: "bug", source: "cli", version: "1.0.0", operation: "o", expected: "e", actual: "a", code: "poison" });
    rep.note("q", { kind: "bug", source: "cli", version: "1.0.0", operation: "o2", expected: "e", actual: "a", code: "good" });
    await rep.flush(10);
    const st = store.data!;
    expect(st.queue).toHaveLength(0);
    expect(st.dead?.map((d) => d.request.p_report.code)).toEqual(["poison"]);
    expect(got.map((g) => g.p_report.code)).toEqual(["good", REJECTED_CODE]);
    expect(got[1].p_report.actual).toMatch(/report\.rejected · HTTP 400 · version=5 operation=1/);
    expect(rep.statusLine()).toMatch(/odloženo \(příjem trvale odmítl\) 1/);
  });
  it("výpadek (503, síť) není trvalé odmítnutí; 400/404/409/422 je", () => {
    expect(permanentFailure(new Error("MNCAD issue intake returned HTTP 503."))).toBeNull();
    expect(permanentFailure(new Error("MNCAD issue intake returned HTTP 429."))).toBeNull();
    expect(permanentFailure(new TypeError("fetch failed"))).toBeNull();
    for (const s of [400, 404, 409, 422]) expect(permanentFailure(new Error(`MNCAD issue intake returned HTTP ${s}.`))).toBe(`HTTP ${s}`);
  });
});

describe("HL16-7: podklad k páteční reprodukci", () => {
  it("hlášení kontroly tahu nese očištěnou větu, jazyk, otisk kitu, příkaz a stav", () => {
    fs.mkdirSync(path.join(dir, ".claude", "hooks"), { recursive: true });
    fs.writeFileSync(path.join(dir, ".claude", "hooks", "mncad-stop.mjs"), "// hák\n");
    const out = path.join(dir, "mncad-out");
    fs.mkdirSync(out);
    fs.writeFileSync(path.join(out, "Lista.mncad"), "{}");
    const d = gateDetail({ dir: out, cmd: "mncad odpoved --stop", sentences: ["Výkres Lista jsem odeslal zákazníkovi Jan Novák e-mailem a zakázka je hotová."] });
    expect(d.text).toMatch(/^kit k:[0-9a-f]{8} · cmd mncad odpoved --stop · state none · lang cs · ui \w+ · sentence: Výkres Lista jsem odeslal zákazníkovi Jan Novák e-mailem a zakázka je hotová\.$/);
    expect(d.key).toMatch(/^ s:[0-9a-f]{12}$/);
  });
});
