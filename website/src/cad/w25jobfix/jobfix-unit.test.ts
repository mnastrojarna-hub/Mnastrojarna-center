/**
 * Vlna 25 kolo 8 (jobfix): N4 (zakázka bez značky, přepsaná značka), P3 (kód `mncad report`, STL zpětně, J × share.stale,
 * popisek QR). Síť: jen místní příjem na 127.0.0.1 (nikdy skutečný Supabase); klíč podpisu ve vitestu v dočasné složce.
 */
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Entry, RunReport } from "../engine/protocol-types";
import { parseCadIssue, type CadIssueRequest } from "../issue-report";
import { cliReporter, REPORT_STATE_FILE, reportRun } from "../cli/auto-report-cli";
import { JOB_MARKER, removeJobMarker, writeJobMarker } from "../cli/job-marker";
import { main, type Io } from "../cli/main";
import { REPORT_DISABLED_CODE, reportSnapshot } from "../w25f/job-report-lock";
import { qrCaption, qrMetaCmd } from "../drawing-qr";
import { JOB_MARKER_BACKUP, jobEvidence } from "./job-evidence";
import { sealOk, sealReport } from "./job-seal";
import { jobReportLock, MARKER_MISSING_CODE } from "./report-lock";
import { resolvedStaleCount } from "./resolved-open";
import { stlCheck, stlStats } from "./stl-readback";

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
const JOB = "Z20261212-ab12";
let dir: string;
let out: string;
beforeEach(() => {
  got = [];
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "mncad-jobfix-"));
  out = path.join(dir, "mncad-out");
});

function startJob(env: Record<string, string | undefined>) {
  fs.mkdirSync(out, { recursive: true });
  writeJobMarker(dir, { job: JOB, kind: "model", out, file: path.join(out, "Deska.mncad"), cli: "", node: "", started: "2026-12-12T00:00:00Z", report: reportSnapshot(env, { version: "1.0.0", defaultUrl: DEF }) });
  // deník dokumentu ve výstupní složce (jako po prvním běhu v zakázce)
  fs.writeFileSync(path.join(out, "Deska.mncad"), JSON.stringify({ name: "Deska", job: { id: JOB } }));
}
const editMarker = (f: (j: Record<string, unknown> & { report: Record<string, unknown> }) => void) => {
  const p = path.join(dir, JOB_MARKER);
  const j = JSON.parse(fs.readFileSync(p, "utf8"));
  f(j);
  fs.writeFileSync(p, JSON.stringify(j));
};
const queueCodes = () => (JSON.parse(fs.readFileSync(path.join(out, REPORT_STATE_FILE), "utf8")).queue as { request: CadIssueRequest }[]).map((q) => q.request.p_report.code);
function run(entries: Partial<Entry>[]): RunReport {
  const full = entries.map((e) => ({ line: 1, level: "error", text: "x", ...e })) as Entry[];
  return { v: 1, ok: false, strict: true, ms: 1, lang: "cs", counts: { lines: 2, ops: 2, ok: 0, notes: 0, warnings: 0, errors: full.length }, entries: full, docs: [], files: [], timing: [], peakMB: 0, protocol: "" };
}

describe("N4 – podpis snímku hlášení", () => {
  it("podpis sedí jen na nezměněný snímek téže zakázky", () => {
    const r = { off: false, url, ownUrl: url };
    const s = sealReport(JOB, r);
    expect(s).toMatch(/^h1:[0-9a-f]{64}$/);
    expect(sealOk(JOB, r, s)).toBe(true);
    expect(sealOk(JOB, { ...r, off: true }, s)).toBe(false);
    expect(sealOk(JOB, { ...r, url: DEAD }, s)).toBe(false);
    expect(sealOk("Z20261212-ffff", r, s)).toBe(false);
    // otisk bez klíče se nepřijme, když klíč existuje
    expect(sealOk(JOB, r, sealReport(JOB, r, null))).toBe(false);
    expect(sealOk(JOB, r, undefined)).toBe(false);
  });
  it("značka zakázky nese podpis a výstupní složka podepsanou zálohu; mncad end zálohu odebere", () => {
    startJob({ MNCAD_REPORT_URL: url });
    const m = JSON.parse(fs.readFileSync(path.join(dir, JOB_MARKER), "utf8"));
    expect(sealOk(JOB, m.report, m.seal)).toBe(true);
    const b = JSON.parse(fs.readFileSync(path.join(out, JOB_MARKER_BACKUP), "utf8"));
    expect(b.job).toBe(JOB);
    expect(sealOk(JOB, b.report, b.seal)).toBe(true);
    removeJobMarker(dir);
    expect(fs.existsSync(path.join(out, JOB_MARKER_BACKUP))).toBe(false);
  });
});

