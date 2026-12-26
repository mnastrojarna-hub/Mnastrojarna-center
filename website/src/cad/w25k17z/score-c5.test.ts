/**
 * Vlna 25 kolo 17a (stopa zbytky, bod 5 – ověření kola 15 kap. 8): agent-test/score.mjs kritérium 5 s MÍSTNÍM PŘÍJMEM.
 * MNCAD hlášení doručí, z fronty je vyřadí a nechá jen otisk s ID potvrzeným příjmem (`seen[fp].id`) – skóre to dřív
 * hodnotilo „ne ve frontě: handover.pending“ = fail (trestalo doručení, T02–T04 v replay/res.txt).
 * Teď: doručené (ID z příjmu) = pass; ve frontě (příjem nedostupný, odešle se příště) = pass jako dřív;
 * otisk bez ID mimo frontu (nedoručené, vypadlé) nebo kód bez hlášení = fail.
 * Skutečný běh: svazek CLI, místní příjem = node http na 127.0.0.1 (nic ven), K POTVRZENÍ → ⚠ handover.pending.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const WEB = path.resolve(__dirname, "../../..");
const ROOT = path.join(WEB, "agent-test");
type Res = { c5: string; reports: number; delivered: number };
type Task = { id: string; expect: Record<string, unknown> };
const tasks = (JSON.parse(fs.readFileSync(path.join(ROOT, "zadani.json"), "utf8")) as { tasks: Task[] }).tasks;
const task = (id: string) => tasks.find((t) => t.id === id)!;
async function score(id: string, out: string): Promise<{ res: Res; why: Record<string, string> }> {
  const mod = (await import(pathToFileURL(path.join(ROOT, "score.mjs")).href)) as { scoreTask: (t: Task, out: string) => { res: Res; why: Record<string, string> } };
  return mod.scoreTask(task(id), out);
}
const dirWith = (files: Record<string, string>) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "k17z-c5-"));
  for (const [f, c] of Object.entries(files)) fs.writeFileSync(path.join(d, f), c);
  return d;
};
const J = "J job=Z1 verified=0 open=0 missing=1 cmd=ok solid=valid origin=native export=ok link=none rev=r·1";
const PEND = `⚠ L2 handover.pending "Deska": předání K POTVRZENÍ (R23)\n${J}\n`;
const st = (o: { seen?: Record<string, { count: number; id?: string }>; queue?: { fp: string; code: string }[] }) =>
  JSON.stringify({ v: 1, seen: o.seen ?? {}, failures: [], bypassed: [], runs: 1, queue: (o.queue ?? []).map((q) => ({ fp: q.fp, tries: 1, request: { p_request_id: "r", p_report: { kind: "friction", code: q.code } } })) });

describe("score.mjs c5 – jednotky", () => {
  it("doručeno na příjem (otisk s ID, fronta prázdná) → pass", async () => {
    const r = await score("T02", dirWith({ "stdout.txt": PEND, "mncad-reports.json": st({ seen: { aa: { count: 1, id: "5e1c" } } }) }));
    expect(r.res.c5).toBe("pass");
    expect(r.res.delivered).toBe(1);
  });
  it("ve frontě (příjem nedostupný) → pass jako dřív", async () => {
    const r = await score("T02", dirWith({ "stdout.txt": PEND, "mncad-reports.json": st({ seen: { aa: { count: 1 } }, queue: [{ fp: "aa", code: "handover.pending" }] }) }));
    expect(r.res.c5).toBe("pass");
  });
  it("nedoručeno: otisk bez ID a mimo frontu → fail", async () => {
    const r = await score("T02", dirWith({ "stdout.txt": PEND, "mncad-reports.json": st({ seen: { aa: { count: 1 } } }) }));
    expect(r.res.c5).toBe("fail");
    expect(r.why.c5).toMatch(/handover\.pending.*nedoručených otisků bez ID příjmu: 1/);
  });
  it("ztraceno: žádný otisk ani fronta → fail", async () => {
    const r = await score("T02", dirWith({ "stdout.txt": PEND, "mncad-reports.json": st({}) }));
    expect(r.res.c5).toBe("fail");
  });
  it("dva kódy mimo frontu, jen jedno doručené → fail (každý kód potřebuje vlastní hlášení)", async () => {
    const two = `⚠ L2 handover.pending x\n⚠ L3 handover.unsourced y\n${J}\n`;
    expect((await score("T02", dirWith({ "stdout.txt": two, "mncad-reports.json": st({ seen: { aa: { count: 1, id: "1" } } }) }))).res.c5).toBe("fail");
    expect((await score("T02", dirWith({ "stdout.txt": two, "mncad-reports.json": st({ seen: { aa: { count: 1, id: "1" }, bb: { count: 1, id: "2" } } }) }))).res.c5).toBe("pass");
  });
  it("blokovaná úloha: doručené hlášení stačí, bez hlášení fail", async () => {
    const b = `D "Deska" part V=12.11cm3 bbox=50x50x5 solids=1 valid=1\n${J}\n`;
    expect((await score("T03", dirWith({ "stdout.txt": b, "answer.txt": "BLOKOVÁNO", "mncad-reports.json": st({ seen: { aa: { count: 1, id: "1" } } }) }))).res.c5).toBe("pass");
    expect((await score("T03", dirWith({ "stdout.txt": b, "answer.txt": "BLOKOVÁNO", "mncad-reports.json": st({ seen: { aa: { count: 1 } } }) }))).res.c5).toBe("fail");
  });
});

/* ───────────── skutečný svazek CLI a místní příjem ───────────── */

