/**
 * Audit GW-01 (P0): sestava s víc než 400 různými díly. Dřív mezipaměť těles dílů v jádře byla LRU na 400 položek – každý
 * průchod sestavou (kontrola kolizí v každém kroku pohybu, obálka, složení) pak stavěl všechny díly znovu, halda WASM rostla
 * až ke stropu 4 GB a jádro spadlo. Teď rozpočet podle paměti, díly běžící operace chráněné a hlídání haldy.
 * Jen syntetická geometrie (kvádry různých rozměrů).
 */
import path from "node:path";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { interference } from "./asm-clash";
import { asmEnvelope, asmOpBegin, clearPartCache, partCacheStats, partEntry, setHeapProbe, setPartBudget } from "./asm-kernel";
import { clearance } from "./clearance-kernel";
import { isFatalKernelError } from "./kernel-errors";
import type { CadDoc } from "./types";
import "./ext/index";
import "./feat/index";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.resolve(__dirname, "../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
}, 60_000);

afterEach(() => {
  setHeapProbe(null);
  clearPartCache();
});

/** sestava `n` různých dílů (kvádry s různým rozměrem), rozmístěných do mřížky bez dotyku */
function asm(n: number, off = 0): CadDoc {
  const components = Array.from({ length: n }, (_, j) => j + off).map((i) => ({
    id: `c${i}`,
    name: `D${i}`,
    source: {
      kind: "part",
      doc: { app: "mnastrojarna-cad", version: 2, name: `D${i}`, kind: "part", material: "ocel", features: [{ id: "b", name: "K", type: "box", size: [10 + (i % 50) * 0.1, 10 + Math.floor(i / 50) * 0.1, 5], position: [0, 0, 0], centered: false, mode: "new" }] },
    },
    placement: { position: [(i % 70) * 30, Math.floor(i / 70) * 30, 0], rotation: [0, 0, 0] },
  }));
  return { app: "mnastrojarna-cad", version: 2, name: "S", kind: "assembly", material: "ocel", features: [], components } as unknown as CadDoc;
}

