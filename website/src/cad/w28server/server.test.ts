// Výpočetní server (vlna 28, SV28-01/02): části, které jdou zkoušet bez výpočtu. Celý server s úlohami: scripts/cad-server-zkouska.mjs.
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addLocalUser, AuthDown, LocalAuth, SupabaseAuth, type Who } from "../../../server/auth";
import { ConfigError, readConfig } from "../../../server/config";
import { firmTag, newJobKey, openBytes, openJobKey, openParts, sealBytes, SealWriter } from "../../../server/crypt";
import { listFiles, openInside, pack, unpack } from "../../../server/files";
import { launch, probe } from "../../../server/jail";
import { next, type Rules, type Running, type Turns, type Waiting } from "../../../server/queue";
import { Reports, unquoted } from "../../../server/reports";
import { CONTINUE_FILE, PACKAGE_FILE, TASKS_DIR } from "../../../server/runner";
import { safeName, specOf } from "../../../server/service";
import { Store, type Job } from "../../../server/store";
import { linkPath, readLink } from "../../../server/view";
import { CONTINUE_FILE as C2 } from "../w26pohyb/continue-store";
import { PACKAGE_FILE as P2 } from "../w28agenti/task-run";
import { TASKS_DIR as T2 } from "../w28uloha/store";

let dir = "";
const sub = (n: string) => {
  const d = path.join(dir, n);
  fs.mkdirSync(d, { recursive: true });
  return d;
};
beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "mcad-srv-"));
});
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));
const MASTER = Buffer.alloc(32, 7);

describe("fronta", () => {
  const R: Rules = { slots: 4, perFirm: 2, memoryMB: 4000 };
  const w = (id: string, firm: string, o: Partial<Waiting> = {}): Waiting => ({ id, firm, user: "u", created: Number(id.replace(/\D/g, "")), priority: 0, needMB: 700, ...o });
  const play = (list: Waiting[], r = R) => {
    const turns: Turns = new Map();
    const run: Running[] = [];
    const order: string[] = [];
    let left = [...list];
    for (let t = 1; left.length; t++) {
      for (let n = next(left, run, r, turns); n; n = next(left, run, r, turns)) {
        const id = n.id;
        turns.set(n.firm, t++);
        order.push(id);
        run.push({ id, firm: n.firm, user: n.user, usedMB: n.needMB });
        left = left.filter((x) => x.id !== id);
      }
      run.shift();
    }
    return order;
  };
  it("firma s padesáti úlohami nezdrží druhou", () => {
    const order = play([...Array.from({ length: 50 }, (_, i) => w(`a${i}`, "a")), w("b60", "b"), w("b61", "b")]);
    expect(order.indexOf("b60")).toBeLessThan(2);
    expect(order.indexOf("b61")).toBeLessThan(5);
    expect(order).toHaveLength(52);
  });
  it("kolega z téže firmy nečeká za celou dávkou", () => {
    expect(play([...Array.from({ length: 10 }, (_, i) => w(`a${i}`, "a")), w("a50", "a", { user: "v" })]).indexOf("a50")).toBe(1);
  });
  it("strop firmy, místa i paměti platí", () => {
    const run = (n: number, firm: string, usedMB = 700): Running[] => Array.from({ length: n }, (_, i) => ({ id: `r${i}`, firm, user: "u", usedMB }));
    expect(next([w("1", "a")], run(2, "a"), R, new Map())).toBeNull();
    expect(next([w("1", "a")], run(4, "b"), { ...R, perFirm: 9 }, new Map())).toBeNull();
    expect(next([w("1", "a")], run(2, "b", 1800), R, new Map())).toBeNull();
    expect(next([w("1", "a", { needMB: 9000 })], [], R, new Map())?.id).toBe("1"); // sama se spustí vždy, strop hlídá prostředí
  });
  it("úloha po pádu na paměť běží sama", () => {
    const r: Running = { id: "r", firm: "b", user: "u", usedMB: 100 };
    expect(next([w("1", "a", { alone: true })], [r], R, new Map())).toBeNull();
    expect(next([w("1", "a")], [{ ...r, alone: true }], R, new Map())).toBeNull();
    expect(next([w("1", "a", { alone: true })], [], R, new Map())?.id).toBe("1");
  });
});

