// Vlna 24, kolo 5 (K13) – regresní testy nálezů oponentury živého odkazu (OPP-1 … OPP-15) na paměťovém přenosu.
// Každý test přehraje scénář oponenta a tvrdí opravené chování.
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { CadDoc, SketchEntity } from "../types";
import { setTextIdTag, withTextIds } from "../agent-sketch";
import { b64u, concatBytes, deriveInvite, idFromKey, pack, seal, setLiveKdfIterations, signBytes, utf8 } from "./crypto";
import { LiveSession, liveTextTag, type LiveConflict } from "./session";
import { MemoryHub, type MemoryTransport, type WireMsg } from "./transport";
import { MemoryStore } from "./php";
import { applyWorkspace, buildWorkspace, isWorkspace, rebaseHist, type AppTab, type LiveWorkspace } from "./workspace";
import { ACK_GRACE_MS, dropStale, Replica, type Op } from "./replica";

beforeAll(() => setLiveKdfIterations(2000));
afterAll(() => {
  setLiveKdfIterations(null);
  setTextIdTag(null);
});

type Feat = { id: string; name: string; type: string; size?: number[]; entities?: Record<string, unknown>[]; params?: Record<string, unknown>; src?: string };
type Sec = { e: number; k: CryptoKey; sid: string };
const box = (id: string, size = [40, 20, 10]): Feat => ({ id, name: `Kvádr ${id}`, type: "box", size });
const mkDoc = (features: Feat[], name = "Díl") => ({ app: "mnastrojarna-cad", version: 2, name, material: "ocel", features }) as unknown as CadDoc;
const feats = (d: CadDoc | undefined) => ((d as unknown as { features?: Feat[] } | undefined)?.features ?? []) as Feat[];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const J = (v: unknown) => JSON.stringify(v);
async function until(cond: () => boolean, ms = 8000, step = 15) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) return false;
    await sleep(step);
  }
  return true;
}

/** aplikace účastníka (historie Zpět, delta z relace, L11 rebase) – jako v cad-app */
class App {
  hist: { past: CadDoc[]; present: CadDoc; future: CadDoc[] };
  tabs: AppTab[];
  ids = new Set<string>();
  first: boolean;
  conflicts: LiveConflict[] = [];
  resets = 0;
  /** aplikace ještě počítá dřív spuštěný příkaz (use-live: appRuns.busy()) */
  busy = false;
  constructor(
    readonly s: LiveSession,
    start: CadDoc,
  ) {
    this.hist = { past: [], present: start, future: [] };
    this.tabs = [{ id: "t1", kind: "part", title: "Díl", hist: this.hist, docId: "d1" }];
    this.first = !s.isOwner;
    if (s.isOwner) this.ids.add("t1");
    s.on("workspace", (w, info) => this.receive(w, info));
    s.on("conflict", (c) => this.conflicts.push(c));
    if (!s.isOwner && s.hasState) this.receive(s.workspace(), {});
  }
  private receive(w: unknown, info: { prev?: unknown; reset?: boolean }) {
    if (!isWorkspace(w)) return;
    if (info.reset) this.resets++;
    const local = { tabs: this.tabs.map((t) => (t.id === "t1" ? { ...t, hist: this.hist } : t)), tabId: "t1", active: "t1", present: this.hist.present };
    const first = this.first;
    const r = applyWorkspace(local, w, this.ids, () => "x", !first && isWorkspace(info.prev) ? (info.prev as LiveWorkspace) : null);
    this.first = false;
    this.ids = r.ids;
    this.tabs = r.tabs;
    if (r.rebase) this.hist = rebaseHist(this.hist, r.rebase.prev, r.rebase.next);
    else if (r.present) this.hist = first ? { past: [], present: r.present, future: [] } : { ...this.hist, present: r.present };
    this.local();
  }
  local() {
    if (!this.s.canWrite || (!this.s.isOwner && this.first)) return;
    this.tabs = this.tabs.map((t) => (t.id === "t1" ? { ...t, hist: this.hist } : t));
    this.s.setLocal(buildWorkspace(this.tabs, "t1", this.hist.present, this.ids), { busy: this.busy });
  }
  commit(fn: (d: CadDoc) => CadDoc) {
    // každý účastník má v aplikaci vlastní značku id textových entit (use-live / agent-live)
    setTextIdTag(() => liveTextTag(this.s));
    try {
      const next = fn(this.hist.present);
      if (next === this.hist.present) return;
      this.hist = { past: [...this.hist.past.slice(-80), this.hist.present], present: next, future: [] };
    } finally {
      setTextIdTag(null);
    }
    this.local();
  }
  get doc() {
    return this.hist.present;
  }
}
const setSize = (id: string, i: number, v: number) => (d: CadDoc) => mkDoc(feats(d).map((f) => (f.id === id && f.size ? { ...f, size: f.size.map((x, k) => (k === i ? v : x)) } : f)), (d as { name: string }).name);
const docOf = (s: LiveSession) => (s.workspace() as LiveWorkspace | undefined)?.tabs?.find((t) => t.id === "t1")?.doc as CadDoc | undefined;
/** JSON s klíči objektů v pevném pořadí (pořadí klíčů dokument nemění) */
const K = (v: unknown) => JSON.stringify(v, (_k, x: unknown) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([p], [q]) => (p < q ? -1 : p > q ? 1 : 0))) : x));
const same = (...apps: App[]) => {
  const j = K(apps[0].s.workspace());
  return apps.every((a) => K(a.s.workspace()) === j && K(a.doc) === K(docOf(a.s)));
};
/** zpráva za cizí id `f`; s `idk` navíc platně podepsaná – ale klíčem identity útočníka (id ≠ otisk klíče) */
async function craft(sec: Sec, f: string, s: number, k: string, body: unknown, idk?: { priv: CryptoKey; pubRaw: string }): Promise<WireMsg> {
  const aad = `mncad-live|1|${sec.e}|${f}|${s}|${k}`;
  const ct = await seal(sec.k, await pack(utf8(J(body))), aad);
  const sig = idk ? { i: idk.pubRaw, h: await signBytes(idk.priv, concatBytes(utf8(aad), ct)) } : {};
  return { v: 1, e: sec.e, f, s, k, x: b64u(ct), ...sig };
}