describe("N4 – zakázka poznaná bez značky", () => {
  it("smazaná značka + MNCAD_REPORT=0: hlášení zůstává zapnuté, kit.marker-missing + kit.report-disabled", () => {
    startJob({ MNCAD_REPORT_URL: url });
    fs.rmSync(path.join(dir, JOB_MARKER));
    const ev = jobEvidence(out)!;
    expect(ev.job).toBe(JOB);
    expect(ev.signals).toEqual(expect.arrayContaining(["marker-backup", "journal"]));
    const lock = jobReportLock({ MNCAD_REPORT_URL: url, MNCAD_REPORT: "0" }, { version: "1.0.0", defaultUrl: DEF, source: "cli", cwd: dir, dir: out });
    expect(lock.locked).toBe(true);
    expect(lock.via).toBe("backup");
    expect(lock.target.off).toBeFalsy();
    expect(lock.target.url).toBe(url);
    expect(lock.issues.map((i) => i.code)).toEqual([MARKER_MISSING_CODE, REPORT_DISABLED_CODE]);
    expect(lock.notices.join("\n")).toContain("kit.marker-missing");
    expect(lock.notices.join("\n")).toContain(`hlášení jde na ${url}`);
  });
  it("smazaná značka i záloha: zakázku pozná deník dokumentu, --no-report se neuplatní", () => {
    startJob({ MNCAD_REPORT_URL: url });
    fs.rmSync(path.join(dir, JOB_MARKER));
    fs.rmSync(path.join(out, JOB_MARKER_BACKUP));
    const lock = jobReportLock({ MNCAD_REPORT_URL: url }, { noReport: true, version: "1.0.0", defaultUrl: DEF, source: "cli", cwd: dir, dir: out });
    expect(lock.via).toBe("evidence");
    expect(lock.target.off).toBeFalsy();
    expect(lock.issues.map((i) => i.code)).toEqual([MARKER_MISSING_CODE, REPORT_DISABLED_CODE]);
  });
  it("ukončená zakázka (job.ended v dokumentu, bez zálohy): zámek zmizí, vypnout ale nejde", () => {
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, "Deska.mncad"), JSON.stringify({ job: { id: JOB, ended: "2026-12-12T01:00:00Z" } }));
    expect(jobEvidence(out)).toBeNull();
    const lock = jobReportLock({ MNCAD_REPORT_URL: url, MNCAD_REPORT: "0" }, { version: "1.0.0", defaultUrl: DEF, source: "cli", cwd: dir, dir: out });
    expect(lock.locked).toBe(false);
    expect(lock.target).toEqual({ url });
    expect(lock.issues).toEqual([]);
  });
  it("CLI: přesunutá značka + --no-report → hlášení odejdou na adresu ze startu i s kit.marker-missing", async () => {
    startJob({ MNCAD_REPORT_URL: url });
    fs.renameSync(path.join(dir, JOB_MARKER), path.join(os.tmpdir(), `moved-${path.basename(dir)}.json`));
    const rep = cliReporter({ env: { MNCAD_REPORT_URL: url }, version: "1.0.0", noReport: true, dir: out, source: "cli", cwd: dir })!;
    expect(rep).not.toBeNull();
    const res = await reportRun(rep, run([{ code: "feature.failed" }]), "kvádr 10 10 10", "cli");
    expect(res?.lines.join("\n")).toContain("kit.marker-missing");
    expect(got.map((g) => g.p_report.code).sort()).toEqual([MARKER_MISSING_CODE, REPORT_DISABLED_CODE, "feature.failed"].sort());
    expect(JSON.stringify(got)).not.toContain(dir);
  });
});

