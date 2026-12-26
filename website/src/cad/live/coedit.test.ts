// Vlna 24 kolo 5 (K13, L4 + L11): společné úpravy na paměťovém přenosu – každý účastník má model aplikace (historie
// past / present / future jako cad-app.tsx, příjem přes applyWorkspace + rebaseHist jako use-live.ts):
//  – 200 náhodných operací od každého (vč. Zpět / Znovu) se zpožděním a ztrátami → stavy se shodnou (relace i aplikace),
//  – Zpět vrací jen moje kroky (kolegova změna, která přišla mezi tím, zůstane),
//  – totéž pole naráz: platí pozdější, první dostane zprávu „X změnil 20 → 22“ a Vrátit moji,
//  – smazání prvku, který druhý právě upravuje (zpráva + Vrátit na původní místo), jedna skica od dvou lidí.
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { CadDoc } from "../types";
import { setLiveKdfIterations } from "./crypto";
import { LiveSession, type LiveConflict } from "./session";
import { MemoryHub, type MemoryTransport } from "./transport";
import { applyWorkspace, buildWorkspace, isWorkspace, rebaseHist, type AppTab, type LiveWorkspace } from "./workspace";

beforeAll(() => setLiveKdfIterations(2000));
afterAll(() => setLiveKdfIterations(null));

type Feat = { id: string; name: string; type: string; size?: number[]; entities?: { id: string; kind: string; a?: number[] }[] };
const box = (id: string, size = [40, 20, 10]): Feat => ({ id, name: `Kvádr ${id}`, type: "box", size });
const mkDoc = (features: Feat[], name = "Díl") => ({ app: "mnastrojarna-cad", version: 2, name, material: "ocel", features }) as unknown as CadDoc;
const feats = (d: CadDoc) => (d as unknown as { features: Feat[] }).features;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(cond: () => boolean, ms = 15000, step = 15) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error("čekání vypršelo");
    await sleep(step);
  }
}

/** model aplikace (cad-app.tsx): jedna záložka, historie, jedno místo zápisu (`local`) a příjem rozdílu */
class App {
  hist: { past: CadDoc[]; present: CadDoc; future: CadDoc[] };
  tabs: AppTab[];
  ids = new Set<string>();
  first: boolean;
  conflicts: LiveConflict[] = [];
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
  private receive(w: unknown, info: { prev?: unknown }) {
    if (!isWorkspace(w)) return;
    const local = { tabs: this.tabs.map((t) => (t.id === "t1" ? { ...t, hist: this.hist } : t)), tabId: "t1", active: "t1", present: this.hist.present };
    const first = this.first;
    const r = applyWorkspace(local, w, this.ids, () => "x", !first && isWorkspace(info.prev) ? (info.prev as LiveWorkspace) : null);
    this.first = false;
    this.ids = r.ids;
    this.tabs = r.tabs;
    if (r.rebase) this.hist = rebaseHist(this.hist, r.rebase.prev, r.rebase.next);
    else if (r.present) this.hist = first ? { past: [], present: r.present, future: [] } : { ...this.hist, present: r.present };
    this.local(); // jako efekt cad-app nad hist.present
  }
  local() {
    if (!this.s.canWrite || (!this.s.isOwner && this.first)) return;
    this.tabs = this.tabs.map((t) => (t.id === "t1" ? { ...t, hist: this.hist } : t));
    this.s.setLocal(buildWorkspace(this.tabs, "t1", this.hist.present, this.ids));
  }
  commit(fn: (d: CadDoc) => CadDoc) {
    const next = fn(this.hist.present);
    if (next === this.hist.present) return;
    this.hist = { past: [...this.hist.past.slice(-80), this.hist.present], present: next, future: [] };
    this.local();
  }
  undo() {
    const h = this.hist;
    if (!h.past.length) return;
    this.hist = { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] };
    this.local();
  }
  redo() {
    const h = this.hist;
    if (!h.future.length) return;
    this.hist = { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) };
    this.local();
  }
  get doc() {
    return this.hist.present;
  }
}
const setSize = (id: string, i: number, v: number) => (d: CadDoc) => mkDoc(feats(d).map((f) => (f.id === id && f.size ? { ...f, size: f.size.map((x, k) => (k === i ? v : x)) } : f)), (d as { name: string }).name);
const docOf = (s: LiveSession) => (s.workspace() as LiveWorkspace | undefined)?.tabs?.find((t) => t.id === "t1")?.doc;

