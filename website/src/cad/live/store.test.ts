// Vlna 24 kolo 5 (K13, L10 + PHP-NOUZE + omezení toku): průběžný šifrovaný snímek a obálky pozvánek ve slotech (paměťové
// úložiště – totéž rozhraní jako store.php), pozdě příchozí bez zakladatele, zakladatel po F5 převezme práci ostatních,
// nahlížející slot nepřepíše, zavření karty uprostřed operace, výpadek 30 s u upravujícího (oba upravují), tok prchavé
// vrstvy změřený s 10 lidmi.
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { setLiveKdfIterations } from "./crypto";
import { MemoryStore } from "./php";
import { LiveJoinError, LiveSession, slotToken } from "./session";
import { MemoryHub, type MemoryTransport, type WireMsg } from "./transport";

beforeAll(() => setLiveKdfIterations(2000));
afterAll(() => setLiveKdfIterations(null));

const box = (id: string, size = [40, 20, 10]) => ({ id, name: `Kvádr ${id}`, type: "box", size, position: [0, 0, 0], mode: "new" });
type W = { tabs: { id: string; kind: string; title: string; doc: { features: { id: string; size: number[] }[] } }[] };
const ws = (features: ReturnType<typeof box>[], name = "Díl") => ({ tabs: [{ id: "t1", kind: "part", title: name, doc: { app: "mnastrojarna-cad", version: 2, name, material: "ocel", features } }] });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(cond: () => boolean, ms = 10_000, step = 10) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error("čekání vypršelo");
    await sleep(step);
  }
  return Date.now() - t0;
}
const open: LiveSession[] = [];
afterEach(async () => {
  for (const s of open.splice(0)) if (!s.ended) await s.leave().catch(() => undefined);
});
const track = <T extends LiveSession>(s: T) => (open.push(s), s);
const docOf = (s: LiveSession) => (s.workspace() as W | undefined)?.tabs?.[0]?.doc;
const ids = (s: LiveSession) => docOf(s)?.features.map((f) => f.id) ?? [];
const sizeOf = (s: LiveSession, id: string) => docOf(s)?.features.find((f) => f.id === id)?.size;
const O = { ver: "t", flushMs: 5, snapMs: 60, snapMaxMs: 300 };
const host = (t: MemoryTransport, store: MemoryStore, name = "Jana") => LiveSession.host({ transport: t, name, store, ...O }).then(track);
const join = (t: MemoryTransport, code: string, name: string, store: MemoryStore, more: Record<string, unknown> = {}) => LiveSession.join(code, { transport: t, name, store, joinTimeoutMs: 4000, storeWaitMs: 200, ...O, ...more }).then(track);
/** „zavření karty“: spojení zmizí bez rozloučení (žádné „by“, žádné uložení) */
const kill = (s: LiveSession, t: MemoryTransport) => {
  t.close();
  open.splice(open.indexOf(s), 1);
};