const open: LiveSession[] = [];
afterEach(async () => {
  for (const s of open.splice(0)) if (!s.ended) await s.leave().catch(() => undefined);
});
const O = { ver: "t", flushMs: 5, joinTimeoutMs: 5000 };
async function trio(net: ConstructorParameters<typeof MemoryHub>[0] = {}, start = mkDoc([box("b1"), box("b2"), box("b3")]), store?: MemoryStore) {
  const hub = new MemoryHub(net, 11);
  const opt = (t: MemoryTransport, name: string) => ({ transport: t, name, ...O, ...(store ? { store, snapMs: 60, snapMaxMs: 300, storeWaitMs: 200 } : {}) });
  const tA = hub.client("A");
  const sA = await LiveSession.host(opt(tA, "Jana"));
  open.push(sA);
  const A = new App(sA, start);
  A.local();
  await sA.flush();
  const ie = await sA.createInvite("edit");
  const iv = await sA.createInvite("view");
  const tB = hub.client("B");
  const sB = await LiveSession.join(ie.code, opt(tB, "Petr"));
  open.push(sB);
  const B = new App(sB, mkDoc([], "Nový díl"));
  const tC = hub.client("C");
  const sC = await LiveSession.join(iv.code, opt(tC, "Eva"));
  open.push(sC);
  const C = new App(sC, mkDoc([], "Nový díl"));
  const n = feats(start).length;
  await until(() => feats(B.doc).length === n && feats(C.doc).length === n);
  await until(() => sA.peers().length === 3 && sB.peers().length === 3 && sC.peers().length === 3);
  return { hub, A, B, C, sA, sB, sC, ie, iv, tA, tB, tC, opt };
}

describe("OPP-1 vyprázdnění kontejneru × souběžné přidání", { timeout: 30_000 }, () => {
  for (const order of ["mazající později", "přidávající později"] as const)
    it(`poslední prvek smaže A, B současně přidá nový (${order}) → nový zůstane u všech`, async () => {
      const { A, B, C } = await trio({ delay: 80 }, mkDoc([box("b1")]));
      if (order === "mazající později") {
        B.commit((d) => mkDoc([...feats(d), box("bNEW")]));
        await sleep(3);
        A.commit(() => mkDoc([]));
      } else {
        A.commit(() => mkDoc([]));
        await sleep(3);
        B.commit((d) => mkDoc([...feats(d), box("bNEW")]));
      }
      await until(() => same(A, B, C) && feats(A.doc).length === 1, 3000);
      expect(same(A, B, C)).toBe(true);
      expect(feats(A.doc).map((f) => f.id)).toEqual(["bNEW"]);
    });
  it("skica s jedinou entitou: A ji smaže, B současně nakreslí další → nová entita zůstane", async () => {
    const sk = (ents: Record<string, unknown>[]): Feat => ({ id: "s1", name: "Skica 1", type: "sketch", entities: ents });
    const { A, B, C } = await trio({ delay: 80 }, mkDoc([sk([{ id: "u1aaaaa", type: "line", a: [0, 0], b: [10, 0] }])]));
    B.commit((d) => mkDoc(feats(d).map((f) => (f.id === "s1" ? { ...f, entities: [...f.entities!, { id: "u2bbbbb", type: "line", a: [0, 5], b: [10, 5] }] } : f))));
    await sleep(3);
    A.commit((d) => mkDoc(feats(d).map((f) => (f.id === "s1" ? { ...f, entities: [] } : f))));
    await until(() => same(A, B, C), 3000);
    await sleep(200);
    expect(same(A, B, C)).toBe(true);
    expect((feats(A.doc)[0].entities ?? []).map((e) => e.id)).toEqual(["u2bbbbb"]);
  });
  it("objekt (params) s jedinou položkou: A ji odebere, B současně přidá jinou → přidaná zůstane", async () => {
    const { A, B, C } = await trio({ delay: 80 }, mkDoc([{ ...box("b1"), params: { a: 1 } }]));
    B.commit((d) => mkDoc(feats(d).map((f) => ({ ...f, params: { ...f.params, b: 2 } }))));
    await sleep(3);
    A.commit((d) => mkDoc(feats(d).map((f) => ({ ...f, params: {} }))));
    await until(() => same(A, B, C), 3000);
    await sleep(200);
    expect(same(A, B, C)).toBe(true);
    expect(feats(A.doc)[0].params).toEqual({ b: 2 });
  });
  it("replika: prázdný kontejner sám je hodnota (vyprázdnění bez souběhu projde, prázdné pole zůstane polem)", () => {
    const r = new Replica("a");
    r.commitLocal({ list: [{ id: "x", v: 1 }], o: { k: 1 } });
    r.commitLocal({ list: [], o: {} });
    expect(r.value()).toEqual({ list: [], o: {} });
    r.commitLocal({ list: [{ id: "y", v: 2 }], o: { m: 3 } });
    expect(r.value()).toEqual({ list: [{ id: "y", v: 2 }], o: { m: 3 } });
  });
});