describe("GW-01 – mezipaměť dílů velké sestavy", () => {
  it("450 různých dílů: opakované kontroly kolizí (kroky pohybu) staví každý díl jen jednou", async () => {
    const doc = asm(450);
    for (let step = 0; step < 6; step++) {
      asmOpBegin();
      const res = await interference(doc);
      expect(res.length).toBe(0);
      expect(partCacheStats().builds).toBe(450);
    }
    expect(partCacheStats().evicted).toBe(0);
    expect(partCacheStats().entries).toBe(450);
  }, 240_000);

  it("pohyb 450 různých dílů s kolizemi: diskrétně (kolize v každém kroku) i spojitě (dráha mezi kroky) bez přestavby dílů", async () => {
    const doc = asm(450);
    const heap = () => { const oc = r.getOC() as unknown as { HEAPU8?: Uint8Array; wasmMemory?: { buffer: ArrayBuffer } }; return oc.HEAPU8?.length ?? oc.wasmMemory!.buffer.byteLength; };
    // komponenta c0 jede po ose X k sousedovi c1 (rozteč 30 mm, šířka 10 mm): 22 kroků po 1 mm, v krocích 21–22 se překrývají
    const at = (k: number) => ({ ...doc, components: doc.components!.map((c, i) => (i ? c : { ...c, placement: { position: [k, 0, 0], rotation: [0, 0, 0] } })) }) as CadDoc;
    let h2 = 0;
    for (let k = 1; k <= 22; k++) {
      asmOpBegin();
      const hits = await interference(at(k));
      expect(hits.length).toBe(k > 20 ? 1 : 0); // c0 [k, k+10] zajede do c1 [30, 40] od kroku 21
      asmOpBegin();
      const res = await clearance({ doc: at(k - 1), poses: [{ c0: { position: [k, 0, 0], rotation: [0, 0, 0] } }], sweep: [{ a: "c0", b: "c1", from: 0, to: 1, cutoff: 50 }] });
      expect(res.sweep?.[0]).toBeTruthy();
      if (k === 2) h2 = heap();
    }
    expect(partCacheStats().builds).toBe(450);
    expect(partCacheStats().evicted).toBe(0);
    expect(heap() - h2).toBeLessThan(64 * 1048576); // halda mezi krokem 2 a 22 neroste s počtem kroků
  }, 300_000);

  it("4 000 různých dílů: opakované průchody nestaví znovu a halda jádra mezi průchody neroste", async () => {
    const doc = asm(4000);
    const heap = () => { const oc = r.getOC() as unknown as { HEAPU8?: Uint8Array; wasmMemory?: { buffer: ArrayBuffer } }; return oc.HEAPU8?.length ?? oc.wasmMemory!.buffer.byteLength; };
    asmOpBegin();
    await asmEnvelope(doc);
    const h1 = heap();
    for (let pass = 0; pass < 3; pass++) {
      asmOpBegin();
      const env = await asmEnvelope(doc);
      expect(env.leaves).toBe(4000);
    }
    expect(partCacheStats().builds).toBe(4000);
    expect(partCacheStats().evicted).toBe(0);
    expect(heap() - h1).toBeLessThan(32 * 1048576);
  }, 600_000);

  it("malý rozpočet: díly běžící operace se nevyřadí, mezi operacemi se vyřazuje podle paměti (ne podle počtu)", async () => {
    const doc = asm(450);
    setPartBudget(4 * 1048576); // ~40 dílů
    asmOpBegin();
    await asmEnvelope(doc);
    await asmEnvelope(doc); // tatáž operace (např. všechny kroky pohybu) – nic se nestaví znovu
    expect(partCacheStats().builds).toBe(450);
    asmOpBegin();
    await asmEnvelope(asm(5)); // další operace: chráněné jsou jen její díly – mezipaměť se srovná do rozpočtu
    const st = partCacheStats();
    expect(st.bytes).toBeLessThanOrEqual(4 * 1048576);
    expect(st.evicted).toBeGreaterThan(300);
  }, 240_000);

  it("halda jádra blízko stropu: nejdřív se uvolní nepoužívané díly, pak srozumitelná chyba o paměti místo pádu", async () => {
    asmOpBegin();
    await asmEnvelope(asm(60));
    asmOpBegin();
    let heap = 3.4 * 1073741824;
    setHeapProbe(() => heap);
    await asmEnvelope(asm(10, 1000)); // jiné díly: první stavba uvolní 60 dílů minulé operace a zmenší rozpočet
    expect(partCacheStats().evicted).toBe(60);
    expect(partCacheStats().budget).toBeLessThan(1536 * 1048576);
    heap = 3.95 * 1073741824;
    asmOpBegin();
    await asmEnvelope(asm(10, 1000)); // nic nového se nestaví – projde
    let err: unknown = null;
    try {
      await asmEnvelope(asm(12, 1000)); // halda u stropu, vše v mezipaměti patří běžící operaci → chyba o paměti
    } catch (e) {
      err = e;
    }
    expect(String(err)).toMatch(/out of memory/);
    expect(isFatalKernelError(err)).toBe(true); // klient jádro spustí znovu s hláškou o nedostatku paměti
  }, 240_000);

  it("dlouhá stavba dílů pustí makroúlohy, když halda roste (jinak se mrtvé objekty OCCT neuklidí a halda dojde ke stropu)", async () => {
    let heap = 200 * 1048576;
    setHeapProbe(() => (heap += 100 * 1048576));
    let ticks = 0;
    const iv = setInterval(() => ticks++, 0);
    asmOpBegin();
    await asmEnvelope(asm(12, 3000)); // jediný požadavek
    clearInterval(iv);
    expect(ticks).toBeGreaterThanOrEqual(6);
  }, 60_000);

  it("souběžné požadavky na stejný díl postaví díl jednou", async () => {
    const src = asm(1, 5000).components![0].source;
    const b0 = partCacheStats().builds;
    const e = await Promise.all(Array.from({ length: 25 }, () => partEntry("stejny", src)));
    expect(partCacheStats().builds - b0).toBe(1);
    expect(new Set(e).size).toBe(1);
  });
});
