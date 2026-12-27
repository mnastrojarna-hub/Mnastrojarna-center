// Vlna 24 kolo 5 (K13, PHP-NOUZE + L10): nouzový režim živé relace přes skutečný store.php (`php -S`, PHP 5.6 syntaxe –
// kontrolu syntaxe dělá share-php56.test.ts): přenos (dávky, presence, kurzor, generace logu), sloty (token, smazání),
// relace jen přes PHP (zakladatel + upravující + nahlížející), pozdě příchozí bez zakladatele (obálka a snímek ze slotu)
// a AutoTransport: jeden účastník bez Supabase → ostatní přejdou do souběhu, změny jdou oběma směry, po návratu zpět.
// Bez nainstalovaného PHP se sada přeskočí.
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AutoTransport } from "./auto";
import { setLiveKdfIterations } from "./crypto";
import { PhpStore, PhpTransport, type PhpRoom } from "./php";
import { LiveSession, slotToken } from "./session";
import { MemoryHub, type WireMsg } from "./transport";

const PHP = process.env.MN_SHARE_PHP || "php";
const PHP_OK = spawnSync(PHP, ["-v"], { stdio: "ignore" }).status === 0;
const DIR = path.resolve(__dirname, "../../../public/cad/share");
const T = 60_000;

type Srv = { base: string; root: string; data: string; proc: ChildProcess };
let srv: Srv;
const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const s = net.createServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const port = (s.address() as net.AddressInfo).port;
      s.close(() => resolve(port));
    });
  });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(cond: () => boolean, ms = 15_000, step = 20) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error("čekání vypršelo");
    await sleep(step);
  }
  return Date.now() - t0;
}
async function startPhp(env: Record<string, string>): Promise<Srv> {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mn-live-php-"));
  const docroot = path.join(root, "www");
  fs.mkdirSync(path.join(docroot, "cad", "share"), { recursive: true });
  for (const f of ["index.php", "store.php"]) fs.copyFileSync(path.join(DIR, f), path.join(docroot, "cad", "share", f));
  const port = await freePort();
  // PHP_CLI_SERVER_WORKERS: víc souběžných dotazů (víc účastníků naráz – jako hosting)
  const proc = spawn(PHP, ["-S", `127.0.0.1:${port}`, "-t", docroot], { env: { ...process.env, PHP_CLI_SERVER_WORKERS: "6", ...env }, stdio: "ignore" });
  const base = `http://127.0.0.1:${port}/cad/share/`;
  for (let i = 0; i < 200; i++) {
    try {
      if ((await fetch(base + "?ping")).ok) break;
    } catch {
      /* ještě neběží */
    }
    await sleep(50);
  }
  return { base, root, data: path.join(root, "cad-share-data"), proc };
}

beforeAll(async () => {
  setLiveKdfIterations(2000);
  if (PHP_OK) srv = await startPhp({ MN_LIVE_LOG_MAX: "4000", MN_LIVE_PRES_TTL: "3", MN_SHARE_RATE: "1000" });
}, T);
afterAll(() => {
  setLiveKdfIterations(null);
  if (srv) {
    srv.proc.kill();
    fs.rmSync(srv.root, { recursive: true, force: true });
  }
});

const php = (o: Partial<ConstructorParameters<typeof PhpTransport>[0]> = {}) => new PhpTransport({ base: srv.base, pollMs: 120, probeMs: 500, flushMs: 20, ...o });
const box = (id: string, size = [40, 20, 10]) => ({ id, name: `Kvádr ${id}`, type: "box", size, position: [0, 0, 0], mode: "new" });
type W = { tabs: { id: string; kind: string; title: string; doc: { features: { id: string; size: number[] }[] } }[] };
const ws = (features: ReturnType<typeof box>[], name = "Díl") => ({ tabs: [{ id: "t1", kind: "part", title: name, doc: { app: "mnastrojarna-cad", version: 2, name, material: "ocel", features } }] });
const docOf = (s: LiveSession) => (s.workspace() as W | undefined)?.tabs?.[0]?.doc;
const sizeOf = (s: LiveSession, id: string) => docOf(s)?.features.find((f) => f.id === id)?.size;