describe("OPP-2 jedna skica od dvou lidí přes textové příkazy", { timeout: 30_000 }, () => {
  it("A i B současně přidají entitu textem → obě zůstanou (různá id podle účastníka, žádné slití v jednu)", async () => {
    const e1 = { id: "e1", type: "line", a: [0, 0], b: [50, 0] } as SketchEntity;
    const e2 = { id: "e2", type: "line", a: [50, 0], b: [50, 30] } as SketchEntity;
    const sk = (ents: SketchEntity[]): Feat => ({ id: "s1", name: "Skica 1", type: "sketch", entities: ents as unknown as Record<string, unknown>[] });
    const { A, B, C } = await trio({ delay: 80 }, mkDoc([sk([e1, e2])]));
    const add = (ent: Omit<SketchEntity, "id">) => (d: CadDoc) =>
      mkDoc(feats(d).map((f) => (f.id === "s1" ? { ...f, entities: [...f.entities!, ...(withTextIds(f.entities as unknown as SketchEntity[], [ent as SketchEntity]) as unknown as Record<string, unknown>[])] } : f)));
    A.commit(add({ type: "line", a: [0, 30], b: [50, 30] } as unknown as SketchEntity));
    await sleep(3);
    B.commit(add({ type: "circle", cx: 25, cy: 15, r: 5 } as unknown as SketchEntity));
    await until(() => same(A, B, C) && (feats(A.doc)[0].entities ?? []).length === 4, 3000);
    const ents = feats(A.doc)[0].entities ?? [];
    expect(same(A, B, C)).toBe(true);
    expect(ents.length).toBe(4);
    expect(ents.some((e) => e.type === "circle" && e.r === 5 && e.a === undefined)).toBe(true);
    expect(ents.some((e) => e.type === "line" && J(e.a) === J([0, 30]) && e.r === undefined)).toBe(true);
    expect(new Set(ents.map((e) => e.id)).size).toBe(4);
    // další entita textem navazuje číslováním za nejvyšším (i se značkou účastníka)
    A.commit(add({ type: "line", a: [0, 0], b: [0, 30] } as unknown as SketchEntity));
    expect((feats(A.doc)[0].entities ?? []).map((e) => e.id).at(-1)).toBe("e4");
  });
});

