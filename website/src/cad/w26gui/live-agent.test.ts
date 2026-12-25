// M26-01: živá relace agenta přes víc běhů – držitel (live-hold-run.ts) nad paměťovým přenosem, běhy přes `.mncad-live/box`.
// Skutečný prohlížeč, proces na pozadí a výpadek sítě: e2e/cad-w26-live.e2e.cjs.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { ReportBuilder } from "../engine/protocol";
import { setLang } from "../i18n";
import { liveCodeFrom } from "../live/link";
import { LiveSession } from "../live/session";
import { MemoryHub } from "../live/transport";
import type { LiveWorkspace } from "../live/workspace";
import type { CadDoc } from "../types";
import { liveBoxAttach } from "./live-box";
import { boxFiles, ensureLiveDir, holderAlive, putBox, readState, readWorkspace, writeJson, writeState } from "./live-dir";
import { holdLoop } from "./live-hold-run";
import { WAITING_ID } from "./live-holder";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(f: () => T, ms = 6000): Promise<NonNullable<T>> {
  const t0 = Date.now();
  for (;;) {
    const v = f();
    if (v) return v as NonNullable<T>;
    if (Date.now() - t0 > ms) throw new Error(`nedočkal se: ${f}`);
    await sleep(15);
  }
}
const part = (name: string, features: unknown[], extra: object = {}) => ({ app: "mnastrojarna-cad", version: 2, name, material: "ocel", features, ...extra }) as unknown as CadDoc;
const box = (id: string, x = 40) => ({ id, name: `Kvádr ${id}`, type: "box", size: [x, 20, 10], position: [0, 0, 0], mode: "new" });
const tabs = (s: LiveSession) => (s.workspace() as LiveWorkspace)?.tabs ?? [];
const feats = (d?: CadDoc | null) => (d as unknown as { features: { id: string; size: number[] }[] })?.features;

const dirs: string[] = [];
const stops: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const s of stops.splice(0)) await s();
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});
function folder() {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "mn-live-"));
  dirs.push(cwd);
  const dir = path.join(cwd, ".mncad-live");
  ensureLiveDir(dir);
  return dir;
}
function hold(hub: MemoryHub, dir: string) {
  let stop = false;
  const p = holdLoop({ dir, transport: () => hub.client("agent"), idleHours: 1, stop: () => stop, pollMs: 15, flushMs: 5, stepMs: 30 });
  const end = async () => {
    stop = true;
    await p;
  };
  stops.push(end);
  return { p, end };
}
const own = (dir: string) => writeState(dir, { v: 1, mode: "own", name: "Agent", page: "https://x.test/cad", created: 1 });
async function run(dir: string, ws: MemoryWorkspace, steps: ((ws: MemoryWorkspace) => void | Promise<unknown>)[]) {
  setLang("cs");
  const rb = new ReportBuilder({ lang: "cs", now: () => 0 } as never);
  const live = await liveBoxAttach({ dir }, ws, rb);
  for (const s of steps) {
    await s(ws);
    live.sync();
    await sleep(25);
  }
  await live.finish();
  return rb.entries.map((e) => `${e.level} ${e.code} ${e.text}`);
}

