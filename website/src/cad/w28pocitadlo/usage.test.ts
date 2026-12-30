/** Počítadlo skutečného používání (PO28): opravdové PHP na místním portu. */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pocitatNavstevu } from "@/components/visit-count";
import { drewSomething, sendUsage } from "./usage";
import { countAgentRun } from "./usage-node";

const PHP = spawnSync("php", ["-v"]).status === 0;
const SRC = path.resolve(__dirname, "../../../public/cad/pocitadlo");
const ran = { counts: { lines: 1, ops: 1, ok: 1, notes: 0, warnings: 0, errors: 0 }, docs: [{}], files: [] } as unknown as Parameters<typeof countAgentRun>[0];

describe("co se počítá", () => {
  it("prázdný nebo celý chybný běh se nepočítá", () => {
    expect(drewSomething(ran)).toBe(true);
    expect(drewSomething({ ...ran, counts: { ...ran.counts, ok: 0 } })).toBe(false);
    expect(drewSomething({ ...ran, docs: [] })).toBe(false);
  });
});

describe.skipIf(!PHP)("příjem na webu", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mn-poc-"));
  const data = path.join(dir, "data");
  const file = path.join(data, "pocty.json");
  let kid: ChildProcess, url = "";
  const post = (body: unknown, ua: string, headers: Record<string, string> = {}) => fetch(url, { method: "POST", headers: { "User-Agent": ua, ...headers }, body: JSON.stringify(body) }).then((r) => r.status);
  const stats = async () => (await fetch(`${url}?stav`, { headers: { "X-Klic": "zkouska" } })).json();
  beforeAll(async () => {
    const www = path.join(dir, "www/cad/pocitadlo");
    fs.mkdirSync(www, { recursive: true });
    const php = fs.readFileSync(path.join(SRC, "index.php"), "utf8");
    expect(php).toMatch(/define\('PC_KEY', '[0-9a-f]{64}'\)/); // v repozitáři je jen otisk klíče
    fs.writeFileSync(path.join(www, "index.php"), php.replace(/(define\('PC_KEY', ')[0-9a-f]{64}/, `$1${crypto.createHash("sha256").update("zkouska").digest("hex")}`));
    const s = http.createServer();
    const port = await new Promise<number>((ok) => s.listen(0, "127.0.0.1", () => ok((s.address() as AddressInfo).port)));
    await new Promise((r) => s.close(r));
    kid = spawn("php", ["-S", `127.0.0.1:${port}`, "-t", path.join(dir, "www")], { env: { ...process.env, MN_POCITADLO_DATA: data, PHP_CLI_SERVER_WORKERS: "4" }, stdio: "ignore" });
    url = `http://127.0.0.1:${port}/cad/pocitadlo/`;
    for (let i = 0; i < 100 && !(await fetch(url).then(() => true, () => false)); i++) await new Promise((r) => setTimeout(r, 50));
  });
  afterAll(() => {
    kid?.kill();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("různí lidé a agenti zvlášť, týž člověk jen jednou, ani při souběhu se nic neztratí", async () => {
    const c = { kdo: "clovek", cim: "prohlizec" };
    expect(await Promise.all([...Array(12)].map((_, i) => post(c, `prohlizec-${i % 6}`)))).toEqual(Array(12).fill(204));
    expect(await post({ kdo: "agent", cim: "cli" }, "node")).toBe(204);
    const s = await stats();
    for (const [k, id] of Object.entries(s.dnes as Record<string, string>)) expect(s[k][id]).toMatchObject({ lide: 6, agenti: 1, spusteni: 13 });
    const raw = fs.readFileSync(file, "utf8");
    expect(raw).not.toContain("127.0.0.1");
    expect(raw).not.toContain("prohlizec-1");
  });
  it("návštěva webu se počítá zvlášť a nikoho z kreslících nepřidá", async () => {
    const n = { kdo: "navsteva", cim: "prohlizec" };
    for (const ua of ["prohlizec-1", "prohlizec-1", "novy"]) expect(await post(n, ua)).toBe(204);
    expect(await post({ kdo: "navsteva", cim: "cli" }, "a")).toBe(400);
    const s = await stats();
    for (const [k, id] of Object.entries(s.dnes as Record<string, string>)) expect(s[k][id]).toMatchObject({ navstevy: 2, stranky: 3, lide: 6, agenti: 1, spusteni: 13 });
    expect(pocitatNavstevu("www.mnastrojarna.cz", "Mozilla/5.0 Chrome/150", false, false)).toBe(true);
    for (const [h, ua, stroj, ne] of [["localhost", "Mozilla", false, false], ["www.mnastrojarna.cz", "Googlebot/2.1", false, false], ["www.mnastrojarna.cz", "Mozilla", true, false], ["www.mnastrojarna.cz", "Mozilla", false, true]] as const) expect(pocitatNavstevu(h, ua, stroj, ne)).toBe(false);
  });
  it("cizí tvar, cizí stránka a špatný klíč neprojdou", async () => {
    expect(await post({ kdo: "clovek", cim: "prohlizec", jmeno: "x" }, "a")).toBe(400);
    expect(await post({ kdo: "robot", cim: "cli" }, "a")).toBe(400);
    expect(await post({ kdo: "clovek", cim: "prohlizec" }, "a", { Origin: "https://example.com" })).toBe(403);
    expect((await fetch(`${url}?stav`, { headers: { "X-Klic": "jiny" } })).status).toBe(403);
    expect((await fetch(`${url}?stav`)).status).toBe(403);
  });
  it("po skončení dne zůstane počet, otisky a sůl zmizí", async () => {
    const s = JSON.parse(fs.readFileSync(file, "utf8"));
    const salt = s.ted.d.sul as string;
    s.ted.d.id = "2020-01-01";
    fs.writeFileSync(file, JSON.stringify(s));
    expect((await stats()).d["2020-01-01"]).toMatchObject({ lide: 6, agenti: 1 });
    expect(fs.readFileSync(file, "utf8")).not.toContain(salt);
  });
  it("agent se ohlásí jednou za den a bez sítě to po třech pokusech vzdá", async () => {
    const o = { env: {}, version: "1", url, file: path.join(dir, "znacka.json") };
    const before = (await stats()).d;
    await countAgentRun(ran, "cli", o);
    await countAgentRun(ran, "cli", o);
    const after = await stats();
    expect(after.d[after.dnes.d].spusteni - (before[after.dnes.d]?.spusteni ?? 0)).toBe(1);
    const off = { ...o, url: "http://127.0.0.1:9/", file: path.join(dir, "bez.json") };
    for (let i = 0; i < 5; i++) await countAgentRun(ran, "mcp", off);
    expect(JSON.parse(fs.readFileSync(off.file, "utf8"))).toMatchObject({ ok: [], marne: 3 });
    expect(await sendUsage("agent", "cli", url)).toBe(true);
  });
});