describe("šifrování", () => {
  const { jk, wrapped } = newJobKey(MASTER, "a", "S-1");
  it("velký soubor projde tam a zpět, poškozený, zkrácený ani přejmenovaný ne", () => {
    const f = path.join(sub("crypt"), "x");
    const data = Buffer.from(Array.from({ length: 300_000 }, (_, i) => i % 251));
    const big = Buffer.concat(Array.from({ length: 9 }, () => data));
    const wr = new SealWriter(f, jk, "x");
    for (let o = 0; o < big.length; o += 77_777) wr.write(big.subarray(o, o + 77_777));
    wr.end();
    expect(Buffer.concat([...openParts(f, jk, "x")]).equals(big)).toBe(true);
    const box = fs.readFileSync(f);
    expect(box.includes(big.subarray(0, 64))).toBe(false);
    expect(() => [...openParts(f, jk, "y")]).toThrow();
    fs.writeFileSync(f, box.subarray(0, 1048576 + 28)); // jen první část: konec chybí
    expect(() => [...openParts(f, jk, "x")]).toThrow();
    box[500] ^= 1;
    fs.writeFileSync(f, box);
    expect(() => [...openParts(f, jk, "x")]).toThrow();
  });
  it("klíč úlohy neotevře jiná firma, jiná úloha ani jiný server", () => {
    expect(openJobKey(MASTER, "a", "S-1", wrapped).key.equals(jk.key)).toBe(true);
    expect(() => openJobKey(MASTER, "b", "S-1", wrapped)).toThrow();
    expect(() => openJobKey(MASTER, "a", "S-2", wrapped)).toThrow();
    expect(() => openJobKey(Buffer.alloc(32, 8), "a", "S-1", wrapped)).toThrow();
    expect(() => openBytes(jk, "jiny", sealBytes(jk, "zaznam", Buffer.from("x")))).toThrow();
    expect(firmTag(MASTER, "a")).not.toContain("a|");
  });
});

describe("úložiště", () => {
  const who = (firm: string): Who => ({ user: "u", firm, priority: 0, fileMB: null, minutes: null });
  const spec = { kind: "script", script: 'nový díl "Tajný"', formats: "step", strict: false, lang: "cs" } as const;
  it("přečte po restartu, smazané nenechá nic a úloha přenesená do cizí firmy je nečitelná", () => {
    const d = sub("store");
    const s = new Store(MASTER, d);
    const a = s.create(who("a"), spec, []);
    const b = s.create(who("b"), spec, []);
    for (const j of [a, b]) s.save(j);
    expect(new Store(MASTER, d).load().jobs.map((j) => j.id).sort()).toEqual([a.id, b.id].sort());
    fs.renameSync(path.join(d, "firmy", b.tag, b.id), path.join(d, "firmy", a.tag, b.id));
    expect(new Store(MASTER, d).load()).toMatchObject({ broken: 1, jobs: [{ id: a.id }] });
    expect(new Store(Buffer.alloc(32, 9), d).load()).toMatchObject({ broken: 2, jobs: [] });
    expect(fs.existsSync(path.join(d, "firmy", a.tag, a.id, "klic"))).toBe(true); // špatný klíč v nastavení data nesmaže
    s.remove(a);
    expect(fs.existsSync(path.join(d, "firmy", a.tag, a.id))).toBe(false);
  });
});

describe("soubory úlohy", () => {
  it("odkaz ven se nečte ani nebalí, cesta ven se nerozbalí", async () => {
    const d = sub("soubory");
    fs.writeFileSync(path.join(d, "ok.step"), "obsah");
    fs.symlinkSync("/etc/passwd", path.join(d, "zly.step"));
    fs.symlinkSync("/etc", path.join(d, "slozka"));
    expect(listFiles(d).map((f) => f.rel)).toEqual(["ok.step"]);
    for (const f of ["zly.step", "slozka/passwd", "../../etc/passwd"]) expect(() => openInside(d, f), f).toThrow();
    const { jk } = newJobKey(MASTER, "a", "S-1");
    const box = path.join(sub("bal"), "bod");
    const w = new SealWriter(box, jk, "bod");
    await pack(d, listFiles(d), w);
    w.end();
    const to = sub("zpet");
    await unpack(openParts(box, jk, "bod"), to);
    expect(fs.readFileSync(path.join(to, "ok.step"), "utf8")).toBe("obsah");
    const head = Buffer.from(JSON.stringify({ rel: "../ven.txt", bytes: 1 }));
    const len = Buffer.alloc(8);
    len.writeBigUInt64LE(BigInt(head.length));
    await expect(unpack([Buffer.concat([len, head, Buffer.from("x")])], to)).rejects.toThrow("mimo složku");
  });
  it("názvy vstupů a výběr nástrojů", () => {
    expect(safeName("dodaný díl.step")).toBe("dodaný díl.step");
    for (const n of ["", "..", "../a", "/a", "a/b", "a\\b", ".skryty", "-o", "a\0b", 5]) expect(() => safeName(n), String(n)).toThrow();
    expect(() => specOf({ tool: "rm", input: {} })).toThrow();
    expect(() => specOf({})).toThrow();
    expect(specOf({ script: "stav" })).toMatchObject({ kind: "script" });
  });
  it("jména souborů serveru jsou táž jako ve výpočetním programu", () => expect([CONTINUE_FILE, PACKAGE_FILE, TASKS_DIR]).toEqual([C2, P2, T2]));
});