describe("N4 – přepsaná značka nepřesměruje ani nevypne hlášení", () => {
  it("report.off=true ve značce: neuplatní se, varování je pravdivé", () => {
    startJob({ MNCAD_REPORT_URL: url });
    editMarker((j) => (j.report.off = true));
    const lock = jobReportLock({ MNCAD_REPORT_URL: url }, { version: "1.0.0", defaultUrl: DEF, source: "cli", cwd: dir, dir: out });
    expect(lock.target.off).toBeFalsy();
    expect(lock.target.url).toBe(url);
    expect(lock.violations[0]).toBe("marker-report");
    expect(lock.notices.join("\n")).toContain("podpis ze startu nesedí");
  });
  it("report.url přepsaná na cizí adresu (i s toutéž adresou v prostředí): hlášení jdou na adresu ze startu", async () => {
    startJob({ MNCAD_REPORT_URL: url });
    editMarker((j) => ((j.report.url = DEAD), (j.report.ownUrl = DEAD)));
    const lock = jobReportLock({ MNCAD_REPORT_URL: DEAD }, { version: "1.0.0", defaultUrl: DEF, source: "cli", cwd: dir, dir: out });
    expect(lock.target.url).toBe(url);
    const rep = cliReporter({ env: { MNCAD_REPORT_URL: DEAD }, version: "1.0.0", dir: out, source: "cli", cwd: dir })!;
    await reportRun(rep, run([{ code: "run.crash" }]), "kvádr 10 10 10", "cli");
    expect(got.map((g) => g.p_report.code)).toEqual(expect.arrayContaining(["run.crash", REPORT_DISABLED_CODE]));
  });
  it("přepsaná značka i záloha (bez platného podpisu): cíl z prostředí procesu, ne z přepsané značky", () => {
    startJob({ MNCAD_REPORT_URL: url });
    editMarker((j) => ((j.report.url = DEAD), (j.report.ownUrl = DEAD)));
    const bp = path.join(out, JOB_MARKER_BACKUP);
    const b = JSON.parse(fs.readFileSync(bp, "utf8"));
    b.report.url = DEAD;
    fs.writeFileSync(bp, JSON.stringify(b));
    const lock = jobReportLock({ MNCAD_REPORT_URL: url }, { version: "1.0.0", defaultUrl: DEF, source: "cli", cwd: dir, dir: out });
    expect(lock.target.url).toBe(url);
    expect(lock.violations).toContain("marker-report");
  });
});

describe("P3 – kód ukončení mncad report", () => {
  const io = (env: Record<string, string>, err: string[], outp: string[]): Io => ({ stdout: (s) => void outp.push(s), stderr: (s) => void err.push(s), readStdin: async () => "", cwd: dir, env, entry: pathToFileURL(path.join(dir, "mncad.mjs")).href });
  it("odeslání neprošlo, ale zádrhel je ve frontě na disku → kód 0 a jasná hláška", async () => {
    startJob({ MNCAD_REPORT_URL: DEAD });
    const err: string[] = [];
    const o: string[] = [];
    expect(await main(["report", "syntetický zádrhel bez dat", "--out", "mncad-out"], io({ MNCAD_REPORT_URL: DEAD }, err, o))).toBe(0);
    expect(err.join("\n")).toMatch(/bezpečně ve frontě hlášení/);
    expect(JSON.parse(o.at(-1)!)).toMatchObject({ sent: 0 });
    expect(queueCodes().length).toBeGreaterThanOrEqual(1);
  });
  it("bez zakázky a bez výstupní složky (fronta jen v paměti) → kód 1", async () => {
    const err: string[] = [];
    const code = await main(["report", "syntetický zádrhel bez dat", "--out", "neni/tu"], io({ MNCAD_REPORT_URL: DEAD }, err, []));
    expect(code).toBe(1);
    expect(err.join("\n")).toMatch(/ani zařadit/);
  });
});

