/** Zašifrovaná hlášení v projektu (HL28-02): CLI zašifruje, skutečné PHP rozbalí a předá místní náhradě databáze. */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { projectJson, stripModelRev } from "../engine/project-json";
import type { CadIssueRequest } from "../issue-report";
import { emptyDoc } from "../types";
import { carriedIn, carryFrom, flushCarried } from "./carried";
import { sealReport } from "./seal";
import type { SealKey } from "./seal-key";
import { deliverSealed, sealedIn, type SealedBox, type SealedReport } from "./sealed";
import { unsentFrom } from "./unsent-dir";

const PHP = spawnSync("php", ["-r", "echo extension_loaded('curl')&&extension_loaded('openssl')?1:0;"], { encoding: "utf8" }).stdout === "1";
const DIR = path.resolve(__dirname, "../../../public/cad/report");
const req = (n: number): CadIssueRequest => ({
  p_request_id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  p_report: { kind: "bug", source: "cli", version: "0.1.0", operation: `díra Ø8 ${n} „ěšč“`, expected: "těleso", actual: "✗ kernel.error", code: "kernel.error" },
});
const mem = () => {
  let v: { wait: SealedReport[]; done: string[] } | null = null;
  return { read: () => v, write: (x: { wait: SealedReport[]; done: string[] }) => void (v = JSON.parse(JSON.stringify(x))), get: () => v };
};
const fake = (n: number): SealedReport => ({ v: 1, id: req(n).p_request_id, k: "0123456789abcdef", e: "AAAA", i: "AAAA", d: "AAAA", m: "AAAA" });

describe("předání zašifrovaných hlášení z prohlížeče", () => {
  it("bez sítě čekají, potom odejdou jednou; přetížení počká, poškozené nezdržuje", async () => {
    const s = mem();
    expect(await deliverSealed([fake(1), fake(2)], s, async () => { throw new TypeError("Failed to fetch"); })).toEqual({ sent: 0, left: 2 });
    expect(await deliverSealed([], s, null)).toEqual({ sent: 0, left: 2 });
    expect(await deliverSealed([], s, async () => 429)).toEqual({ sent: 0, left: 2 });
    const seen: string[] = [];
    expect(await deliverSealed([fake(1)], s, async (r) => (seen.push(r.id), r.id.endsWith("1") ? 422 : 200))).toEqual({ sent: 1, left: 0 });
    expect(await deliverSealed([fake(1), fake(2)], s, async (r) => (seen.push(r.id), 200))).toEqual({ sent: 0, left: 0 });
    expect(seen).toHaveLength(2);
  });
  it("cizí a vadná data souboru se zahodí", () => {
    expect(sealedIn({ unsentReports: { reports: [fake(1), { ...fake(2), e: "<x>" }, null, { ...fake(3), k: 1 }] } })).toEqual([fake(1)]);
    expect(sealedIn({ unsentReports: [req(1)] })).toEqual([]);
    expect(sealedIn(null)).toEqual([]);
  });
});