describe("prostředí úlohy", () => {
  const jail = () => ({ node: fs.realpathSync(process.execPath), cli: path.join(sub("cli"), "mcad.mjs"), workDir: sub("prace") });
  const kernel = process.platform === "linux" && spawnSync("unshare", ["--user", "--map-root-user", "--mount", "--net", "--pid", "--fork", "true"]).status === 0;
  it.skipIf(!kernel)("úloha nevidí disk, síť, procesy ani proměnné serveru a program nepřepíše", async () => {
    const c = jail();
    fs.writeFileSync(path.join(sub("prace"), "cizi.txt"), "tajne");
    fs.writeFileSync(
      c.cli,
      `import fs from "node:fs";import net from "node:net";
const t=(f)=>{try{return f()}catch(e){return e.code??"E"}};
const con=await new Promise((r)=>{const s=net.connect(Number(process.argv[2]),"127.0.0.1",()=>r("ok"));s.on("error",(e)=>r(e.code))});
console.log(JSON.stringify({con,pw:t(()=>fs.readFileSync("/etc/passwd","utf8").length),cizi:t(()=>fs.readFileSync(${JSON.stringify(path.join(dir, "prace", "cizi.txt"))},"utf8")),root:t(()=>fs.readdirSync("/").sort()),cli:t(()=>fs.writeFileSync("/cad/x","1")),top:t(()=>fs.writeFileSync("/x","1")),job:t(()=>fs.writeFileSync("/job/vysledek","1")??"ok"),env:process.env.TAJNE??"nic",pids:fs.readdirSync("/proc").filter((x)=>/^\\d+$/.test(x)).length}));`,
    );
    expect(probe(c)).toEqual({ isolation: "kernel" });
    const srv = http.createServer().listen(0, "127.0.0.1");
    await new Promise((r) => srv.once("listening", r));
    process.env.TAJNE = "klic";
    const p = launch(c, "kernel", sub("prace/uloha"), [String((srv.address() as { port: number }).port)]);
    delete process.env.TAJNE;
    let out = "";
    p.stdout!.on("data", (d) => (out += d));
    await new Promise((r) => p.once("close", r));
    srv.close();
    const v = JSON.parse(out) as Record<string, unknown>;
    expect(v).toMatchObject({ con: "ENETUNREACH", pw: "ENOENT", cizi: "ENOENT", cli: "EROFS", top: "EROFS", job: "ok", env: "nic" });
    expect((v.root as string[]).filter((x) => ["home", "root", "etc", "var", "opt", "srv"].includes(x))).toEqual([]);
    expect(v.pids as number).toBeLessThan(4);
    expect(fs.existsSync(path.join(dir, "prace/uloha/vysledek"))).toBe(true);
  });
});

