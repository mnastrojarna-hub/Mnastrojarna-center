/**
 * Vlna 25 kolo 19, stopa step – N19-02: vyčerpaná paměť jádra se hlásí jako paměť (ne „Unsupported topology type“ ani obecný
 * pád) s velikostí haldy a postupem; kontrola STEP velké syntetické sestavy (stovky těles) projde se sníženou špičkou paměti
 * (míry modelu → uvolnit model → teprve pak načíst soubor).
 */
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { fatalKernelText, isOutOfMemory } from "../kernel-errors";
import { isKernelMemoryExhausted, kernelMemoryText, memoryFailure, NEAR_LIMIT_MB } from "./kernel-memory";
import { realHost } from "../w22/real-host";
import type { EngineHost } from "../engine/host";
import { emptyDoc, type CadDoc, type Feature } from "../types";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

describe("N19-02: paměť jádra, ne topologie", () => {
  it("průvodní hlášky pádu při plné haldě = paměť; při malé haldě ne; zpráva o paměti vždy", () => {
    expect(isKernelMemoryExhausted("RuntimeError: table index is out of bounds", 4083)).toBe(true);
    expect(isKernelMemoryExhausted("Error: Unsupported topology type: undefined", 4083)).toBe(true);
    expect(isKernelMemoryExhausted("Error: Unsupported topology type: undefined", 900)).toBe(false);
    expect(isKernelMemoryExhausted("RuntimeError: table index is out of bounds", NEAR_LIMIT_MB - 1)).toBe(false);
    expect(isKernelMemoryExhausted("Cannot enlarge memory arrays", 300)).toBe(true);
    expect(isKernelMemoryExhausted("Error: BRep_API: command not done", 4090)).toBe(false);
  });

  it("text: halda, strop, „nejde o vadu topologie“, export po podsestavách; rozpozná ho isOutOfMemory i fatalKernelText", () => {
    const t = kernelMemoryText("RuntimeError: table index is out of bounds", 4083.4);
    expect(t).toMatch(/^out of memory – jádru CAD došla paměť \(halda 4083 MB z 4096 MB\); nejde o vadu topologie modelu\. Exportujte po podsestavách nebo dílech/);
    expect(isOutOfMemory(t)).toBe(true);
    expect(fatalKernelText(t)).toMatch(/^jádru CAD došla paměť \(halda 4083 MB/);
    expect(fatalKernelText(t)).not.toMatch(/Unsupported topology/);
  });

  it("memoryFailure: obecná chyba operace zůstane běžnou chybou, paměť = pád s pravdivým textem, text se nezdvojí", () => {
    expect(memoryFailure(new Error("Unsupported topology type: undefined"), 1200)).toBeNull();
    const f = memoryFailure(new Error("Unsupported topology type: undefined"), 4083);
    expect(f?.fatal).toBe(true);
    expect(f?.message).toMatch(/^out of memory – jádru CAD došla paměť \(halda 4083 MB/);
    expect(memoryFailure(new Error(f!.message), 4083)?.message).toBe(f!.message);
  });

  it("STEP syntetické sestavy s 300 tělesy: export a zpětná kontrola projdou (těles 300, platné, objem sedí)", async () => {
    const k = host().kernel as unknown as {
      exportFile: (d: CadDoc, f: "step") => Promise<ArrayBuffer>;
      exportStats: (d: CadDoc, b: Uint8Array, f: "step") => Promise<{ model: { solids: number; volume: number }; file: { solids: number; volume: number; valid: boolean | null } }>;
    };
    const part: CadDoc = { ...emptyDoc("Kostka"), kind: "part", features: [{ id: "k1", name: "K", type: "box", size: [8, 8, 8], position: [0, 0, 0], centered: false, mode: "new" } as Feature] };
    const asm: CadDoc = {
      ...emptyDoc("Velká sestava"),
      kind: "assembly",
      features: [],
      components: Array.from({ length: 300 }, (_, i) => ({ id: `c${i}`, name: `Kostka ${i + 1}`, source: { kind: "part" as const, doc: part }, placement: { position: [(i % 20) * 10, Math.floor(i / 20) * 10, 0] as [number, number, number], rotation: [0, 0, 0] as [number, number, number] } })),
    };
    const bytes = new Uint8Array(await k.exportFile(asm, "step"));
    const st = await k.exportStats(asm, bytes, "step");
    expect(st.model.solids).toBe(300);
    expect(st.file.solids).toBe(300);
    expect(st.file.valid).toBe(true);
    expect(Math.abs(st.file.volume - st.model.volume) / st.model.volume).toBeLessThan(1e-6);
  }, 300_000);
});