describe.skipIf(!PHP)("zašifrované hlášení přes skutečný příjem", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mn-klic-"));
  const got: string[] = [];
  let kid: ChildProcess;
  let db: http.Server;
  let base = "";
  let key: SealKey;
  const post = (r: SealedReport) => fetch(base, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ p_sealed: r }) });
  beforeAll(async () => {
    db = http.createServer(async (q, s) => {
      const c: Buffer[] = [];
      for await (const x of q) c.push(x as Buffer);
      got.push(Buffer.concat(c).toString("utf8"));
      s.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ id: JSON.parse(got.at(-1)!).p_request_id }));
    });
    const port = (s: http.Server) => new Promise<number>((ok) => s.listen(0, "127.0.0.1", () => ok((s.address() as AddressInfo).port)));
    const up = await port(db);
    const free = http.createServer();
    const p = await port(free);
    await new Promise((r) => free.close(r));
    kid = spawn("php", ["-S", `127.0.0.1:${p}`, path.join(DIR, "index.php")], { env: { ...process.env, PHP_CLI_SERVER_WORKERS: "4", MN_REPORT_TARGET: `http://127.0.0.1:${up}/`, MN_REPORT_KEYDIR: tmp, TMPDIR: tmp }, stdio: "ignore" });
    base = `http://127.0.0.1:${p}/cad/report/`;
    for (let i = 0; i < 100 && !(await fetch(base, { method: "OPTIONS" }).then((r) => r.status === 204, () => false)); i++) await new Promise((r) => setTimeout(r, 50));
  });
  afterAll(() => {
    kid?.kill();
    db?.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it("server vyrobí jeden klíč i při souběhu a soukromý nevydá", async () => {
    const all = await Promise.all(Array.from({ length: 6 }, async () => (await fetch(`${base}?klic`)).json() as Promise<SealKey & { v: number }>));
    key = all[0];
    expect(new Set(all.map((x) => x.k)).size).toBe(1);
    expect(Object.keys(key).sort()).toEqual(["k", "spki", "v"]);
    const f = path.join(tmp, "klic.php");
    expect(fs.statSync(f).mode & 0o777).toBe(0o600);
    expect(spawnSync("php", [f], { encoding: "utf8" }).stdout).toBe(""); // kdyby ležel na webu, neodpoví nic
  });
  it("projekt nese jen zašifrovaný text; server ho přečte beze změny", async () => {
    const dir = fs.mkdtempSync(path.join(tmp, "out-"));
    fs.writeFileSync(path.join(dir, "mncad-reports.json"), JSON.stringify({ v: 1, seen: {}, failures: [], bypassed: [], runs: 1, queue: [1, 2].map((n) => ({ fp: `f${n}`, request: req(n), tries: 1 })) }));
    const box = unsentFrom(dir, key)() as SealedBox;
    const d = emptyDoc();
    const p = projectJson(d, 1, box);
    expect(p.modelRev).toBe(projectJson(d).modelRev);
    expect(p.json).not.toContain("kernel.error");
    expect(p.json).toContain("encrypted for Mnastrojarna");
    expect("unsentReports" in stripModelRev(JSON.parse(p.json))).toBe(false);
    const back = sealedIn(JSON.parse(p.json));
    expect(await deliverSealed(back, mem(), async (r) => (await post(r)).status)).toEqual({ sent: 2, left: 0 });
    expect(got.map((x) => JSON.parse(x))).toEqual([req(1), req(2)]);
  });
  it("projekt otevřený v CLI hlášení neztratí: nese je dál, dokud neodejdou", async () => {
    const dir = fs.mkdtempSync(path.join(tmp, "carry-"));
    carryFrom(dir, { unsentReports: { reports: [sealReport(req(7), key)] } }, key);
    carryFrom(dir, { unsentReports: [req(8)] }, key);
    expect((unsentFrom(dir, key)() as SealedBox).reports.map((r) => r.id)).toEqual([req(7).p_request_id, req(8).p_request_id]);
    await flushCarried(dir, "http://127.0.0.1:9/");
    expect(carriedIn(dir)).toHaveLength(2);
    const n = got.length;
    await flushCarried(dir, base);
    expect(got.slice(n).map((x) => JSON.parse(x))).toEqual([req(7), req(8)]);
    expect(unsentFrom(dir, key)()).toEqual([]);
    carryFrom(dir, { unsentReports: [req(8)] }, key);
    expect(carriedIn(dir)).toEqual([]);
  });
  it("změněné, cizí a podvržené hlášení neprojde a databáze ho neuvidí", async () => {
    const n = got.length;
    const ok = sealReport(req(3), key);
    const why = async (r: SealedReport) => {
      const a = await post(r);
      return [a.status, ((await a.json()) as { why: string }).why];
    };
    const d = Buffer.from(ok.d, "base64");
    d[0] ^= 1;
    expect(await why({ ...ok, d: d.toString("base64") })).toEqual([422, "damaged"]);
    expect(await why({ ...ok, e: Buffer.alloc(384, 7).toString("base64") })).toEqual([422, "damaged"]);
    expect(await why({ ...ok, id: req(4).p_request_id })).toEqual([422, "damaged"]);
    expect(await why({ ...ok, k: "0000000000000000" })).toEqual([422, "other-key"]);
    expect(await why({ v: 1 } as SealedReport)).toEqual([422, "shape"]);
    // databáze dostane jen zprávu, že nějaké hlášení nešlo přečíst
    for (let i = 0; i < 40 && got.length < n + 2; i++) await new Promise((r) => setTimeout(r, 50));
    expect(new Set(got.slice(n).map((x) => JSON.parse(x).p_report.code))).toEqual(new Set(["server.report.sealed-damaged", "server.report.sealed-other-key"]));
  });
});