describe.skipIf(!PHP_OK)("nouzový režim přes store.php (php -S)", () => {
  it(
    "přenos: dávka zpráv, presence se jménem (šifrovaná meta) a přes co je kdo spojen, bez vlastních zpráv, bez historie pro příchozího, odchod",
    async () => {
      const ta = php();
      const tb = php();
      const A = (await ta.join("s-relaceTest01", "aaaa1111")) as PhpRoom;
      const B = (await tb.join("s-relaceTest01", "bbbb2222")) as PhpRoom;
      const gotB: WireMsg[] = [];
      const gotA: WireMsg[] = [];
      B.onMessage((m) => gotB.push(m));
      A.onMessage((m) => gotA.push(m));
      A.track({ e: 1, d: "sifra-A" });
      B.track({ e: 1, d: "sifra-B" });
      for (let i = 0; i < 25; i++) await A.send({ v: 1, f: "aaaa1111", s: i, k: "op", x: "x".repeat(50) });
      await until(() => gotB.length === 25);
      expect(gotB.map((m) => m.s)).toEqual([...Array(25).keys()]); // pořadí zachované
      expect(gotA).toHaveLength(0); // vlastní zprávy se nevracejí
      await until(() => !!A.peers().bbbb2222 && !!B.peers().aaaa1111);
      expect(B.peers().aaaa1111[0]).toMatchObject({ e: 1, d: "sifra-A" });
      expect(A.state()).toBe("limited");
      // přes co je kdo spojen: B se hlásí „sb“ (má i Supabase) → pro A není „jen na PHP“
      expect(A.phpOnly()).toEqual(["bbbb2222"]);
      B.setVia("sb");
      await until(() => A.phpOnly().length === 0);
      // pozdě příchozí: bez historie (jako broadcast) – stav dostane od ostatních
      const tc = php();
      const C = (await tc.join("s-relaceTest01", "cccc3333")) as PhpRoom;
      const gotC: WireMsg[] = [];
      C.onMessage((m) => gotC.push(m));
      await A.send({ v: 1, f: "aaaa1111", s: 99, k: "op", x: "nova" });
      await until(() => gotC.length === 1);
      expect(gotC[0].s).toBe(99);
      // odchod: presence hned pryč
      await B.leave();
      await until(() => !A.peers().bbbb2222);
      // generace logu (MN_LIVE_LOG_MAX = 4000 B v testu): kurzor z předchozí generace dočte zbytek – nic se neztratí
      const before = gotC.length;
      for (let i = 0; i < 40; i++) await A.send({ v: 1, f: "aaaa1111", s: 100 + i, k: "op", x: "y".repeat(300) });
      await until(() => gotC.length === before + 40);
      expect(gotC.slice(before).map((m) => m.s)).toEqual([...Array(40).keys()].map((i) => 100 + i));
      ta.close();
      tc.close();
      tb.close();
    },
    T,
  );

  it(
    "výpadek úložiště: neodeslané zprávy čekají ve frontě a po obnovení dojdou (žádná ztráta); stav connecting → limited",
    async () => {
      let down = false;
      const f: typeof fetch = (i, init) => (down ? Promise.reject(new TypeError("Failed to fetch")) : fetch(i, init));
      const ta = php({ fetch: f });
      const tb = php();
      const A = (await ta.join("s-relaceTest02", "aaaa1111")) as PhpRoom;
      const B = (await tb.join("s-relaceTest02", "bbbb2222")) as PhpRoom;
      const got: WireMsg[] = [];
      B.onMessage((m) => got.push(m));
      down = true;
      for (let i = 0; i < 10; i++) await A.send({ v: 1, f: "aaaa1111", s: i, k: "op", x: "z" });
      await until(() => A.state() === "connecting");
      await sleep(400);
      expect(got).toHaveLength(0);
      down = false;
      await until(() => got.length === 10, 10_000);
      expect(got.map((m) => m.s)).toEqual([...Array(10).keys()]);
      await until(() => A.state() === "limited");
      ta.close();
      tb.close();
    },
    T,
  );

  it(
    "sloty: zápis s tokenem, čtení, cizí token 403 (nahlížející snímek nepřepíše), smazání; neexistující slot 404",
    async () => {
      const st = new PhpStore(srv.base);
      const tok = await slotToken("tajny-klic-zapisu", "s-slotTest001");
      const bad = await slotToken("jiny-klic", "s-slotTest001");
      expect(await st.get("s-slotTest001")).toBeNull();
      expect(await st.put("s-slotTest001", new Uint8Array([1, 2, 3]), tok, 10)).toBe(true);
      expect([...((await st.get("s-slotTest001")) ?? [])]).toEqual([1, 2, 3]);
      expect(await st.put("s-slotTest001", new Uint8Array([9]), bad, 10)).toBe(false);
      expect([...((await st.get("s-slotTest001")) ?? [])]).toEqual([1, 2, 3]);
      expect(await st.put("s-slotTest001", new Uint8Array([4, 5]), tok, 10)).toBe(true);
      expect([...((await st.get("s-slotTest001")) ?? [])]).toEqual([4, 5]);
      expect(await st.del("s-slotTest001", bad)).toBe(false);
      expect(await st.del("s-slotTest001", tok)).toBe(true);
      expect(await st.get("s-slotTest001")).toBeNull();
      // na disku není název tématu ani obsah v čitelné podobě (jen otisk názvu)
      const files = fs.readdirSync(path.join(srv.data, "live")).join(" ");
      expect(files).not.toContain("slotTest001");
      expect(files).not.toContain("relaceTest01");
    },
    T,
  );

  it(
    "platnost: only=1 ji neprodlouží, po vypršení čtení i zápis selže a úklid smaže soubory slotu i sdílení",
    async () => {
      const st = new PhpStore(srv.base);
      const tok = "ab".repeat(32);
      const live = path.join(srv.data, "live");
      const metas = () => fs.readdirSync(live).filter((f) => f.endsWith(".slotm"));
      const before = new Set(metas());
      expect(await st.put("m-platnost0001", new Uint8Array([1]), tok, 10, { only: true })).toBe(false); // slot není
      expect(await st.put("m-platnost0001", new Uint8Array([1]), tok, 10)).toBe(true);
      const meta = path.join(live, metas().find((f) => !before.has(f))!);
      const bin = meta.slice(0, -1);
      const setExp = (exp: number) => fs.writeFileSync(meta, JSON.stringify({ ...JSON.parse(fs.readFileSync(meta, "utf8")), exp }));
      const soon = Math.floor(Date.now() / 1000) + 3600;
      setExp(soon);
      expect(await st.put("m-platnost0001", new Uint8Array([2]), tok, 10, { only: true })).toBe(true);
      expect(JSON.parse(fs.readFileSync(meta, "utf8")).exp).toBe(soon);
      setExp(1000);
      expect(await st.put("m-platnost0001", new Uint8Array([3]), tok, 10, { only: true })).toBe(false);
      // sdílení na 10 dní vytvořené uživatelem
      const up = await (await fetch(`${srv.base}?days=10&total=3`, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: new Uint8Array([7, 8, 9]) })).json();
      const sm = path.join(srv.data, `${up.id}.json`);
      const j = JSON.parse(fs.readFileSync(sm, "utf8"));
      expect(Math.round((j.exp - Date.now() / 1000) / 86400)).toBe(10);
      fs.writeFileSync(sm, JSON.stringify({ ...j, exp: 1000 }));
      // přerušený zápis bez záznamu o platnosti
      const orphan = path.join(live, `${"0".repeat(40)}.slot`);
      fs.writeFileSync(orphan, "x");
      fs.utimesSync(orphan, 1000, 1000);
      const share = path.join(srv.data, `${up.id}.bin`);
      for (const f of [bin, meta, sm, share, orphan]) expect(fs.existsSync(f), f).toBe(true);
      fs.utimesSync(path.join(srv.data, ".gc"), 1000, 1000); // od posledního úklidu uběhlo 10 minut
      expect((await fetch(`${srv.base}?ping`)).ok).toBe(true);
      for (const f of [bin, meta, sm, share, orphan]) expect(fs.existsSync(f), f).toBe(false);
      expect((await fetch(`${srv.base}?id=${up.id}`)).status).toBe(410);
    },
    T,
  );

  it(
    "relace jen přes PHP: zakladatel + upravující + nahlížející – změny oběma směry, nahlížející nezapíše; zakladatel zavře kartu → pozdě příchozí se připojí obálkou a snímkem ze slotu",
    async () => {
      const store = new PhpStore(srv.base);
      const A = await LiveSession.host({ transport: php(), name: "Jana", ver: "t", flushMs: 5, store, snapMs: 150, snapMaxMs: 600 });
      A.setLocal(ws([box("b1"), box("b2")]));
      await A.flush();
      const ed = await A.createInvite("edit");
      const vw = await A.createInvite("view");
      const t0 = Date.now();
      const C = await LiveSession.join(ed.code, { transport: php(), name: "Eva", ver: "t", flushMs: 5, store, joinTimeoutMs: 8000 });
      const B = await LiveSession.join(vw.code, { transport: php(), name: "Petr", ver: "t", flushMs: 5, store, joinTimeoutMs: 8000 });
      await until(() => docOf(B)?.features.length === 2 && docOf(C)?.features.length === 2);
      const joinMs = Date.now() - t0;
      // A → B, C
      let t1 = Date.now();
      A.setLocal(ws([box("b1", [55, 20, 10]), box("b2")]));
      await until(() => sizeOf(B, "b1")?.[0] === 55 && sizeOf(C, "b1")?.[0] === 55);
      const aToB = Date.now() - t1;
      // C → A (upravující)
      t1 = Date.now();
      C.setLocal(ws([box("b1", [55, 20, 10]), box("b2", [40, 33, 10])]));
      await until(() => sizeOf(A, "b2")?.[1] === 33 && sizeOf(B, "b2")?.[1] === 33);
      const cToA = Date.now() - t1;
      // nahlížející: místní změna se neodešle; podvržený zápis se zahodí
      B.setLocal(ws([box("b9")]));
      await B.flush();
      await B.forgeForTest("op", { n: 1, b: { ops: [["s", "tabs", []]] } });
      await sleep(600);
      expect(docOf(A)?.features.map((f) => f.id)).toEqual(["b1", "b2"]);
      expect(A.stats.forged).toBeGreaterThan(0);
      // průběžný snímek je ve slotu (zakladatel ho ukládá)
      await until(() => A.stats.stored > 0);
      // zakladatel zavře kartu (bez Ukončit) – relace dál žije v úložišti
      A.setLocal(ws([box("b1", [60, 20, 10]), box("b2", [40, 33, 10])]));
      await until(() => sizeOf(C, "b1")?.[0] === 60);
      await A.saveSnapshot();
      (A as unknown as { transport: PhpTransport }).transport.close();
      await B.leave();
      await C.leave();
      // pozdě příchozí (nikdo není připojen): obálka pozvánky i stav ze slotu
      const D = await LiveSession.join(ed.code, { transport: php(), name: "Karel", ver: "t", flushMs: 5, store, joinTimeoutMs: 8000, storeWaitMs: 300 });
      expect(D.viaStore).toBe(true);
      expect(D.role).toBe("edit");
      await until(() => sizeOf(D, "b1")?.[0] === 60 && sizeOf(D, "b2")?.[1] === 33);
      expect(D.stats.restored).toBe(1);
      // upravující bez zakladatele pracuje dál a jeho práci uloží snímek (je jediný upravující)
      D.setLocal(ws([box("b1", [60, 20, 10]), box("b2", [40, 33, 10]), box("b3")]));
      await D.flush();
      await D.leave();
      const E = await LiveSession.join(vw.code, { transport: php(), name: "Olga", ver: "t", flushMs: 5, store, joinTimeoutMs: 8000, storeWaitMs: 300 });
      await until(() => docOf(E)?.features.length === 3);
      await E.leave();
      console.log(`PHP nouzový režim: připojení 2 účastníků ${joinMs} ms, změna A→B ${aToB} ms, C→A ${cToA} ms (dotazování 120 ms)`);
    },
    T,
  );

  it(
    "AutoTransport: Eva nemá Supabase → nouzový režim (limited); Jana a Petr ji uvidí a přejdou do souběhu (dual) – změny oběma směry; Supabase u Evy zpět → všichni online a zpět na Supabase",
    async () => {
      const hub = new MemoryHub({ delay: 5 });
      const mk = (name: string, offline = false) => {
        const prim = hub.client(name);
        if (offline) prim.setOnline(false);
        return { prim, t: new AutoTransport(prim, php(), { joinWaitMs: 400, downAfterMs: 300, offlineAfterMs: 20_000, watchNetwork: false }) };
      };
      const store = new PhpStore(srv.base);
      const a = mk("A");
      const A = await LiveSession.host({ transport: a.t, name: "Jana", ver: "t", flushMs: 5, store });
      A.setLocal(ws([box("b1")]));
      await A.flush();
      const ed = await A.createInvite("edit");
      const b = mk("B");
      const B = await LiveSession.join(ed.code, { transport: b.t, name: "Petr", ver: "t", flushMs: 5, store, joinTimeoutMs: 8000 });
      await until(() => docOf(B)?.features.length === 1);
      expect(A.state).toBe("online");
      expect(Object.values(a.t.modes())).toContain("primary");
      // Eva: Supabase nejde
      const c = mk("C", true);
      const C = await LiveSession.join(ed.code, { transport: c.t, name: "Eva", ver: "t", flushMs: 5, store, joinTimeoutMs: 8000, storeWaitMs: 300 });
      await until(() => C.state === "limited");
      await until(() => docOf(C)?.features.length === 1);
      await until(() => Object.values(a.t.modes()).includes("dual") && Object.values(b.t.modes()).includes("dual"));
      expect(Object.values(c.t.modes())).toContain("fallback");
      await until(() => A.peers().length === 3 && C.peers().length === 3);
      // Jana → Eva (přes PHP), Eva → Petr (přes PHP; Petr čte PHP v souběhu)
      A.setLocal(ws([box("b1", [70, 20, 10])]));
      await until(() => sizeOf(C, "b1")?.[0] === 70 && sizeOf(B, "b1")?.[0] === 70);
      C.setLocal(ws([box("b1", [70, 20, 10]), box("b2")]));
      await until(() => docOf(A)?.features.length === 2 && docOf(B)?.features.length === 2);
      expect(B.workspace()).toEqual(A.workspace());
      expect(C.workspace()).toEqual(A.workspace());
      // Eva má Supabase zpět → online; ostatní se vrátí na Supabase (nikdo není jen na PHP)
      c.prim.setOnline(true);
      await until(() => C.state === "online");
      await until(() => !Object.values(a.t.modes()).includes("dual") && !Object.values(b.t.modes()).includes("dual"), 15_000);
      B.setLocal(ws([box("b1", [70, 20, 10]), box("b2", [40, 21, 10])]));
      await until(() => sizeOf(C, "b2")?.[1] === 21 && sizeOf(A, "b2")?.[1] === 21);
      for (const s of [C, B]) await s.leave();
      await A.end();
      a.t.close();
      b.t.close();
      c.t.close();
    },
    T,
  );

  it(
    "Ukončit pro všechny: obálky pozvánek ve slotech říkají „ukončeno“ a snímek relace se smaže",
    async () => {
      const store = new PhpStore(srv.base);
      const A = await LiveSession.host({ transport: php(), name: "Jana", ver: "t", flushMs: 5, store, snapMs: 50 });
      A.setLocal(ws([box("b1")]));
      await A.flush();
      const inv = await A.createInvite("view");
      await until(() => A.stats.stored > 0);
      const sid = A.topic;
      await A.end();
      expect(await store.get(sid)).toBeNull();
      await expect(LiveSession.join(inv.code, { transport: php(), name: "Petr", ver: "t", store, joinTimeoutMs: 4000 })).rejects.toMatchObject({ reason: "ended" });
    },
    T,
  );
});