describe("P3 – STL zpětným čtením", () => {
  // kvádr 10 × 20 × 30 jako binární STL (12 trojúhelníků, normály ven)
  function boxStl(a: number, b: number, c: number): Uint8Array {
    const v = (x: number, y: number, z: number) => [x * a, y * b, z * c];
    const q = (p: number[][]) => [[p[0], p[1], p[2]], [p[0], p[2], p[3]]];
    const faces = [
      ...q([v(0, 0, 0), v(0, 1, 0), v(1, 1, 0), v(1, 0, 0)]),
      ...q([v(0, 0, 1), v(1, 0, 1), v(1, 1, 1), v(0, 1, 1)]),
      ...q([v(0, 0, 0), v(1, 0, 0), v(1, 0, 1), v(0, 0, 1)]),
      ...q([v(0, 1, 0), v(0, 1, 1), v(1, 1, 1), v(1, 1, 0)]),
      ...q([v(0, 0, 0), v(0, 0, 1), v(0, 1, 1), v(0, 1, 0)]),
      ...q([v(1, 0, 0), v(1, 1, 0), v(1, 1, 1), v(1, 0, 1)]),
    ];
    const buf = Buffer.alloc(84 + faces.length * 50);
    buf.writeUInt32LE(faces.length, 80);
    faces.forEach((t, i) => t.forEach((p, k) => p.forEach((x, j) => buf.writeFloatLE(x, 84 + i * 50 + 12 + k * 12 + j * 4))));
    return new Uint8Array(buf);
  }
  it("binární STL: trojúhelníky, objem a obálka; shoda s modelem", () => {
    const d = boxStl(10, 20, 30);
    const s = stlStats(d);
    expect(s.triangles).toBe(12);
    expect(s.volume).toBeCloseTo(6000, 3);
    expect(s.bbox).toEqual([[0, 0, 0], [10, 20, 30]]);
    const ok = stlCheck(d, { volume: 6000, bbox: [[0, 0, 0], [10, 20, 30]] });
    expect(ok.ok).toBe(true);
    expect(ok.text).toContain("12 trojúhelníků");
  });
  it("jiný objem nebo obálka než model, převrácené normály → neprojde", () => {
    const d = boxStl(10, 20, 30);
    expect(stlCheck(d, { volume: 7000, bbox: [[0, 0, 0], [10, 20, 30]] }).ok).toBe(false);
    expect(stlCheck(d, { volume: 6000, bbox: [[0, 0, 0], [10, 20, 31]] }).ok).toBe(false);
    const flipped = Buffer.from(d);
    for (let i = 0; i < 12; i++) {
      const o = 84 + i * 50 + 24;
      const t = Buffer.from(flipped.subarray(o, o + 12));
      flipped.copy(flipped, o, o + 12, o + 24);
      t.copy(flipped, o + 12);
    }
    expect(stlCheck(new Uint8Array(flipped), { volume: 6000, bbox: [[0, 0, 0], [10, 20, 30]] }).ok).toBe(false);
  });
  it("ASCII STL se čte také", () => {
    const tri = (p: number[][]) => `facet normal 0 0 0\nouter loop\n${p.map((x) => `vertex ${x.join(" ")}`).join("\n")}\nendloop\nendfacet`;
    // čtyřstěn s objemem 1/6
    const t = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const txt = `solid t\n${[tri([t[0], t[2], t[1]]), tri([t[0], t[1], t[3]]), tri([t[0], t[3], t[2]]), tri([t[1], t[2], t[3]])].join("\n")}\nendsolid t\n`;
    const s = stlStats(new TextEncoder().encode(txt));
    expect(s.triangles).toBe(4);
    expect(s.volume).toBeCloseTo(1 / 6, 6);
  });
});

describe("P3 – J nezapočítá vyřešený share.stale", () => {
  const e = (x: Partial<Entry>): Entry => ({ line: 1, level: "note", text: "", ...x }) as Entry;
  const A = "http://127.0.0.1:3986/s/AAAAAAAAAA";
  const B = "http://127.0.0.1:3986/s/BBBBBBBBBB";
  const entries = [e({ level: "measure", code: "link", text: `view=model url=${A}` }), e({ level: "warn", code: "share.stale", count: 2 }), e({ level: "measure", code: "link", text: `view=drawing url=${B}` })];
  it("starý odkaz nahrazen novým ověřeným → 2 vyřešené", () => expect(resolvedStaleCount(entries, B, true)).toBe(2));
  it("nový odkaz neověřený nebo poslední zůstal starý → nic se neodečte", () => {
    expect(resolvedStaleCount(entries, B, false)).toBe(0);
    expect(resolvedStaleCount(entries.slice(0, 2), A, true)).toBe(0);
  });
});

describe("P3 – popisek QR podle obsahu odkazu", () => {
  it("sdílený model / výkres / neznámý / soubor PDF", () => {
    expect(qrCaption({ kind: "doc", view: "model" }, false)).toBe("QR · sdílený model");
    expect(qrCaption({ kind: "doc", view: "drawing" }, false)).toBe("QR · sdílený výkres");
    expect(qrCaption({ kind: "doc" }, false)).toBe("QR · sdílený odkaz");
    expect(qrCaption({ kind: "file" }, false)).toBe("QR · výkres PDF");
    expect(qrCaption({ kind: "doc", view: "model" }, true)).toBe("QR · K POTVRZENÍ");
  });
  it("výkres qr převezme pohled posledního odkazu; ručně zadaná cizí adresa pohled nemá", () => {
    const last = { url: "http://127.0.0.1:3986/s/AAAAAAAAAA", kind: "doc" as const, view: "model" as const };
    const a = qrMetaCmd({}, {}, last);
    expect((a.meta.qr as { view?: string }).view).toBe("model");
    expect(a.line).toContain("sdílený model");
    const b = qrMetaCmd({ url: "http://127.0.0.1:3986/s/CCCCCCCCCC" }, {}, last);
    expect((b.meta.qr as { view?: string }).view).toBeUndefined();
    const c = qrMetaCmd({ url: last.url }, {}, last);
    expect((c.meta.qr as { view?: string }).view).toBe("model");
  });
});