const open: LiveSession[] = [];
afterEach(async () => {
  for (const s of open.splice(0)) if (!s.ended) await s.leave().catch(() => undefined);
});
async function trio(net: ConstructorParameters<typeof MemoryHub>[0] = {}, start = mkDoc([box("b1"), box("b2"), box("b3")])) {
  const hub = new MemoryHub(net);
  const opt = (t: MemoryTransport, name: string) => ({ transport: t, name, ver: "t", flushMs: 5, joinTimeoutMs: 5000 });
  const sA = await LiveSession.host(opt(hub.client("A"), "Jana"));
  open.push(sA);
  const A = new App(sA, start);
  A.local();
  await sA.flush();
  const ie = await sA.createInvite("edit");
  const iv = await sA.createInvite("view");
  const sB = await LiveSession.join(ie.code, opt(hub.client("B"), "Petr"));
  open.push(sB);
  const B = new App(sB, mkDoc([], "Nový díl"));
  const sC = await LiveSession.join(iv.code, opt(hub.client("C"), "Eva"));
  open.push(sC);
  const C = new App(sC, mkDoc([], "Nový díl"));
  const n = feats(start).length;
  await until(() => feats(B.doc).length === n && feats(C.doc).length === n);
  await until(() => sA.peers().length === 3 && sB.peers().length === 3);
  return { hub, A, B, C, sA, sB, sC };
}
const same = (...apps: App[]) => {
  const j = JSON.stringify(apps[0].s.workspace());
  return apps.every((a) => JSON.stringify(a.s.workspace()) === j && JSON.stringify(a.doc) === JSON.stringify(docOf(a.s)));
};