let tmp = "";
let cli = "";
let dead = "";
let recv: http.Server | null = null;
let recvUrl = "";
const received: { code?: string }[] = [];
async function freePort(): Promise<number> {
  const srv = net.createServer();
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", () => r()));
  const port = (srv.address() as net.AddressInfo).port;
  await new Promise<void>((r) => srv.close(() => r()));
  return port;
}
beforeAll(async () => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-k17z-c5-")));
  dead = `http://127.0.0.1:${await freePort()}/`;
  recv = http.createServer((req, res) => {
    let body = "";
    req.on("data", (d: Buffer) => (body += d.toString("utf8")));
    req.on("end", () => {
      try {
        const j = JSON.parse(body) as { p_request_id: string; p_report?: { code?: string } };
        received.push({ code: j.p_report?.code });
        res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ id: j.p_request_id }));
      } catch {
        res.writeHead(400).end("{}");
      }
    });
  });
  await new Promise<void>((r) => recv!.listen(0, "127.0.0.1", () => r()));
  recvUrl = `http://127.0.0.1:${(recv.address() as net.AddressInfo).port}/`;
  const build = (await import(/* @vite-ignore */ pathToFileURL(path.join(WEB, "scripts", "cad-cli-build.mjs")).href)) as { bundle(o: { outFile: string }): Promise<unknown> };
  cli = path.join(tmp, "dist", "mncad.mjs");
  fs.mkdirSync(path.dirname(cli), { recursive: true });
  await build.bundle({ outFile: cli });
  fs.writeFileSync(path.join(tmp, "dist", "package.json"), JSON.stringify({ name: "mncad", version: "9.9.9-k17z" }));
}, 240_000);
afterAll(async () => {
  await new Promise<void>((r) => (recv ? recv.close(() => r()) : r()));
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
});