describe("OPP-3 vědomé vrácení kolegovy změny", { timeout: 30_000 }, () => {
  it("A změní X 40 → 22; B ji po doručení vědomě vrátí na 40 → platí 40 u všech, A dostane hlášení o přepsání", async () => {
    const { A, B, C } = await trio({ delay: 20 });
    A.commit(setSize("b1", 0, 22));
    await until(() => feats(B.doc)[0].size![0] === 22);
    await sleep(ACK_GRACE_MS + 50); // B si změnu prohlédne a nesouhlasí
    B.commit(setSize("b1", 0, 40));
    await until(() => feats(A.doc)[0].size![0] === 40 && same(A, B, C), 3000);
    expect(same(A, B, C)).toBe(true);
    expect([feats(A.doc)[0].size![0], feats(B.doc)[0].size![0], feats(C.doc)[0].size![0]]).toEqual([40, 40, 40]);
    expect(B.s.stats.stale).toBe(0);
    expect(A.conflicts.some((c) => c.by === B.s.me)).toBe(true);
  });
  it("příkaz spuštěný před cizí změnou (aplikace „busy“) a dokončený až po ní: stará hodnota se zahodí i po ACK_GRACE_MS", async () => {
    const { A, B, C } = await trio({ delay: 20 });
    B.busy = true; // u Petra běží dlouhý příkaz spočítaný ze stavu X = 40
    const base = B.doc;
    A.commit(setSize("b1", 0, 22));
    await until(() => feats(B.doc)[0].size![0] === 22);
    await sleep(ACK_GRACE_MS + 250);
    B.commit(() => setSize("b1", 2, 12)(base)); // výsledek příkazu: Z = 12 (X = 40 ze starého stavu)
    B.busy = false;
    await until(() => [A, B, C].every((x) => feats(x.doc)[0].size![2] === 12), 3000);
    await sleep(100);
    expect(same(A, B, C)).toBe(true);
    expect(feats(A.doc)[0].size).toEqual([22, 20, 12]);
    expect(B.s.stats.stale).toBeGreaterThan(0);
    expect(A.conflicts.length + B.conflicts.length).toBe(0);
  });
  it("dropStale: zápis staré hodnoty do ACK_GRACE_MS po zobrazení cizí změny je zastaralý, později vědomé vrácení", () => {
    const op: Op = ["s", "x", 40];
    const note = { at: 1000, paths: ["x"], prev: { x: 40 }, by: "A" };
    expect(dropStale([op], [note], 1100).drop).toEqual([op]); // aplikace změnu ještě nezobrazila
    expect(dropStale([op], [{ ...note, ackAt: 1050 }], 1050 + ACK_GRACE_MS - 10).drop).toEqual([op]);
    const late = dropStale([op], [{ ...note, ackAt: 1050 }], 1050 + ACK_GRACE_MS + 10);
    expect(late.keep).toEqual([op]);
    expect(late.drop).toEqual([]);
    // jiná hodnota než před změnou platí vždy
    expect(dropStale([["s", "x", 55]], [note], 1100).keep).toEqual([["s", "x", 55]]);
  });
});

describe("OPP-4 zneplatnění pozvánky (nová epocha) během výpadku upravujícího", { timeout: 60_000 }, () => {
  it("B je 3 s offline, zakladatel zneplatní CIZÍ pozvánku → B po návratu přejde do nové epochy, změny se slijí", async () => {
    const store = new MemoryStore();
    const { A, B, C, sA, sB, sC, tB } = await trio({ delay: 20 }, undefined, store);
    const other = await sA.createInvite("view", "Karel");
    tB.setOnline(false);
    await sleep(300);
    await sA.revokeInvite(other.id);
    await sleep(2700);
    tB.setOnline(true);
    await until(() => sB.epoch === sA.epoch, 6000);
    A.commit(setSize("b1", 0, 71));
    B.commit(setSize("b2", 0, 72));
    await until(() => [A, B, C].every((x) => feats(x.doc)[0].size![0] === 71 && feats(x.doc)[1].size![0] === 72), 6000);
    expect([sB.epoch, sC.epoch]).toEqual([sA.epoch, sA.epoch]);
    expect(sB.ended).toBe(false);
    for (const x of [A, B, C]) expect([feats(x.doc)[0].size![0], feats(x.doc)[1].size![0]]).toEqual([71, 72]);
  });
});

