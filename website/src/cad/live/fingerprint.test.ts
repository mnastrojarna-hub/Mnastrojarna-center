// OTISK (K13): otisk geometrie po operaci – nesoulad u téhož modelu → ⚠ oběma; přes relaci (prchavá vrstva).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setLiveKdfIterations } from "./crypto";
import { fpDiffers, fpMismatches, makeFp } from "./fingerprint";
import { LiveSession } from "./session";
import { MemoryHub } from "./transport";

beforeAll(() => setLiveKdfIterations(2000));
afterAll(() => setLiveKdfIterations(null));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(cond: () => boolean, ms = 5000) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error("čekání vypršelo");
    await sleep(10);
  }
}

describe("OTISK geometrie", () => {
  it("týž model: shoda / nesoulad (objem, plochy, hrany); jiná revize nebo záložka se nesrovnává", () => {
    const a = makeFp("t1", "r·abc123", { volume: 8000.000001, faces: 6, edges: 12 })!;
    expect(a.v).toBe(8000);
    expect(fpDiffers(a, { ...a })).toBe(false);
    expect(fpDiffers(a, { ...a, v: 8000.001 })).toBe(false); // šum výpočtu v 7. číslici
    expect(fpDiffers(a, { ...a, v: 8008 })).toBe(true);
    expect(fpDiffers(a, { ...a, f: 7 })).toBe(true);
    expect(fpDiffers(a, { ...a, e: 13 })).toBe(true);
    expect(fpDiffers(a, { ...a, rev: "r·zzzzzz", v: 1 })).toBe(false);
    expect(fpDiffers(a, { ...a, tab: "t2", v: 1 })).toBe(false);
    expect(makeFp("t1", "r·x", null)).toBeNull();
    expect(makeFp("t1", "r·x", { volume: NaN, faces: 0, edges: 0 })).toBeNull();
    const peers = [
      { id: "me", name: "Já", me: true, eph: { fp: { ...a, v: 1 } } },
      { id: "b", name: "Petr", eph: { fp: { ...a, f: 9 } } },
      { id: "c", name: "Eva", eph: { fp: a } },
      { id: "d", name: "Olga", eph: { fp: "nesmysl" } },
      { id: "e", name: "Karel", eph: {} },
    ];
    expect(fpMismatches(a, peers).map((m) => m.name)).toEqual(["Petr"]);
    expect(fpMismatches(null, peers)).toEqual([]);
  });

  it("přes živou relaci: oba vidí nesoulad toho druhého (⚠ oběma), po shodě zmizí", async () => {
    const hub = new MemoryHub({ delay: 5 });
    const A = await LiveSession.host({ transport: hub.client("A"), name: "Jana", ver: "t", flushMs: 5 });
    A.setLocal({ tabs: [] });
    const ed = await A.createInvite("edit");
    const B = await LiveSession.join(ed.code, { transport: hub.client("B"), name: "Petr", ver: "t", flushMs: 5 });
    await until(() => A.peers().length === 2 && B.peers().length === 2);
    const fa = makeFp("t1", "r·aaaaaa", { volume: 1000, faces: 6, edges: 12 });
    const fb = makeFp("t1", "r·aaaaaa", { volume: 1010, faces: 6, edges: 12 });
    A.setEph({ fp: fa });
    B.setEph({ fp: fb });
    await until(() => fpMismatches(fa, A.peers()).length === 1 && fpMismatches(fb, B.peers()).length === 1);
    expect(fpMismatches(fa, A.peers())[0].name).toBe("Petr");
    expect(fpMismatches(fb, B.peers())[0].name).toBe("Jana");
    B.setEph({ fp: fa });
    await until(() => fpMismatches(fa, A.peers()).length === 0);
    await B.leave();
    await A.end();
  });
});