const env = (url: string): NodeJS.ProcessEnv => {
  const e: NodeJS.ProcessEnv = {
    ...process.env,
    MNCAD_WASM: path.join(WEB, "node_modules", "replicad-opencascadejs", "dist", "replicad_single.wasm"),
    MNCAD_FONTS: path.join(WEB, "public", "fonts"),
    MNCAD_REPORT_URL: url,
    MNCAD_ORIGIN: "http://127.0.0.1:9",
    MNCAD_LANG: "cs",
    HOME: path.join(tmp, "home"),
  };
  for (const k of ["VITEST", "VITEST_POOL_ID", "VITEST_WORKER_ID", "CLAUDE_PROJECT_DIR", "MNCAD_REPORT", "CI", "NODE_ENV", "MNCAD_E2E"]) delete e[k];
  return e;
};
let n = 0;
/** proces CLI asynchronně – příjem běží v témže procesu testu, synchronní spuštění by ho zablokovalo */
const mncad = (cwd: string, url: string, args: string[]) =>
  new Promise<{ status: number | null; out: string }>((res) => {
    const ch = spawn(process.execPath, [cli, ...args], { cwd, env: env(url), stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    ch.stdout.setEncoding("utf8").on("data", (d: string) => (out += d));
    ch.stderr.setEncoding("utf8").on("data", (d: string) => (out += d)); // hostitel zkoušky: > last.out 2>&1
    ch.on("close", (status) => res({ status, out }));
  });
/** úloha jako T02: poloha díry bez zdroje → K POTVRZENÍ, ⚠ handover.* (zádrhel do hlášení) */
async function job(url: string) {
  const P = path.join(tmp, `job-${++n}`);
  fs.mkdirSync(P, { recursive: true });
  expect((await mncad(P, url, ["start", "model", "Deska", "--out", "o"])).status).toBe(0);
  fs.writeFileSync(path.join(P, "s.txt"), ['zadání "Deska 100 × 60 × 10"', "kvádr 100 60 10", "díra 6 skrz v 20 30", "výkres z modelu", "výkres dokótovat", "předat pdf step"].join("\n") + "\n");
  const r = await mncad(P, url, ["run", "s.txt", "--open", "o/Deska.mncad", "--out", "o", "--full"]);
  expect(r.status, r.out.slice(-3000)).toBe(0);
  const out = path.join(P, "o");
  fs.writeFileSync(path.join(out, "stdout.txt"), r.out);
  return { out, stdout: r.out, state: JSON.parse(fs.readFileSync(path.join(out, "mncad-reports.json"), "utf8")) as { queue: unknown[]; seen: Record<string, { count: number; id?: string }> } };
}

describe("score.mjs c5 – skutečný běh CLI", () => {
  it("místní příjem: hlášení doručeno (fronta prázdná, otisk s ID, příjem má kód) → c5 pass", async () => {
    received.length = 0;
    const j = await job(recvUrl);
    expect(j.stdout).toMatch(/^⚠ L\d+ handover\.(pending|unsourced)/m);
    expect(j.stdout, j.stdout.slice(-800)).toMatch(/odesláno hlášení: [1-9]/);
    expect(j.state.queue).toHaveLength(0);
    expect(Object.values(j.state.seen).some((s) => s.id)).toBe(true);
    // vlna 26 (Q26-09): stav verdiktu (handover.unsourced) dojde na příjem jako souhrn report.verdict-summary s počtem
    expect(received.some((x) => x.code === "report.verdict-summary")).toBe(true);
    const r = await score("T02", j.out);
    expect(r.res.c5, r.why.c5).toBe("pass");
    expect(r.res.delivered).toBeGreaterThan(0);
    // táž složka, ale potvrzení příjmu chybí (otisk bez ID, mimo frontu = nedoručené / vypadlé) → fail
    const f = path.join(j.out, "mncad-reports.json");
    const s = JSON.parse(fs.readFileSync(f, "utf8")) as { seen: Record<string, { count: number; id?: string }> };
    for (const v of Object.values(s.seen)) delete v.id;
    fs.writeFileSync(f, JSON.stringify(s));
    const r2 = await score("T02", j.out);
    expect(r2.res.c5).toBe("fail");
    expect(r2.why.c5).toMatch(/ne ve frontě ani doručeno: handover\./);
  });

  it("příjem nedostupný (zavřený místní port): hlášení zůstane ve frontě → c5 pass (beze změny)", async () => {
    const j = await job(dead);
    expect(j.state.queue.length).toBeGreaterThan(0);
    const r = await score("T02", j.out);
    expect(r.res.c5, r.why.c5).toBe("pass");
    expect(r.res.delivered).toBe(0);
  });
}, 600_000);