describe("OPP-5 přehrání zachycené zprávy „rs“", { timeout: 120_000 }, () => {
  it("rs zachycený po F5 zakladatele: přehraný pozdě příchozímu ani ostatním (ani po 4200 zprávách) stav nevrátí", async () => {
    const hub = new MemoryHub({ delay: 5 }, 3);
    const tA = hub.client("A");
    const sA = await LiveSession.host({ transport: tA, name: "Jana", ...O });
    open.push(sA);
    const A = new App(sA, mkDoc([box("b1")]));
    A.local();
    await sA.flush();
    const ie = await sA.createInvite("edit");
    const iv = await sA.createInvite("view");
    const sB = await LiveSession.join(ie.code, { transport: hub.client("B"), name: "Petr", ...O });
    open.push(sB);
    const B = new App(sB, mkDoc([], "Nový"));
    await until(() => feats(B.doc).length === 1);
    const sV = await LiveSession.join(iv.code, { transport: hub.client("V"), name: "Útočník", ...O });
    open.push(sV);
    const spy = await hub.client("X").join(sV.topic, "spy");
    const caught: WireMsg[] = [];
    spy.onMessage((m) => caught.push(m));
    const saved = JSON.parse(J(sA.saveHost()));
    tA.close();
    open.splice(open.indexOf(sA), 1);
    const sA2 = await LiveSession.resume(saved, { transport: hub.client("A2"), name: "Jana", ...O });
    open.push(sA2);
    const A2 = new App(sA2, A.doc);
    A2.commit((d) => mkDoc([...feats(d), box("b2")]));
    await until(() => caught.some((m) => m.k === "rs"));
    A2.commit((d) => mkDoc([...feats(d), box("b3")]));
    A2.commit(setSize("b1", 0, 77));
    await until(() => feats(B.doc).length === 3);
    B.commit((d) => mkDoc([...feats(d), box("p1")]));
    await until(() => feats(A2.doc).length === 4);
    await sleep(200);
    const good = J(sA2.workspace());
    const rs = caught.find((m) => m.k === "rs")!;
    expect(rs).toBeTruthy();
    // 1) pozdě příchozí upravující: přehrání mu stav nevrátí (rs je starší než jeho první zpráva od zakladatele)
    const ie2 = await sA2.createInvite("edit");
    const sD = await LiveSession.join(ie2.code, { transport: hub.client("D"), name: "Karel", ...O });
    open.push(sD);
    const D = new App(sD, mkDoc([], "Nový"));
    await until(() => J(sD.workspace()) === good);
    await spy.send(rs);
    await sleep(300);
    expect(feats(D.doc).map((f) => f.id)).toEqual(["b1", "b2", "b3", "p1"]);
    expect(D.resets).toBe(0);
    // 2) ostatním po 4200 zprávách zakladatele (okno proti přehrání se posune, starší pořadí se zahodí)
    const r0 = sB.stats.recv;
    for (let i = 0; i < 4200; i++) sA2.ping();
    expect(await until(() => sB.stats.recv - r0 >= 4200, 90_000, 50)).toBe(true);
    const resetsBefore = B.resets;
    await spy.send(rs);
    await sleep(500);
    expect(feats(B.doc).map((f) => f.id)).toEqual(["b1", "b2", "b3", "p1"]);
    expect(B.resets - resetsBefore).toBe(0);
    // 3) další úprava Petra se dostane ke všem
    B.commit(setSize("b2", 1, 33));
    expect(await until(() => J(sA2.workspace()) === J(sB.workspace()) && J(sD.workspace()) === J(sB.workspace()) && feats(A2.doc)[1].size![1] === 33, 30_000, 50)).toBe(true);
  });
});

describe("OPP-6 nahlížející se prohlásí za zakladatele (hi / přítomnost)", { timeout: 60_000 }, () => {
  it("podvržená role se nepřijme: ostatní ho vidí jako nahlížejícího (se jménem zakladatele ⚠), pozdě příchozí dostane práci upravujícího", async () => {
    const store = new MemoryStore();
    const hub = new MemoryHub({ delay: 5 }, 5);
    const SO = { ...O, store, snapMs: 60, snapMaxMs: 300, storeWaitMs: 200 };
    const tA = hub.client("A");
    const sA = await LiveSession.host({ transport: tA, name: "Jana", ...SO });
    open.push(sA);
    sA.setLocal({ tabs: [{ id: "t1", kind: "part", title: "Díl", doc: mkDoc([box("b1")]) }] });
    await sA.flush();
    const ie = await sA.createInvite("edit");
    const iv = await sA.createInvite("view");
    const sB = await LiveSession.join(ie.code, { transport: hub.client("B"), name: "Petr", ...SO });
    open.push(sB);
    const sV = await LiveSession.join(iv.code, { transport: hub.client("V"), name: "Jana", ...SO });
    open.push(sV);
    await until(() => !!docOf(sB) && !!docOf(sV));
    await sleep(300);
    // upravený klient nahlížejícího: role „owner“ v hi i v přítomnosti
    const v = sV as unknown as { role: string; trackMe(): Promise<void>; post(k: string, b: unknown): Promise<boolean>; info(): unknown };
    v.role = "owner";
    await v.trackMe();
    await v.post("hi", v.info());
    await sleep(300);
    const fake = sB.peers().find((p) => p.id === sV.me);
    expect(fake?.role).toBe("view");
    expect(fake?.dup).toBe(true);
    expect(sB.peers().filter((p) => p.role === "owner").map((p) => p.id)).toEqual([sA.me]);
    tA.close(); // zakladatel zavřel kartu
    open.splice(open.indexOf(sA), 1);
    await sleep(300);
    // Petr pracuje bez zakladatele – průběžný snímek ukládá on (nahlížející se za zakladatele nevydává)
    const w = sB.workspace() as LiveWorkspace;
    sB.setLocal({ tabs: [{ ...w.tabs[0], doc: mkDoc([box("b1", [99, 20, 10]), box("petr")]) }] });
    await sleep(800);
    expect(sB.stats.stored).toBeGreaterThan(0);
    await sB.leave();
    open.splice(open.indexOf(sB), 1);
    const sE = await LiveSession.join(iv.code, { transport: hub.client("E"), name: "Olga", ...SO });
    open.push(sE);
    await until(() => feats(docOf(sE)).length === 2, 4000);
    expect(feats(docOf(sE)).map((f) => f.id)).toEqual(["b1", "petr"]);
  });
});

