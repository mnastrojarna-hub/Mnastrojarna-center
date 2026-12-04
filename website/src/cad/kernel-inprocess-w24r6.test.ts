// Vlna 24 kolo 6 (sa) – RPL-G_06_11: ✗ run.memory 2048 MB v sadě ozubení (CLI, 5. soukolí). Příčina: in-process transport
// jádra (vlákno běhu CLI, `mncad serve`, testy) doručoval odpovědi v mikroúloze, takže se běh mezi požadavky nikdy nedostal
// k makroúloze – úklid FinalizationRegistry (replicad v něm maže objekty OCCT) neproběhl ani jednou a obaly i objekty OCCT
// všech operací zůstaly v paměti (halda JS 1,5 GB + WASM 0,8 GB). Odpověď se teď doručí v makroúloze jako postMessage workeru.
import path from "node:path";
import v8 from "node:v8";
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { makeKernelClient } from "./kernel-client";
import { inProcessTransport } from "./kernel-inprocess";
import type { CadDoc } from "./types";

const WASM = path.resolve(__dirname, "../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
v8.setFlagsFromString("--expose-gc");
const gc = vm.runInNewContext("gc") as () => void;
const box = (n: number): CadDoc => ({ app: "mnastrojarna-cad", version: 2, name: `Kvádr ${n}`, material: "ocel", features: [{ id: "b1", name: "Kvádr 1", type: "box", size: [10 + n, 20, 30], position: [0, 0, 0], mode: "new" } as CadDoc["features"][number]] });

describe("RPL-G_06_11: in-process jádro – úklid FinalizationRegistry mezi požadavky", () => {
  it("objekt zahozený před požadavky je uklizen nejpozději po dvou odpovědích jádra (dřív nikdy během běhu)", { timeout: 120_000 }, async () => {
    const kernel = makeKernelClient(inProcessTransport({ locateFile: (f) => (f.endsWith(".wasm") ? WASM : f) }));
    await kernel.init();
    await kernel.build(box(0)); // zahřátí (načtení OCCT má vlastní makroúlohy)
    let freed = 0;
    const reg = new FinalizationRegistry<number>(() => void freed++);
    // objekt vznikne a zahodí se ve vlastní funkci (registr rámce testu by ho jinak držel naživu)
    const drop = () => void reg.register({ data: new Array(1000).fill(1) }, 1);
    drop();
    gc();
    // jen požadavky jádra – žádný vlastní časovač: úklid se musí dostat na řadu mezi odpověďmi
    for (let i = 1; i <= 3; i++) await kernel.build(box(i));
    expect(freed).toBe(1);
  });

  it("pořadí zpráv jádra (průběh → výsledek) a výsledky se doručením v makroúloze nemění", { timeout: 120_000 }, async () => {
    const kernel = makeKernelClient(inProcessTransport({ locateFile: (f) => (f.endsWith(".wasm") ? WASM : f) }));
    await kernel.init();
    const rs = await Promise.all([1, 2, 3].map((n) => kernel.build(box(n))));
    expect(rs.map((r) => Math.round((r as { metrics: { volume: number } }).metrics.volume))).toEqual([11 * 600, 12 * 600, 13 * 600]);
  });
});
