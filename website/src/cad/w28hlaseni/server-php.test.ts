/** Vlastní chyby serverových skriptů webu (HL28-03) dojdou do příjmu hlášení. Skutečné PHP, jen místní porty. */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseCadIssue } from "../issue-report";

const PHP = spawnSync("php", ["-r", "echo extension_loaded('curl')?1:0;"], { encoding: "utf8" }).stdout === "1";
const PUBLIC = path.resolve(__dirname, "../../../public");
const freePort = async () => {
  const s = http.createServer();
  const p = await new Promise<number>((ok) => s.listen(0, "127.0.0.1", () => ok((s.address() as AddressInfo).port)));
  await new Promise((r) => s.close(r));
  return p;
};

describe.skipIf(!PHP)("chyby serveru webu se hlásí samy", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mn-hlas-"));
  const www = path.join(dir, "www");
  const kids: ChildProcess[] = [];
  const got: string[] = [];
  let status = 200;
  let target = "";
  let db: http.Server;
  const start = async (env: Record<string, string>) => {
    const p = await freePort();
    const tmp = fs.mkdtempSync(path.join(dir, "t"));
    kids.push(spawn("php", ["-S", `127.0.0.1:${p}`, "-t", www], { env: { ...process.env, TMPDIR: tmp, ...env }, stdio: "ignore" }));
    for (let i = 0; i < 100 && !(await fetch(`http://127.0.0.1:${p}/`).then(() => true, () => false)); i++) await new Promise((r) => setTimeout(r, 50));
    return `http://127.0.0.1:${p}`;
  };
  const wait = async (n: number) => {
    for (let i = 0; i < 60 && got.length < n; i++) await new Promise((r) => setTimeout(r, 50));
    return got.map((x) => parseCadIssue(JSON.parse(x)).p_report);
  };
  beforeAll(async () => {
    for (const f of ["cad/share/index.php", "cad/share/store.php", "cad/report/hlas.php", "nasazeni/index.php"]) {
      fs.mkdirSync(path.dirname(path.join(www, f)), { recursive: true });
      fs.copyFileSync(path.join(PUBLIC, f), path.join(www, f));
    }
    db = http.createServer(async (q, s) => {
      const c: Buffer[] = [];
      for await (const x of q) c.push(x as Buffer);
      if (status === 200) got.push(Buffer.concat(c).toString("utf8"));
      s.writeHead(status, { "content-type": "application/json" }).end('{"id":"x"}');
    });
    target = `http://127.0.0.1:${await new Promise<number>((ok) => db.listen(0, "127.0.0.1", () => ok((db.address() as AddressInfo).port)))}/`;
  });
  afterAll(() => {
    for (const k of kids) k.kill();
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("aktualizace webu, která nemůže stáhnout vydání: jedno hlášení, i když se zkusí znovu", async () => {
    got.length = 0;
    const dead = `http://127.0.0.1:${await freePort()}`;
    const base = await start({ MN_REPORT_TARGET: target, MN_DEPLOY_SOURCE: dead });
    for (let i = 0; i < 2; i++) expect((await fetch(`${base}/nasazeni/index.php?krok`)).status).toBe(500);
    await new Promise((r) => setTimeout(r, 300));
    expect((await wait(1)).map((r) => r.code)).toEqual(["server.nasazeni.manifest_download"]);
  });

  it("spadlé sdílení se nahlásí místem chyby bez cest a bez obsahu požadavku; nedoručené počká a dojde", async () => {
    got.length = 0;
    const store = path.join(www, "cad/share/store.php");
    const ok = fs.readFileSync(store);
    fs.writeFileSync(store, "<?php throw new Exception('/tajna/cesta/data');");
    const base = await start({ MN_REPORT_TARGET: target });
    status = 503;
    const r = await fetch(`${base}/cad/share/index.php?get=TajnyOdkaz123`);
    expect([r.status, ((await r.json()) as { error: string }).error]).toEqual([500, "php_fatal"]);
    expect(await wait(1)).toEqual([]);
    status = 200;
    // čekající hlášení drží odklad 5 minut – zkouška ho zkrátí
    const t = fs.readdirSync(dir).filter((d) => d.startsWith("t")).map((d) => path.join(dir, d)).flatMap((d) => fs.readdirSync(d).filter((f) => f.startsWith("mncad-hlas-")).map((f) => path.join(d, f)));
    for (const f of t) fs.writeFileSync(f, JSON.stringify({ ...JSON.parse(fs.readFileSync(f, "utf8")), next: 0 }));
    await fetch(`${base}/cad/share/index.php?get=TajnyOdkaz123`);
    fs.writeFileSync(store, ok);
    const [rep] = await wait(1);
    expect(rep.code).toBe("server.share.php_fatal");
    expect(rep.actual).toContain("store.php:1");
    expect(JSON.stringify(got)).not.toMatch(/tajna|TajnyOdkaz|127\.0\.0\.1/);
  });

  it("mimo ostrý web a bez zkušební adresy se neposílá nic", async () => {
    got.length = 0;
    const env = { ...process.env, MN_DEPLOY_SOURCE: `http://127.0.0.1:${await freePort()}`, MN_REPORT_TARGET: "" };
    const base = await start(env as Record<string, string>);
    expect((await fetch(`${base}/nasazeni/index.php?krok`)).status).toBe(500);
    await new Promise((r) => setTimeout(r, 300));
    expect(got).toEqual([]);
  });
});