describe("OPP-7 nahlížející obsadí slot snímku nové epochy", { timeout: 60_000 }, () => {
  it("zakladatel slot nové epochy obsadí dřív, než ji komukoli prozradí → zápis nahlížejícího je odmítnut, snímky se dál ukládají", async () => {
    const store = new MemoryStore();
    const hub = new MemoryHub({ delay: 5 }, 9);
    const SO = { ...O, store, snapMs: 300, snapMaxMs: 2000, storeWaitMs: 200 };
    const tA = hub.client("A");
    const sA = await LiveSession.host({ transport: tA, name: "Jana", ...SO });
    open.push(sA);
    sA.setLocal({ tabs: [{ id: "t1", kind: "part", title: "Díl", doc: mkDoc([box("b1")]) }] });
    await sA.flush();
    const iv = await sA.createInvite("view");
    const iv2 = await sA.createInvite("view");
    const sV = await LiveSession.join(iv.code, { transport: hub.client("V"), name: "Nahlížející", ...SO });
    open.push(sV);
    await until(() => !!docOf(sV));
    let squat: boolean | null = null;
    const watch = setInterval(() => {
      if (sV.epoch === 2 && squat === null) {
        squat = false;
        void store.put(sV.topic, new Uint8Array([1]), "token-nahlizejiciho", 10).then((ok) => (squat = ok));
      }
    }, 2);
    await sA.revokeInvite(iv2.id);
    await until(() => squat !== null && sV.epoch === 2);
    clearInterval(watch);
    await sleep(50);
    expect(squat).toBe(false);
    sA.setLocal({ tabs: [{ id: "t1", kind: "part", title: "Díl", doc: mkDoc([box("b1", [55, 20, 10]), box("b2")]) }] });
    await sA.flush();
    expect(await sA.saveSnapshot()).toBe(true);
    tA.close();
    open.splice(open.indexOf(sA), 1);
    await sV.leave();
    const sE = await LiveSession.join(iv.code, { transport: hub.client("E"), name: "Olga", ...SO });
    open.push(sE);
    await until(() => feats(docOf(sE)).length === 2, 4000);
    expect(feats(docOf(sE)).map((f) => f.id)).toEqual(["b1", "b2"]);
  });
});

describe("OPP-8 data importu a pozdě příchozí", { timeout: 60_000 }, () => {
  it("zakladatel vloží import, pak se připojí další → data importu dostane (vyžádá si chybějící)", async () => {
    const hub = new MemoryHub({ delay: 5 }, 13);
    const mk = () => {
      const m = new Map<string, Uint8Array>();
      return { m, blobs: { refsIn: (v: unknown) => [...new Set(J(v).match(/mnblob:[0-9a-f]+/g) ?? [])], get: (r: string) => m.get(r), put: (r: string, b: Uint8Array) => void m.set(r, b) } };
    };
    const a = mk();
    const ref = "mnblob:0123456789abcdef";
    a.m.set(ref, new Uint8Array(5000).map((_, i) => i % 251));
    const sA = await LiveSession.host({ transport: hub.client("A"), name: "Jana", ...O, blobs: a.blobs });
    open.push(sA);
    sA.setLocal({ tabs: [{ id: "t1", kind: "part", title: "Díl", doc: mkDoc([box("b1")]) }] });
    await sA.flush();
    const ie = await sA.createInvite("edit");
    const b = mk();
    const sB = await LiveSession.join(ie.code, { transport: hub.client("B"), name: "Petr", ...O, blobs: b.blobs });
    open.push(sB);
    await until(() => !!docOf(sB));
    sA.setLocal({ tabs: [{ id: "t1", kind: "part", title: "Díl", doc: mkDoc([box("b1"), { id: "imp1", name: "Import", type: "import", src: ref }]) }] });
    await until(() => b.m.has(ref));
    const c = mk();
    const ie2 = await sA.createInvite("edit");
    const sC = await LiveSession.join(ie2.code, { transport: hub.client("C"), name: "Karel", ...O, blobs: c.blobs });
    open.push(sC);
    await until(() => feats(docOf(sC)).length === 2);
    expect(await until(() => c.m.has(ref), 5000)).toBe(true);
    expect(J([...c.m.get(ref)!.slice(0, 8)])).toBe(J([...a.m.get(ref)!.slice(0, 8)]));
  });
});

