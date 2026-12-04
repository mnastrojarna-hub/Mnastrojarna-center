// Vlna 24 kolo 6 (sa) – VER4-live-L10 / REG4-3-3: příčina nestability store.test.ts „zakladatel zavře kartu uprostřed
// odesílání velkého snímku“ (3/12 pádů na čekání 20 s) a „zakladatel po F5“ (občas 5 s).
//  * Příchozí poslal žádost o stav („nd“) jen jednou při vstupu. Když zakladatel zmizel dřív, než odeslal POSLEDNÍ část
//    snímku, stav nepřišel nikdy (úložiště v testu nedostupné) – test prošel jen tehdy, když zakladatel stihl odeslat
//    všechny části dřív, než se jeho karta zavřela (souběh časovače 0 ms a podepisování částí).
//  * Odešlý účastník zůstal v seznamu z „hi“ (helloPeers) až 20 s a „živý“ 15 s – podle pořadí „hi“ × přítomnost; upravující
//    tak za zakladatele nezačal odpovídat ani ukládat snímek a `C.peers().length === 1` čekalo náhodně dlouho.
// Testy níže souběh vylučují: zakladatel zmizí deterministicky po 1. části (další se nedoručí) – dřív vždy pád.
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { setLiveKdfIterations } from "./crypto";
import { MemoryStore } from "./php";
import { LiveSession } from "./session";
import { MemoryHub, type MemoryTransport, type WireMsg } from "./transport";

beforeAll(() => setLiveKdfIterations(2000));
afterAll(() => setLiveKdfIterations(null));

const box = (id: string) => ({ id, name: `Kvádr ${id}`, type: "box", size: [40, 20, 10], position: [0, 0, 0], mode: "new" });
type W = { tabs: { doc: { features: { id: string }[] } }[] };
const ws = (features: ReturnType<typeof box>[]) => ({ tabs: [{ id: "t1", kind: "part", title: "Díl", doc: { app: "mnastrojarna-cad", version: 2, name: "Díl", material: "ocel", features } }] });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(cond: () => boolean, ms = 10_000) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error("čekání vypršelo");
    await sleep(10);
  }
  return Date.now() - t0;
}
const open: LiveSession[] = [];
afterEach(async () => {
  for (const s of open.splice(0)) if (!s.ended) await s.leave().catch(() => undefined);
});
const track = <T extends LiveSession>(s: T) => (open.push(s), s);
const ids = (s: LiveSession) => (s.workspace() as W | undefined)?.tabs?.[0]?.doc?.features.map((f) => f.id) ?? [];
const O = { ver: "t", flushMs: 5, snapMs: 60, snapMaxMs: 300 };
const kill = (s: LiveSession, t: MemoryTransport) => {
  t.close();
  open.splice(open.indexOf(s), 1);
};
// náhodný text (nekomprimovatelný) – snímek přes 96 kB jde po částech
const rnd = (n: number) => Array.from({ length: n }, () => "abcdefghijklmnopqrstuvwxyz0123456789"[Math.floor(Math.random() * 36)]).join("");

describe("REG4-3-3: zakladatel zmizí uprostřed snímku příchozímu – stav dodá upravující (bez souběhu)", () => {
  it("zakladatel zmizí po 1. části snímku (další části se nedoručí): příchozí znovu požádá, stav dá upravující; neúplné části se nepoužijí", { timeout: 30_000 }, async () => {
    const hub = new MemoryHub({ delay: 5 });
    const store = new MemoryStore();
    const ta = hub.client("A");
    const A = track(await LiveSession.host({ transport: ta, name: "Jana", store, ...O }));
    const big = Array.from({ length: 900 }, (_, i) => ({ ...box(`f${i}`), name: `Kvádr ${i} ${rnd(200)}` }));
    A.setLocal(ws(big));
    const ed = await A.createInvite("edit");
    const vw = await A.createInvite("view");
    const C = track(await LiveSession.join(ed.code, { transport: hub.client("C"), name: "Eva", store, joinTimeoutMs: 4000, storeWaitMs: 200, ...O }));
    await until(() => ids(C).length === 900, 20_000);
    store.down = true; // stav musí dát živý účastník
    // karta zakladatele se zavře hned po 1. části snímku – žádná další jeho zpráva se nedoručí (deterministicky)
    let dead = false;
    let parts = 0;
    const orig = hub.deliver.bind(hub);
    hub.deliver = (from, msg: WireMsg) => {
      if (from.client.name === "A") {
        if (dead) return;
        if (Array.isArray(msg.c)) {
          parts++;
          orig(from, msg);
          dead = true;
          kill(A, ta);
          return;
        }
      }
      orig(from, msg);
    };
    let partial = 0;
    const D = track(await LiveSession.join(vw.code, { transport: hub.client("D"), name: "Karel", store, joinTimeoutMs: 4000, storeWaitMs: 100, ...O }));
    D.on("workspace", (w) => {
      const n = (w as W).tabs?.[0]?.doc?.features?.length ?? 0;
      if (n !== 900) partial++;
    });
    const took = await until(() => ids(D).length === 900, 20_000);
    expect(parts).toBe(1);
    expect(partial).toBe(0);
    expect(D.workspace()).toEqual(C.workspace());
    // dorovnání do několika sekund (odchod zakladatele → nová žádost → snímek od upravujícího), ne až po 20 s
    expect(took).toBeLessThan(8000);
  });

  it("odešlý zakladatel zmizí ze seznamu hned s přítomností i tehdy, když jeho „hi“ přišlo až po ní; upravující převezme ukládání", { timeout: 20_000 }, async () => {
    const hub = new MemoryHub({ delay: 5 });
    const store = new MemoryStore();
    const ta = hub.client("A");
    const A = track(await LiveSession.host({ transport: ta, name: "Jana", store, ...O }));
    A.setLocal(ws([box("b1")]));
    const ed = await A.createInvite("edit");
    const C = track(await LiveSession.join(ed.code, { transport: hub.client("C"), name: "Eva", store, joinTimeoutMs: 4000, storeWaitMs: 200, ...O }));
    await until(() => ids(C).join() === "b1");
    // zprávy zakladatele zadržené „v síti“: jeho nové „hi“ (změna jména) dorazí až PO přítomnosti, která ohlásí jeho odchod
    // (deterministicky – dřív to záviselo na souběhu zpoždění zpráv × přítomnosti a test 18. běh z 20 padl)
    const held: WireMsg[] = [];
    const orig = hub.deliver.bind(hub);
    const fromA = { r: null as Parameters<typeof orig>[0] | null };
    hub.deliver = (from, msg: WireMsg) => {
      if (from.client.name === "A") {
        fromA.r = from;
        held.push(msg);
        return;
      }
      orig(from, msg);
    };
    A.setName("Jana N");
    await until(() => C.peers().some((p) => p.name === "Jana N") && held.length > 0); // jméno z přítomnosti, „hi“ zadrženo
    kill(A, ta);
    const gone = await until(() => C.peers().length === 1, 10_000);
    expect(gone).toBeLessThan(2000);
    // opožděné zprávy zavřené karty (mezi nimi „hi“) dorazí až teď – zakladatele do seznamu nevrátí
    for (const m of held.splice(0)) orig(fromA.r!, m);
    await sleep(300);
    expect(C.peers().map((p) => p.name)).toEqual(["Eva"]);
    C.setLocal(ws([box("b1"), box("e1")]));
    await until(() => C.stats.stored > 0, 10_000);
  });
});