describe("L10: průběžný snímek a obálky pozvánek ve slotech", () => {
  it("pozdě příchozí bez zakladatele: obálka i stav ze slotu; upravující pracuje dál a jeho práci uloží snímek pro dalšího", async () => {
    const hub = new MemoryHub({ delay: 5 });
    const store = new MemoryStore();
    const ta = hub.client("A");
    const A = await host(ta, store);
    A.setLocal(ws([box("b1"), box("b2")]));
    const ed = await A.createInvite("edit");
    const vw = await A.createInvite("view");
    A.setLocal(ws([box("b1", [61, 20, 10]), box("b2")]));
    await until(() => store.stats.put >= 3); // 2 obálky + snímek
    await A.saveSnapshot();
    kill(A, ta);
    // obálka ve slotu není čitelná bez kódu (šifra kek) – v úložišti žádné jméno, kód ani název dílu
    const dump = [...store.slots.values()].map((x) => new TextDecoder().decode(x.data)).join(" ");
    expect(dump).not.toContain("Jana");
    expect(dump).not.toContain(ed.code);
    expect(dump).not.toContain("Kvádr");
    const D = await join(hub.client("D"), ed.code, "Karel", store);
    expect(D.viaStore).toBe(true);
    await until(() => sizeOf(D, "b1")?.[0] === 61);
    D.setLocal(ws([box("b1", [61, 20, 10]), box("b2"), box("b3")]));
    await D.flush();
    await D.leave(); // ukládá snímek (je jediný upravující)
    const E = await join(hub.client("E"), vw.code, "Olga", store);
    await until(() => ids(E).join() === "b1,b2,b3");
    expect(E.role).toBe("view");
  });

  it("zakladatel po F5: průběžný snímek obsahuje všechny jeho změny → převezme ho i s prací upravujícího (bez „rs“, nic se nevrátí)", async () => {
    const hub = new MemoryHub({ delay: 5 });
    const store = new MemoryStore();
    const ta = hub.client("A");
    const A = await host(ta, store);
    A.setLocal(ws([box("b1")]));
    const ed = await A.createInvite("edit");
    const C = await join(hub.client("C"), ed.code, "Eva", store);
    await until(() => ids(C).join() === "b1");
    A.setLocal(ws([box("b1", [44, 20, 10])]));
    await until(() => sizeOf(C, "b1")?.[0] === 44);
    await A.flush();
    const saved = JSON.parse(JSON.stringify(A.saveHost()));
    kill(A, ta); // F5
    await until(() => C.peers().length === 1);
    // Eva mezitím pracuje (zakladatel není připojen → snímek ukládá ona)
    C.setLocal(ws([box("b1", [44, 20, 10]), box("e1")]));
    await until(() => C.stats.stored > 0);
    const A2 = track(await LiveSession.resume(saved, { transport: hub.client("A2"), name: "Jana", store, ...O }));
    expect(A2.restoredFromStore).toBe(true);
    expect(ids(A2).join()).toBe("b1,e1");
    expect(sizeOf(A2, "b1")?.[0]).toBe(44);
    // první změna zakladatele po F5 nic nevrací (žádné „rs“): Evina e1 zůstane u obou
    A2.setLocal(ws([box("b1", [45, 20, 10]), box("e1")]));
    await until(() => sizeOf(C, "b1")?.[0] === 45);
    expect(ids(C).join()).toBe("b1,e1");
  });

  it("nahlížející slot snímku nepřepíše (nemá klíč zápisu → ani token); zneplatněná pozvánka a vypršení jsou ve slotu i bez zakladatele", async () => {
    const hub = new MemoryHub({ delay: 5 });
    const store = new MemoryStore();
    const ta = hub.client("A");
    const A = await host(ta, store);
    A.setLocal(ws([box("b1")]));
    const vw = await A.createInvite("view");
    const vw2 = await A.createInvite("view");
    const B = await join(hub.client("B"), vw.code, "Petr", store);
    await until(() => ids(B).join() === "b1");
    await A.saveSnapshot();
    expect(await B.saveSnapshot()).toBe(false);
    const topic = A.topic;
    const forged = await slotToken("klic-nahlizejiciho", topic);
    expect(await store.put(topic, new Uint8Array([1, 2, 3]), forged, 10)).toBe(false);
    expect(store.stats.denied).toBe(1);
    const before = store.stats.put;
    await A.revokeInvite(vw2.id);
    await until(() => store.stats.put >= before + 3); // 2 obálky + snímek v novém tématu
    kill(A, ta);
    await expect(LiveSession.join(vw2.code, { transport: hub.client("X"), name: "X", store, joinTimeoutMs: 3000, ...O })).rejects.toMatchObject({ reason: "revoked" });
    // platná pozvánka dál funguje i bez zakladatele (nové klíče po zneplatnění jsou ve slotu)
    const D = await join(hub.client("D"), vw.code, "Karel", store);
    await until(() => ids(D).join() === "b1");
    expect(D.epoch).toBe(2);
  });
});