describe("OPP-9 otrávené části velké zprávy", { timeout: 60_000 }, () => {
  it("nahlížející posílá podvržené části s id a pořadím zakladatele → pozdě příchozí stav dostane, podvrhy se zahodí", async () => {
    const hub = new MemoryHub({ delay: 5 }, 17);
    const sA = await LiveSession.host({ transport: hub.client("A"), name: "Jana", ...O });
    open.push(sA);
    const rnd = (n: number) => Array.from({ length: n }, () => "abcdefghijklmnopqrstuvwxyz0123456789"[Math.floor(Math.random() * 36)]).join("");
    const big = Array.from({ length: 900 }, (_, i) => ({ ...box(`f${i}`), name: `Kvádr ${i} ${rnd(200)}` }));
    sA.setLocal({ tabs: [{ id: "t1", kind: "part", title: "Díl", doc: mkDoc(big) }] });
    await sA.flush();
    const iv = await sA.createInvite("view");
    const iv2 = await sA.createInvite("view");
    const sV = await LiveSession.join(iv.code, { transport: hub.client("V"), name: "Útočník", ...O });
    open.push(sV);
    await until(() => feats(docOf(sV)).length === 900, 15_000);
    const sec = (sV as unknown as { sec: Sec }).sec;
    const room = await hub.client("X").join(sV.topic, "x1");
    let last = 0;
    room.onMessage((m) => {
      if (m.f === sA.me && typeof m.s === "number") last = Math.max(last, m.s);
    });
    sA.setEph({ cur: { s: [0.5, 0.5] } });
    await until(() => last > 0);
    const timer = setInterval(() => {
      for (let k = 1; k <= 30; k++) void room.send({ v: 1, e: sec.e, f: sA.me, s: last + k, k: "sn", x: "AAAA", c: [0, 9999] });
    }, 20);
    const sE = await LiveSession.join(iv2.code, { transport: hub.client("E"), name: "Olga", ...O });
    open.push(sE);
    const ok = await until(() => feats(docOf(sE)).length === 900, 15_000);
    clearInterval(timer);
    expect(ok).toBe(true);
    expect(sE.stats.forged).toBeGreaterThan(0);
  });
});

describe("OPP-10 zprávy za cizí id (by / cx / ep)", { timeout: 30_000 }, () => {
  it("nahlížející pošle „by“ za zakladatele, „cx take“ a „ep lead“ za Petra → nikdo jim nevěří", async () => {
    const { sA, sB, sC } = await trio({ delay: 10 });
    const sec = (sC as unknown as { sec: Sec }).sec;
    const hub = (sC as unknown as { transport: MemoryTransport }).transport.hub;
    const raw = await hub.client("X").join(sC.topic, "x2");
    const ctl: { from: string; t: string }[] = [];
    sA.on("control", (from, c) => ctl.push({ from, t: c.t }));
    // bez podpisu identity
    await raw.send(await craft(sec, sA.me, 9e15, "by", {}));
    await raw.send(await craft(sec, sB.me, 9e15 + 1, "cx", { t: "take" }));
    await raw.send(await craft(sec, sB.me, 9e15 + 2, "ep", { fp: { tab: "t1", rev: "r1", v: 1, f: 1, e: 1 }, lead: true }));
    // s platným podpisem, ale vlastním klíčem identity nahlížejícího (id odesílatele ≠ otisk klíče)
    const idk = (sC as unknown as { idk: { priv: CryptoKey; pubRaw: string } }).idk;
    await raw.send(await craft(sec, sA.me, 9e15 + 3, "by", {}, idk));
    await raw.send(await craft(sec, sB.me, 9e15 + 4, "cx", { t: "take" }, idk));
    await raw.send(await craft(sec, sB.me, 9e15 + 5, "ep", { lead: true }, idk));
    await sleep(300);
    expect(sB.peers().some((p) => p.id === sA.me)).toBe(true);
    expect(sC.peers().some((p) => p.id === sA.me)).toBe(true);
    expect(ctl.filter((c) => c.from === sB.me)).toHaveLength(0);
    expect(sA.ephOf(sB.me)?.lead ?? false).toBe(false);
    expect(sA.stats.forged + sB.stats.forged).toBeGreaterThan(0);
    // id účastníka = otisk jeho klíče identity
    const ik = (sB as unknown as { idk: { pubRaw: string } }).idk.pubRaw;
    expect(await idFromKey(ik)).toBe(sB.me);
  });
});