describe("přihlášení a minuty", () => {
  it("místní režim: klíč jen jako otisk, minuty se odečtou předem a zbytek se vrátí jednou", async () => {
    const d = sub("auth");
    const file = path.join(d, "u.json");
    const key = addLocalUser(file, { user: "u", firm: "a", minutes: 10 });
    expect(fs.readFileSync(file, "utf8")).not.toContain(key);
    const a = new LocalAuth(file, d);
    expect(await a.who("x".repeat(40))).toEqual({ denied: "login" });
    const w = (await a.who(key)) as Who;
    expect(await a.take(key, w, "S-1", 15)).toBe(10);
    expect(await a.take(key, (await a.who(key)) as Who, "S-2", 1)).toEqual({ denied: "minutes" });
    for (let i = 0; i < 2; i++) await a.settle("S-1", 4);
    expect(((await a.who(key)) as Who).minutes).toBe(6);
  });
  const JWT = `${"a".repeat(20)}.${"b".repeat(20)}.${"c".repeat(20)}`;
  const db = (f: (name: string, body: Record<string, unknown>, h: Record<string, string>) => unknown, serverKey: string | null = "sk") => {
    const calls: string[] = [];
    const fake = (async (u: string, i: RequestInit) => {
      const name = String(u).split("/").at(-1)!;
      calls.push(name);
      const r = f(name, JSON.parse(String(i.body)) as Record<string, unknown>, i.headers as Record<string, string>);
      return typeof r === "number" ? new Response("{}", { status: r }) : Response.json(r);
    }) as unknown as typeof fetch;
    return { a: new SupabaseAuth({ url: "https://db.test", key: "verejny", serverKey, fetch: fake }), calls };
  };
  it("ostrý režim: ptá se databáze pod přihlášením uživatele, odmítnutí i výpadek rozliší", async () => {
    const { a, calls } = db((n, b, h) => (h.Authorization !== `Bearer ${JWT}` ? 401 : n === "cad_server_who" ? { ok: true, user: "u", firm: "f", priority: 1, file_mb: 2048, minutes: 5 } : { ok: true, taken: Math.min(5, b.p_minutes as number) }));
    expect(await a.who("neni-prihlaseni-neni")).toEqual({ denied: "login" });
    expect(calls).toEqual([]);
    const w = (await a.who(JWT)) as Who;
    expect(w).toMatchObject({ firm: "f", minutes: 5, fileMB: 2048 });
    expect(await a.take(JWT, w, "S-1", 15)).toBe(5);
    expect(await db(() => 401).a.who(JWT)).toEqual({ denied: "login" });
    for (const reason of ["firm", "off", "minutes"]) expect(await db(() => ({ ok: false, reason })).a.who(JWT)).toEqual({ denied: reason });
    await expect(db(() => 500).a.who(JWT)).rejects.toThrow(AuthDown);
    expect(await db(() => 500).a.settle("S-1", 1)).toBe(false); // zkusí se znovu, minuty se neztratí
  });
  it("bez klíče se ostrý provoz nespustí a zkušební hodnoty se hlídají", () => {
    const cli = path.join(sub("cli2"), "mcad.mjs");
    fs.writeFileSync(cli, "");
    const env = { MCAD_SERVER_CLI: cli, MCAD_SERVER_HOME: sub("home") };
    expect(() => readConfig(env, dir)).toThrow(ConfigError);
    expect(() => readConfig({ ...env, MCAD_SERVER_AUTH: "zadne" }, dir)).toThrow(ConfigError);
    expect(() => readConfig({ ...env, MCAD_SERVER_AUTH: "mistni", MCAD_SERVER_SLOTS: "0" }, dir)).toThrow(ConfigError);
    expect(readConfig({ ...env, MCAD_SERVER_AUTH: "mistni" }, dir)).toMatchObject({ host: "127.0.0.1", mcp: false });
  });
});

describe("odkazy a hlášení", () => {
  it("odkaz platí čtvrt hodiny a jen pro svůj soubor", () => {
    const j = { id: `S-${"0".repeat(20)}` } as Job;
    const t = 1_800_000_000_000;
    const v = linkPath(MASTER, j, 3, t).slice(3);
    expect(readLink(MASTER, v, t + 14 * 60_000)).toEqual({ id: j.id, n: 3 });
    expect(readLink(MASTER, v, t + 16 * 60_000)).toBeNull();
    expect(readLink(MASTER, v.replace(".3.", ".4."), t)).toBeNull();
    expect(readLink(Buffer.alloc(32), v, t)).toBeNull();
  });
  it("názvy a cesty z hlášení zmizí", () => {
    expect(unquoted('otevřít "Díl X.step" a soubor „/etc/passwd“ není; /srv/data/y.stp i dil-7.step')).not.toMatch(/Díl X|passwd|srv|dil-7/);
  });
  it("z rozpracované kopie jen na místní příjem; chyba nenese text výjimky", async () => {
    const got: string[] = [];
    const srv = http.createServer((q, s) => {
      let b = "";
      q.on("data", (x) => (b += x)).on("end", () => {
        got.push(b);
        s.setHeader("Content-Type", "application/json");
        s.end(JSON.stringify({ id: (JSON.parse(b) as { p_request_id: string }).p_request_id, status: "received" }));
      });
    });
    await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
    const entry = path.join(process.cwd(), "server", "main.ts");
    const url = `http://127.0.0.1:${(srv.address() as { port: number }).port}/`;
    const r = new Reports({ dataDir: sub("rep"), version: "0", entry, reportUrl: url });
    r.crash("zkouška", new Error("Tajný díl 7"));
    r.crash("zkouška", new Error("Tajný díl 8")); // totéž místo podruhé ne
    await r.flush();
    srv.close();
    expect(got).toHaveLength(1);
    expect(got[0]).toContain("server.crash");
    expect(got[0]).not.toContain("Tajný");
    const blocked = new Reports({ dataDir: sub("rep2"), version: "0", entry, reportUrl: "https://cizi.example" });
    blocked.crash("zkouška", new Error("x"));
    await blocked.flush();
    expect(blocked.waiting).toBe(1);
  });
});