describe("L10: zavření uprostřed, dlouhý výpadek u upravujícího, tok prchavé vrstvy", () => {
  it("upravující zavře kartu uprostřed změny: ostatní mají stejný stav (dávka je celá, nebo vůbec); po návratu dostane celý stav", async () => {
    const hub = new MemoryHub({ delay: 30, jitter: 10 }, 7);
    const store = new MemoryStore();
    const A = await host(hub.client("A"), store);
    A.setLocal(ws([box("b1"), box("b2")]));
    const ed = await A.createInvite("edit");
    const vw = await A.createInvite("view");
    const B = await join(hub.client("B"), vw.code, "Petr", store);
    const tc = hub.client("C");
    const C = await join(tc, ed.code, "Eva", store);
    await until(() => ids(B).length === 2 && ids(C).length === 2);
    // Eva mění, a karta se zavře dřív, než změna odejde
    C.setLocal(ws([box("b1", [1, 2, 3]), box("b2"), box("c9")]));
    kill(C, tc);
    A.setLocal(ws([box("b1"), box("b2", [9, 9, 9])]));
    await until(() => sizeOf(B, "b2")?.[0] === 9);
    await sleep(200);
    expect(B.workspace()).toEqual(A.workspace());
    // Eva se vrátí (nová karta, tatáž pozvánka) → celý stav
    const C2 = await join(hub.client("C2"), ed.code, "Eva", store);
    await until(() => JSON.stringify(C2.workspace()) === JSON.stringify(A.workspace()));
  });

  it("zakladatel zavře kartu uprostřed odesílání velkého snímku příchozímu: neúplné části se nepoužijí; stav doplní upravující", { timeout: 30_000 }, async () => {
    const hub = new MemoryHub({ delay: 15 });
    const store = new MemoryStore();
    const ta = hub.client("A");
    const A = await host(ta, store);
    // velký dokument: snímek přes 96 kB → po částech
    const rnd = (n: number) => Array.from({ length: n }, () => "abcdefghijklmnopqrstuvwxyz0123456789"[Math.floor(Math.random() * 36)]).join("");
    const big = Array.from({ length: 900 }, (_, i) => ({ ...box(`f${i}`), name: `Kvádr ${i} ${rnd(200)}` }));
    A.setLocal(ws(big));
    const ed = await A.createInvite("edit");
    const vw = await A.createInvite("view");
    const C = await join(hub.client("C"), ed.code, "Eva", store);
    await until(() => ids(C).length === 900, 20_000);
    store.down = true; // bez úložiště: stav musí dát živý účastník
    let partial = 0;
    const tD = hub.client("D");
    const parts: number[] = [];
    const orig = hub.deliver.bind(hub);
    hub.deliver = (from, msg: WireMsg) => {
      if (from.client.name === "A" && Array.isArray(msg.c)) {
        parts.push((msg.c as number[])[0]);
        if (parts.length === 2) setTimeout(() => kill(A, ta), 0); // karta zakladatele se zavře po 2. části snímku
      }
      orig(from, msg);
    };
    const D = await join(tD, vw.code, "Karel", store, { storeWaitMs: 100 });
    D.on("workspace", (w) => {
      const n = (w as W).tabs?.[0]?.doc?.features?.length ?? 0;
      if (n !== 900) partial++;
    });
    await until(() => ids(D).length === 900, 20_000);
    expect(partial).toBe(0);
    expect(D.workspace()).toEqual(C.workspace());
    expect(parts.length).toBeGreaterThanOrEqual(2);
  });

  it("výpadek 30 s u upravujícího: oba upravují (různé prvky) → po obnovení slití bez ztráty, stav offline/obnovuji → online", { timeout: 90_000 }, async () => {
    const hub = new MemoryHub({ delay: 10 });
    const store = new MemoryStore();
    const A = await host(hub.client("A"), store);
    A.setLocal(ws([box("b1"), box("b2")]));
    const ed = await A.createInvite("edit");
    const tc = hub.client("C");
    const C = await join(tc, ed.code, "Eva", store);
    await until(() => ids(C).length === 2);
    const states: string[] = [];
    C.on("state", (s) => states.push(s));
    tc.setOnline(false);
    let fa = [box("b1"), box("b2")];
    let fc = [box("b1"), box("b2")];
    for (let i = 0; i < 6; i++) {
      fa = [{ ...fa[0], size: [100 + i, 20, 10] }, ...fa.slice(1), box(`a${i}`)];
      A.setLocal(ws(fa));
      fc = [fc[0], { ...fc[1], size: [40, 200 + i, 10] }, ...fc.slice(2), box(`c${i}`)];
      C.setLocal(ws(fc));
      await sleep(5000);
    }
    tc.setOnline(true);
    const ms = await until(() => JSON.stringify(C.workspace()) === JSON.stringify(A.workspace()), 15_000);
    expect(sizeOf(A, "b1")?.[0]).toBe(105); // Janina změna
    expect(sizeOf(A, "b2")?.[1]).toBe(205); // Evina změna z výpadku
    expect(ids(A).filter((x) => x.startsWith("a")).length).toBe(6);
    expect(ids(A).filter((x) => x.startsWith("c")).length).toBe(6);
    expect(states).toContain("connecting");
    expect(states[states.length - 1]).toBe("online");
    console.log(`# výpadek 30 s u upravujícího: slito ${ms} ms po obnovení (${ids(A).length} prvků)`);
  });

  it("ztracená PRVNÍ dávka účastníka, který přišel později (souběh Supabase + PHP ještě nezjištěn): dorovná se podle prchavé vrstvy", { timeout: 20_000 }, async () => {
    const hub = new MemoryHub({ delay: 5 });
    const store = new MemoryStore();
    const A = await host(hub.client("A"), store);
    A.setLocal(ws([box("b1")]));
    const ed = await A.createInvite("edit");
    const B = await join(hub.client("B"), ed.code, "Petr", store);
    await until(() => ids(B).join() === "b1");
    const F = await join(hub.client("F"), ed.code, "Robot", store);
    await until(() => ids(F).join() === "b1" && B.peers().length === 3);
    // první dávka Robota k Petrovi nedorazí (jen k Janě)
    let dropped = 0;
    const orig = hub.deliver.bind(hub);
    hub.deliver = (from, msg: WireMsg) => {
      if (from.client.name === "F" && msg.k === "op" && !dropped) {
        dropped++;
        const hidden = [...((hub as unknown as { rooms: Map<string, Set<{ client: { name: string }; left: boolean }>> }).rooms.get(from.topic) ?? [])].filter((r) => r.client.name === "B");
        for (const r of hidden) r.left = true;
        orig(from, msg);
        for (const r of hidden) r.left = false;
        return;
      }
      orig(from, msg);
    };
    F.setLocal(ws([box("b1", [66, 20, 10])]));
    await until(() => sizeOf(A, "b1")?.[0] === 66);
    expect(dropped).toBe(1);
    const ms = await until(() => sizeOf(B, "b1")?.[0] === 66, 10_000);
    expect(B.stats.gaps).toBeGreaterThan(0);
    console.log(`# ztracená první dávka nového účastníka dorovnána za ${ms} ms (udržovací prchavá zpráva po 2,5 s)`);
  });

  it("tok prchavé vrstvy změřený: 2 lidé ≤ 30/s, 10 lidí ≤ 6–7/s (rozhodnutí majitele 5–10/s)", { timeout: 30_000 }, async () => {
    const hub = new MemoryHub({ delay: 2 });
    const store = new MemoryStore();
    let ephs = 0;
    const orig = hub.deliver.bind(hub);
    hub.deliver = (from, msg: WireMsg) => {
      if (msg.k === "ep" && from.client.name === "A") ephs++;
      orig(from, msg);
    };
    const A = await host(hub.client("A"), store);
    A.setLocal(ws([box("b1")]));
    const vw = await A.createInvite("view");
    const measure = async () => {
      await sleep(400);
      ephs = 0;
      const t0 = Date.now();
      while (Date.now() - t0 < 2000) {
        A.setEph({ cur: { s: [Math.random(), Math.random()] } });
        await sleep(3);
      }
      return ephs / 2;
    };
    await join(hub.client("B1"), vw.code, "P1", store);
    await until(() => A.peers().length === 2);
    const two = await measure();
    for (let i = 2; i <= 9; i++) await join(hub.client(`B${i}`), vw.code, `P${i}`, store);
    await until(() => A.peers().length === 10);
    const ten = await measure();
    console.log(`# tok prchavé vrstvy: 2 lidé ${two}/s, 10 lidí ${ten}/s`);
    expect(two).toBeLessThanOrEqual(31);
    expect(two).toBeGreaterThanOrEqual(20);
    expect(ten).toBeLessThanOrEqual(7.5);
    expect(ten).toBeGreaterThanOrEqual(4.5);
    void LiveJoinError;
  });
});