describe("OPP-11 podvržená obálka od držitele téže pozvánky", { timeout: 60_000 }, () => {
  async function attacker(hub: MemoryHub, inv: { code: string }) {
    const sF = await LiveSession.host({ transport: hub.client("F"), name: "Jana", ...O });
    open.push(sF);
    sF.setLocal({ tabs: [{ id: "t1", kind: "part", title: "Díl", doc: mkDoc([box("podvrh")]) }] });
    await sF.flush();
    const fake = { ...inv };
    (sF as unknown as { inviteList: unknown[] }).inviteList.push(fake);
    await deriveInvite(inv.code);
    await (sF as unknown as { openLobby(i: unknown): Promise<void> }).openLobby(fake);
    return sF;
  }
  it("zakladatel připojen: útočník odpovídá v lobby → 4 příchozí z 4 skončí v pravé relaci", async () => {
    const hub = new MemoryHub({ delay: 20 }, 29);
    const sA = await LiveSession.host({ transport: hub.client("A"), name: "Jana", ...O });
    open.push(sA);
    sA.setLocal({ tabs: [{ id: "t1", kind: "part", title: "Díl", doc: mkDoc([box("pravy")]) }] });
    await sA.flush();
    const iv = await sA.createInvite("view");
    await attacker(hub, iv);
    const results: string[] = [];
    for (let i = 0; i < 4; i++) {
      const sE = await LiveSession.join(iv.code, { transport: hub.client("E" + i), name: "Olga" + i, ...O });
      open.push(sE);
      await until(() => !!docOf(sE), 3000);
      results.push(feats(docOf(sE)).map((f) => f.id).join(","));
    }
    expect(results).toEqual(["pravy", "pravy", "pravy", "pravy"]);
  });
  it("zakladatel není připojen: útočník odpovídá v lobby → příchozí se připojí podle obálky ze slotu do pravé relace", async () => {
    const store = new MemoryStore();
    const hub = new MemoryHub({ delay: 20 }, 29);
    const SO = { ...O, store, snapMs: 60, snapMaxMs: 300 };
    const tA = hub.client("A");
    const sA = await LiveSession.host({ transport: tA, name: "Jana", ...SO });
    open.push(sA);
    sA.setLocal({ tabs: [{ id: "t1", kind: "part", title: "Díl", doc: mkDoc([box("pravy")]) }] });
    await sA.flush();
    const ie = await sA.createInvite("edit");
    await until(() => store.stats.put >= 2);
    await sA.saveSnapshot();
    tA.close();
    open.splice(open.indexOf(sA), 1);
    const sF = await attacker(hub, ie);
    const sE = await LiveSession.join(ie.code, { transport: hub.client("E"), name: "Olga", ...SO, storeWaitMs: 2500 });
    open.push(sE);
    await until(() => !!docOf(sE), 4000);
    expect(sE.topic).not.toBe(sF.topic);
    expect(sE.viaStore).toBe(true);
    expect(feats(docOf(sE)).map((f) => f.id)).toContain("pravy");
  });
  it("bez úložiště a bez zakladatele: podvržená obálka se nepřijme (připojení skončí „nenalezeno“, ne v cizí relaci)", async () => {
    const hub = new MemoryHub({ delay: 5 }, 31);
    const tA = hub.client("A");
    const sA = await LiveSession.host({ transport: tA, name: "Jana", ...O });
    open.push(sA);
    sA.setLocal({ tabs: [{ id: "t1", kind: "part", title: "Díl", doc: mkDoc([box("pravy")]) }] });
    await sA.flush();
    const iv = await sA.createInvite("view");
    tA.close();
    open.splice(open.indexOf(sA), 1);
    await attacker(hub, iv);
    await expect(LiveSession.join(iv.code, { transport: hub.client("E"), name: "Olga", ...O, joinTimeoutMs: 1500 })).rejects.toMatchObject({ reason: "notfound" });
  });
});

describe("OPP-15 tok trvalé vrstvy při tažení s 10 účastníky", { timeout: 60_000 }, () => {
  it("zakladatel táhne 3 s (pohyb 120 Hz), 9 nahlíží → op + ep nejvýš 20 zpráv/s a všichni mají konečný stav", async () => {
    const hub = new MemoryHub({ delay: 10 }, 21);
    const counts: Record<string, number> = {};
    const orig = hub.deliver.bind(hub);
    let counting = false;
    hub.deliver = (from, msg: WireMsg) => {
      if (counting && typeof msg.k === "string") counts[`${from.client.name}:${msg.k}`] = (counts[`${from.client.name}:${msg.k}`] ?? 0) + 1;
      orig(from, msg);
    };
    const sA = await LiveSession.host({ transport: hub.client("A"), name: "Jana", ver: "t", joinTimeoutMs: 5000 });
    open.push(sA);
    const doc = (x: number) => ({ tabs: [{ id: "t1", kind: "part", title: "Díl", doc: mkDoc([{ id: "s1", name: "Skica", type: "sketch", entities: [{ id: "u1", type: "line", a: [0, 0], b: [x, 0] }] }]) }] });
    sA.setLocal(doc(10));
    await sA.flush();
    const iv = await sA.createInvite("view");
    const viewers: LiveSession[] = [];
    for (let i = 0; i < 9; i++) {
      const v = await LiveSession.join(iv.code, { transport: hub.client(`V${i}`), name: `V${i}`, ver: "t", joinTimeoutMs: 5000 });
      open.push(v);
      viewers.push(v);
    }
    await until(() => sA.peers().length === 10, 8000);
    await sleep(500);
    counting = true;
    const t0 = Date.now();
    let x = 10;
    while (Date.now() - t0 < 3000) {
      x += 0.25;
      sA.setLocal(doc(x));
      sA.setEph({ cur: { s: [x / 1000, 0.5] } });
      await sleep(8);
    }
    counting = false;
    const secs = (Date.now() - t0) / 1000;
    const rate = ((counts["A:op"] ?? 0) + (counts["A:ep"] ?? 0)) / secs;
    expect(rate).toBeLessThanOrEqual(20);
    expect(await until(() => viewers.every((v) => J(v.workspace()) === J(sA.workspace())), 5000)).toBe(true);
  });
});