describe("agent založí relaci, člověk sleduje", () => {
  it("odkaz k nahlížení hned; dva běhy po sobě vidí člověk živě pod týmž odkazem; pád držitele = obnovení pod týmž odkazem", async () => {
    const hub = new MemoryHub({ delay: 2 });
    const dir = folder();
    own(dir);
    const h1 = hold(hub, dir);
    const st = await until(() => (readState(dir)?.view && holderAlive(dir)?.ready ? readState(dir) : null));
    const human = await LiveSession.join(liveCodeFrom(st.view!)!, { transport: hub.client("H"), name: "Člověk", ver: "t", flushMs: 5 });
    stops.push(() => human.leave());
    await until(() => human.hasState && tabs(human).length);
    expect(human.canWrite).toBe(false);
    expect(tabs(human)[0].id).toBe(WAITING_ID); // prázdná relace: ví, že je připojen

    const seen: number[] = [];
    human.on("workspace", () => seen.push(feats(tabs(human)[0]?.doc)?.length ?? 0));
    const ws = new MemoryWorkspace();
    const log = await run(dir, ws, [(w) => w.openInTab(part("Deska", [box("a")]), { reuseEmpty: true }), (w) => w.commit(part("Deska", [box("a"), box("b")])), (w) => w.commit(part("Deska", [box("a"), box("b"), box("c")]))]);
    expect(log.join("\n")).toMatch(/live\.left živě: odesláno změn 3 \(relace běží dál, sleduje 1\)/);
    await until(() => feats(tabs(human)[0]?.doc)?.length === 3);
    expect(tabs(human)).toHaveLength(1); // úvodní záložku nahradil dokument agenta
    expect(new Set(seen).size, "mezistavy viděl živě").toBeGreaterThan(1);

    // druhý běh = jiný proces, týž dokument (--open / --resume) → táž záložka
    await run(dir, new MemoryWorkspace(), [(w) => w.openInTab(part("Deska", [box("a", 90), box("b"), box("c")]), { reuseEmpty: true })]);
    await until(() => feats(tabs(human)[0]?.doc)?.[0].size[0] === 90);
    expect(tabs(human)).toHaveLength(1);

    // držitel skončí (restart počítače, pád), běh mezitím jen odloží změnu; nový držitel ji pošle pod týmž odkazem
    await h1.end();
    expect(holderAlive(dir)).toBeNull();
    const off = await run(dir, new MemoryWorkspace(), [(w) => w.openInTab(part("Deska", [box("a", 91), box("b"), box("c")]), { reuseEmpty: true })]);
    expect(off.join("\n")).toMatch(/odloženo změn 1/);
    hold(hub, dir);
    await until(() => holderAlive(dir)?.ready);
    expect(readState(dir)!.view).toBe(st.view);
    await until(() => feats(tabs(human)[0]?.doc)?.[0].size[0] === 91, 12_000);
    // nový účastník starým odkazem
    const late = await LiveSession.join(liveCodeFrom(st.view!)!, { transport: hub.client("L"), name: "Pozdní", ver: "t", flushMs: 5 });
    stops.push(() => late.leave());
    await until(() => feats(tabs(late)[0]?.doc)?.[0].size[0] === 91, 12_000);
  }, 40_000);

  it("souběžná úprava člověka (odkaz K úpravám) se dalším během agenta neztratí a jde stáhnout", async () => {
    const hub = new MemoryHub({ delay: 2 });
    const dir = folder();
    own(dir);
    hold(hub, dir);
    const st = await until(() => (readState(dir)?.edit && holderAlive(dir)?.ready ? readState(dir) : null));
    const human = await LiveSession.join(liveCodeFrom(st.edit!)!, { transport: hub.client("H"), name: "Člověk", ver: "t", flushMs: 5 });
    stops.push(() => human.leave());
    await until(() => human.hasState && human.canWrite);
    await run(dir, new MemoryWorkspace(), [(w) => w.openInTab(part("Deska", [box("a"), box("b")]), { reuseEmpty: true })]);
    await until(() => feats(tabs(human)[0]?.doc)?.length === 2);
    const t = tabs(human)[0];
    human.setLocal({ tabs: [{ ...t, doc: part("Deska", [box("a"), box("b", 77)]) }] });
    await human.flush();
    await until(() => feats(readWorkspace(dir)?.tabs[0]?.doc)?.[1].size[0] === 77);
    // agent o změně neví, mění jiný prvek
    await run(dir, new MemoryWorkspace(), [(w) => w.openInTab(part("Deska", [box("a", 55), box("b")]), { reuseEmpty: true })]);
    await until(() => feats(tabs(human)[0]?.doc)?.[0].size[0] === 55);
    expect(feats(tabs(human)[0].doc)![1].size[0]).toBe(77);
  }, 30_000);

  it("konec: člověk dostane „ukončeno“ a odkaz přestane platit", async () => {
    const hub = new MemoryHub({ delay: 2 });
    const dir = folder();
    own(dir);
    const h = hold(hub, dir);
    const st = await until(() => (readState(dir)?.view && holderAlive(dir)?.ready ? readState(dir) : null));
    const human = await LiveSession.join(liveCodeFrom(st.view!)!, { transport: hub.client("H"), name: "Člověk", ver: "t" });
    let why = "";
    human.on("ended", (w) => (why = w));
    writeJson(path.join(dir, "cmd.json"), { do: "end", at: 1 });
    expect(await h.p).toBe(0);
    await until(() => why === "ended");
    expect(readState(dir)!.ended).toBe("ended");
    await expect(liveBoxAttach({ dir }, new MemoryWorkspace(), new ReportBuilder({ lang: "cs" } as never))).rejects.toThrow(/mncad live start/);
  }, 20_000);
});