describe("společné úpravy (L4, L11) – paměťový přenos s modelem aplikace", { timeout: 30_000 }, () => {
  it("L11: Zpět vrací jen moje kroky – kolegova změna, která přišla mezi tím, zůstane (u všech)", async () => {
    const { A, B, C } = await trio();
    A.commit(setSize("b1", 0, 61));
    await until(() => feats(B.doc)[0].size![0] === 61);
    B.commit(setSize("b2", 1, 31));
    await until(() => feats(A.doc)[1].size![1] === 31);
    // A: Ctrl+Z → vrátí se jen jeho b1 (61 → 40); b2 = 31 od Petra zůstane
    A.undo();
    await until(() => feats(B.doc)[0].size![0] === 40 && feats(C.doc)[0].size![0] === 40);
    await sleep(80);
    for (const x of [A, B, C]) {
      expect(feats(x.doc)[0].size![0]).toBe(40);
      expect(feats(x.doc)[1].size![1]).toBe(31);
    }
    // Znovu u A: 61 zpět, b2 pořád 31
    A.redo();
    await until(() => feats(B.doc)[0].size![0] === 61);
    expect(feats(B.doc)[1].size![1]).toBe(31);
    // B: Zpět vrátí jen jeho b2 (31 → 20), A-ovo 61 zůstane
    B.undo();
    await until(() => feats(A.doc)[1].size![1] === 20);
    await sleep(80);
    expect(feats(A.doc)[0].size![0]).toBe(61);
    expect(same(A, B, C)).toBe(true);
    // kolega přidá prvek, já Zpět svého kroku: prvek kolegy zůstane
    A.commit((d) => mkDoc([...feats(d), box("a4")]));
    await until(() => feats(B.doc).some((f) => f.id === "a4"));
    B.commit((d) => mkDoc([...feats(d), box("b5")]));
    await until(() => feats(A.doc).some((f) => f.id === "b5"));
    A.undo();
    await until(() => !feats(B.doc).some((f) => f.id === "a4"));
    await sleep(80);
    expect(feats(A.doc).map((f) => f.id)).toEqual(["b1", "b2", "b3", "b5"]);
    expect(same(A, B, C)).toBe(true);
  });

  it("L4: totéž pole naráz – platí pozdější, první dostane zprávu „X změnil 20 → 22“; Vrátit moji vrátí jeho hodnotu všem", async () => {
    const { A, B, C, sA } = await trio({ delay: 60 });
    // obě změny vzniknou dřív, než jedna dorazí k druhému (zpoždění 60 ms)
    A.commit(setSize("b1", 0, 20));
    await sleep(3);
    B.commit(setSize("b1", 0, 22));
    await until(() => A.conflicts.length > 0 || B.conflicts.length > 0);
    await sleep(250);
    expect(same(A, B, C)).toBe(true);
    expect(feats(A.doc)[0].size![0]).toBe(22);
    // zprávu má jen ten, jehož hodnota byla přepsána (A – starší razítko)
    expect(A.conflicts).toHaveLength(1);
    expect(B.conflicts).toHaveLength(0);
    const c = A.conflicts[0];
    expect(c).toMatchObject({ kind: "set", byName: "Petr", mine: 20, theirs: 22 });
    // Vrátit moji
    expect(sA.revertConflict(c.id)).toBe(true);
    await until(() => feats(B.doc)[0].size![0] === 20 && feats(C.doc)[0].size![0] === 20);
    expect(feats(A.doc)[0].size![0]).toBe(20);
    await sleep(150);
    expect(same(A, B, C)).toBe(true);
    // různá pole téhož prvku (i různé složky téhož rozměru) naráz → platí obojí, žádná zpráva
    const n0 = A.conflicts.length + B.conflicts.length;
    A.commit(setSize("b2", 0, 70));
    B.commit(setSize("b2", 2, 7));
    await until(() => feats(A.doc)[1].size![2] === 7 && feats(B.doc)[1].size![0] === 70);
    await sleep(150);
    expect(feats(C.doc)[1].size).toEqual([70, 20, 7]);
    expect(A.conflicts.length + B.conflicts.length).toBe(n0);
  });

  it("L4: moje změna téhož pole, kterou aplikace ještě neohlásila (efekt po vykreslení), když dorazí kolegova – neztratí se, platí pozdější", async () => {
    const { A, B, C } = await trio({ delay: 20 });
    // Jana zapíše X = 21; Petrův příkaz o chvilku později X = 22 – krok historie je zapsaný, ale efekt `local` ještě neběžel
    A.commit(setSize("b1", 0, 21));
    B.hist = { past: [...B.hist.past, B.hist.present], present: setSize("b1", 0, 22)(B.hist.present), future: [] };
    // Janina změna dorazí k Petrovi dřív než jeho efekt (příjem sám volá local – stejně jako by doběhl efekt cad-app)
    await until(() => feats(docOf(B.s) ?? mkDoc([]))[0]?.size?.[0] !== 40);
    B.local();
    await until(() => same(A, B, C) && feats(A.doc)[0].size![0] === 22, 5000);
    // Petrova hodnota je pozdější – platí u všech; Jana (přepsaná) dostane hlášení s Vrátit moji, Petr ne
    for (const x of [A, B, C]) expect(feats(x.doc)[0].size![0]).toBe(22);
    await until(() => A.conflicts.length > 0);
    expect(A.conflicts[0]).toMatchObject({ kind: "set", byName: "Petr", mine: 21, theirs: 22 });
    expect(B.conflicts).toHaveLength(0);
  });

  it("L4: zprávu o přepsání zruší moje pozdější změna téže položky (jiné pole zprávu nechá); kolega dostane zprávu o mé změně", async () => {
    const { A, B, C, sA, sB } = await trio({ delay: 30 });
    const gone: number[] = [];
    sA.on("conflictGone", (ids) => gone.push(...ids));
    A.commit((d) => setSize("b2", 1, 31)(setSize("b1", 0, 21)(d)));
    await until(() => feats(B.doc)[0].size![0] === 21 && feats(B.doc)[1].size![1] === 31);
    // Petr vědomě změní obě hodnoty Jany (do 30 s od její změny) → Jana má dvě zprávy
    B.commit((d) => setSize("b2", 1, 35)(setSize("b1", 0, 24)(d)));
    await until(() => sA.openConflicts().length === 2);
    expect(sA.openConflicts().map((c) => [c.mine, c.theirs])).toEqual([
      [21, 24],
      [31, 35],
    ]);
    // Jana pak sama nastaví X = 23 → zpráva k X neplatí (rozhodla novější změnou), zpráva k Y zůstane
    A.commit(setSize("b1", 0, 23));
    await until(() => feats(B.doc)[0].size![0] === 23 && feats(C.doc)[0].size![0] === 23);
    expect(sA.openConflicts().map((c) => [c.mine, c.theirs])).toEqual([[31, 35]]);
    expect(gone).toHaveLength(1);
    // Petr (jeho X = 24 přepsáno Janou do 30 s) dostane zprávu „Jana změnila X: 24 → 23“
    await until(() => sB.openConflicts().length === 1);
    expect(sB.openConflicts()[0]).toMatchObject({ kind: "set", byName: "Jana", mine: 24, theirs: 23 });
    await sleep(100);
    expect(same(A, B, C)).toBe(true);
  });

  it("L4: smazání prvku, který druhý právě upravuje → u něj zpráva; Vrátit ho vloží zpět na původní místo všem", async () => {
    const { A, B, C, sB } = await trio({ delay: 40 });
    B.commit(setSize("b2", 0, 99));
    await sleep(2);
    A.commit((d) => mkDoc(feats(d).filter((f) => f.id !== "b2")));
    await until(() => B.conflicts.some((c) => c.kind === "del"));
    await sleep(200);
    expect(same(A, B, C)).toBe(true);
    expect(feats(C.doc).map((f) => f.id)).toEqual(["b1", "b3"]);
    const c = B.conflicts.find((x) => x.kind === "del")!;
    expect(c).toMatchObject({ byName: "Jana", index: 1 });
    expect(sB.revertConflict(c.id)).toBe(true);
    await until(() => feats(A.doc).length === 3 && feats(C.doc).length === 3);
    await sleep(150);
    expect(feats(A.doc).map((f) => f.id)).toEqual(["b1", "b2", "b3"]);
    expect(feats(C.doc)[1].size).toEqual([99, 20, 10]);
    expect(same(A, B, C)).toBe(true);
  });

  it("L4: příkaz spočítaný ze stavu PŘED kolegovou změnou ji nevrátí – zastaralá hodnota se zahodí, aplikace změnu dostane zpět", async () => {
    const { A, B, C, sB } = await trio({ delay: 20 });
    const snap = B.doc; // příkaz u Petra si přečte dokument…
    A.commit(setSize("b1", 1, 31)); // …mezitím Jana změní šířku a změna k Petrovi dorazí
    await until(() => feats(B.doc)[0].size?.[1] === 31);
    // …příkaz dopočítá ze starého snímku (šířka 20) a zapíše celý dokument s novou výškou 12 (jako cad-app: krok historie)
    B.hist = { past: [...B.hist.past, B.hist.present], present: setSize("b1", 2, 12)(snap), future: [] };
    B.local();
    await until(() => feats(A.doc)[0].size?.[2] === 12 && same(A, B, C), 5000);
    expect(feats(A.doc)[0].size).toEqual([40, 31, 12]);
    expect(feats(B.doc)[0].size).toEqual([40, 31, 12]); // aplikace Petra dostala šířku Jany zpět
    expect(sB.stats.stale).toBeGreaterThan(0);
    expect(A.conflicts).toEqual([]); // nic se nepřepsalo – žádné hlášení
    // záměrně jiná hodnota ze starého snímku platí (pozdější), Jana dostane hlášení s Vrátit
    const snap2 = B.doc;
    A.commit(setSize("b1", 0, 41));
    await until(() => feats(B.doc)[0].size?.[0] === 41);
    B.hist = { past: [...B.hist.past, B.hist.present], present: setSize("b1", 0, 45)(snap2), future: [] };
    B.local();
    await until(() => feats(A.doc)[0].size?.[0] === 45 && same(A, B, C), 5000);
    expect(A.conflicts.some((c) => c.kind === "set" && c.mine === 41 && c.theirs === 45)).toBe(true);
    // Zpět u Petra vrátí jen jeho krok (45 → 41), šířka Jany zůstane
    B.undo();
    await until(() => feats(A.doc)[0].size?.[0] === 41 && same(A, B, C), 5000);
    expect(feats(C.doc)[0].size).toEqual([41, 31, 12]);
  });

  it("L4: odvozená data výkresu (razítko přepočtu, Chytré kóty) se přepisují bez hlášení, ruční kóta hlášení má", async () => {
    type Sheet = { id: string; basis: { rev: string; sig: string }; annotations: { id: string; type: string; auto?: string; value: number }[] };
    const sheet: Sheet = { id: "d1", basis: { rev: "r1", sig: "s1" }, annotations: [{ id: "a1", type: "dim", auto: "box", value: 1 }, { id: "a2", type: "dim", value: 5 }] };
    const start = { ...mkDoc([box("b1")]), drawings: [sheet] } as unknown as CadDoc;
    const { A, B, C } = await trio({ delay: 40 }, start);
    const recompute = (rev: string, auto: number, manual: number) => (d: CadDoc) => {
      const s0 = (d as unknown as { drawings: Sheet[] }).drawings[0];
      return { ...d, drawings: [{ ...s0, basis: { rev, sig: rev }, annotations: s0.annotations.map((a) => ({ ...a, value: a.auto ? auto : manual })) }] } as unknown as CadDoc;
    };
    A.commit(recompute("r2", 2, 6));
    await sleep(5);
    B.commit(recompute("r3", 3, 7)); // pozdější
    await until(() => same(A, B, C) && JSON.stringify(A.doc).includes('"r3"'), 5000);
    expect(A.conflicts.map((c) => String(c.path).split("\u001f").slice(-2).join("/"))).toEqual(["\u001ea2/value"]);
  });

  it("jedna skica od dvou lidí naráz: obě entity zůstanou, stejné pořadí u všech; vlastní Zpět vezme jen vlastní entitu", async () => {
    const sk: Feat = { id: "s1", name: "Skica 1", type: "sketch", entities: [{ id: "e1", kind: "line", a: [0, 0] }] };
    const { A, B, C } = await trio({ delay: 30 }, mkDoc([sk]));
    const addEnt = (id: string) => (d: CadDoc) => mkDoc(feats(d).map((f) => (f.id === "s1" ? { ...f, entities: [...f.entities!, { id, kind: "line", a: [1, 1] }] } : f)));
    A.commit(addEnt("eA"));
    B.commit(addEnt("eB"));
    await until(() => feats(C.doc)[0].entities!.length === 3 && feats(A.doc)[0].entities!.length === 3 && feats(B.doc)[0].entities!.length === 3);
    await sleep(150);
    expect(same(A, B, C)).toBe(true);
    B.undo();
    await until(() => feats(A.doc)[0].entities!.length === 2);
    await sleep(100);
    expect(feats(A.doc)[0].entities!.map((e) => e.id)).toEqual(["e1", "eA"]);
    expect(same(A, B, C)).toBe(true);
  });

  it("200 náhodných operací od každého (vč. Zpět/Znovu), zpoždění, rozptyl a 3 % ztrát → stavy relace i aplikace se shodnou", { timeout: 120_000 }, async () => {
    const { A, B, C, hub } = await trio({ delay: 25, jitter: 20, loss: 0.03 });
    let seed = Number(process.env.COEDIT_SEED ?? 99); // jiné semínko: COEDIT_SEED=7 npx vitest run …
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    let uidN = 0;
    const step = (app: App, who: string) => {
      const x = rnd();
      const fs = feats(app.doc);
      if (x < 0.3 && fs.length) {
        const f = fs[Math.floor(rnd() * fs.length)];
        if (f.size) app.commit(setSize(f.id, Math.floor(rnd() * 3), Math.round(rnd() * 100)));
      } else if (x < 0.45) app.commit((d) => mkDoc([...feats(d), box(`${who}${++uidN}`)]));
      else if (x < 0.55 && fs.length > 1) {
        const id = fs[Math.floor(rnd() * fs.length)].id;
        app.commit((d) => mkDoc(feats(d).filter((f) => f.id !== id)));
      } else if (x < 0.62 && fs.length > 1) app.commit((d) => mkDoc([...feats(d)].reverse()));
      else if (x < 0.72 && fs.length) {
        const id = fs[Math.floor(rnd() * fs.length)].id;
        app.commit((d) => mkDoc(feats(d).map((f) => (f.id === id ? { ...f, name: `${who}-${Math.floor(rnd() * 1000)}` } : f))));
      } else if (x < 0.88) app.undo();
      else app.redo();
    };
    for (let i = 0; i < 200; i++) {
      step(A, "a");
      step(B, "b");
      // nahlížející občas „zkusí“ změnu – nikam se nedostane
      if (i % 50 === 0) C.commit(setSize("b1", 0, 1));
      await sleep(Math.floor(rnd() * 12));
    }
    hub.net.loss = 0;
    await A.s.flush();
    await B.s.flush();
    // klid: stavy se dorovnají (díry → dorovnání, keepalive s pořadím poslední dávky)
    await until(() => JSON.stringify(A.s.workspace()) === JSON.stringify(B.s.workspace()) && JSON.stringify(C.s.workspace()) === JSON.stringify(A.s.workspace()), 30_000, 50).catch((e) => {
      const fA = feats(docOf(A.s)!), fB = feats(docOf(B.s)!), fC = feats(docOf(C.s)!);
      const ja = JSON.stringify(A.s.workspace()), jb = JSON.stringify(B.s.workspace()), jc = JSON.stringify(C.s.workspace());
      const at = (x: string, y: string) => { let i = 0; while (i < x.length && x[i] === y[i]) i++; return i < Math.max(x.length, y.length) ? `@${i}: ${x.slice(Math.max(0, i - 120), i + 80)}\n   vs ${y.slice(Math.max(0, i - 120), i + 80)}` : "same"; };
      console.log("DBG diff AB", at(ja, jb), "\nDBG diff AC", at(ja, jc));
      console.log("DBG stale", A.s.stats.stale, B.s.stats.stale, "\nA", JSON.stringify(fA.map((f) => [f.id, f.name, f.size])), "\nB", JSON.stringify(fB.map((f) => [f.id, f.name, f.size])), "\nC", JSON.stringify(fC.map((f) => [f.id, f.name, f.size])), "\nAapp", JSON.stringify(feats(A.doc).map((f) => [f.id, f.name, f.size])));
      throw e;
    });
    await sleep(200);
    await A.s.flush();
    await B.s.flush();
    await until(() => same(A, B), 15_000, 50);
    // nahlížející: relace = ostatní; jeho vlastní (neodeslané) pokusy zůstaly jen u něj
    expect(JSON.stringify(C.s.workspace())).toBe(JSON.stringify(A.s.workspace()));
    expect(JSON.stringify(A.doc)).toBe(JSON.stringify(docOf(A.s)));
    expect(JSON.stringify(B.doc)).toBe(JSON.stringify(docOf(B.s)));
    expect(feats(A.doc).length).toBeGreaterThan(0);
  });
});