describe("člověk založí relaci, agent se připojí", () => {
  async function human(hub: MemoryHub) {
    const A = await LiveSession.host({ transport: hub.client("A"), name: "Jana", ver: "t", flushMs: 5 });
    A.setLocal({ tabs: [{ id: "t1", kind: "part", title: "Deska", doc: part("Deska", [box("b1")]) }, { id: "t2", kind: "part", title: "Hřídel", doc: part("Hřídel", [box("h1")]) }] });
    A.setEph({ tab: "t2" });
    stops.push(() => A.end());
    return A;
  }
  const join = (dir: string, link: string) => writeState(dir, { v: 1, mode: "join", name: "Agent", page: "https://x.test/cad", created: 1, link });

  it("dva běhy po sobě na záložce člověka; mezi běhy převezme jeho změnu; cizí dokument běhu do relace nejde (⚠)", async () => {
    const hub = new MemoryHub({ delay: 2 });
    const A = await human(hub);
    const inv = await A.createInvite("edit");
    const dir = folder();
    join(dir, `https://x.test/l#${inv.code}`);
    hold(hub, dir);
    await until(() => holderAlive(dir)?.ready);
    await until(() => A.peers().some((p) => p.name === "Agent"));
    await until(() => readWorkspace(dir)?.active === "t2");
    const ws = new MemoryWorkspace();
    await run(dir, ws, [(w) => w.commit(part("Hřídel", [box("h1", 60)]))]);
    await until(() => feats(tabs(A)[1].doc)?.[0].size[0] === 60);
    A.setLocal({ tabs: [tabs(A)[0], { ...tabs(A)[1], doc: part("Hřídel", [box("h1", 60), box("h2")]) }] });
    await until(() => feats(readWorkspace(dir)?.tabs[1].doc)?.length === 2);
    // MCP drží prostor mezi voláními: druhý běh převezme změnu člověka
    const log = await run(dir, ws, [
      (w) => {
        expect(feats(w.present())).toHaveLength(2);
        w.commit(part("Hřídel", [box("h1", 61), box("h2")]));
      },
      (w) => w.openInTab(part("Bokem", [box("x")]), {}),
    ]);
    await until(() => feats(tabs(A)[1].doc)?.[0].size[0] === 61);
    expect(tabs(A)).toHaveLength(2);
    expect(log.join("\n")).toMatch(/warn live\.local-only .*„Bokem“/);
  }, 30_000);

  it("pozvánka k nahlížení: agent model čte, nic neposílá; zneplatněná pozvánka = konec s důvodem", async () => {
    const hub = new MemoryHub({ delay: 2 });
    const A = await human(hub);
    const inv = await A.createInvite("view");
    const dir = folder();
    join(dir, inv.code);
    const h = hold(hub, dir);
    await until(() => holderAlive(dir)?.ready);
    const log = await run(dir, new MemoryWorkspace(), [(w) => w.commit(part("Hřídel", [box("h1", 5)]))]);
    expect(log.join("\n")).toMatch(/jen nahlížel/);
    expect(feats(tabs(A)[1].doc)![0].size[0]).toBe(40);
    await A.revokeInvite(inv.id);
    await h.p;
    expect(readState(dir)!.ended).toBe("revoked");
  }, 20_000);

  it("poškozená / prázdná zpráva v boxu držitele nezastaví", async () => {
    const hub = new MemoryHub({ delay: 2 });
    const dir = folder();
    own(dir);
    hold(hub, dir);
    await until(() => holderAlive(dir)?.ready);
    fs.writeFileSync(path.join(dir, "box", "r0-000001.json"), "{ne");
    putBox(dir, { run: "r1", seq: 1, key: "k", title: "Díl", kind: "part", doc: part("Díl", [box("a")]) });
    await until(() => readWorkspace(dir)?.tabs[0].title === "Díl");
    await until(() => boxFiles(dir).length === 0);
  }, 15_000);
});
