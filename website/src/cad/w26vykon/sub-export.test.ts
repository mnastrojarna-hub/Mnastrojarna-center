/** Vlna 26, B5: export jedné komponenty sestavy – rozbor příkazu, samostatný dokument, rozdělení paměti CLI. */
import { describe, expect, it } from "vitest";
import { parseOutLine } from "../agent-out";
import { partBudget } from "../cli/part-worker";
import type { AsmComponent } from "../types";
import { componentDoc } from "./sub-export";

const line = (...w: [string, boolean?][]) => parseOutLine(w.map((x) => x[0]), w.map((x) => !!x[1]));

describe("export podsestavy", () => {
  it("komponenta názvem v uvozovkách nebo pořadím; holé slovo zůstává názvem souboru", () => {
    expect(line(["export"], ["step"], ["podsestava"], ["Rám A", true])).toEqual({ kind: "export", format: "step", part: "Rám A" });
    expect(line(["export"], ["step"], ["component"], ["#3"], ["out"])).toEqual({ kind: "export", format: "step", part: "#3", name: "out" });
    expect(line(["exportieren"], ["stl"], ["komponente"], ["X", true], ["bez"], ["kontroly"])).toEqual({ kind: "export", format: "stl", part: "X", check: false });
    expect(line(["export"], ["step"], ["podsestava"])).toEqual({ kind: "export", format: "step", name: "podsestava" });
    expect(line(["export"], ["step"], ["podsestava"], ["leva"])).toEqual({ kind: "export", format: "step", name: "podsestava leva" });
  });
  it("podsestava je sestava, díl ze souboru díl s prvkem Import; zdroj se nemění", () => {
    const inner = { app: "mnastrojarna-cad" as const, version: 2 as const, name: "Uvnitř", material: "ocel", kind: "assembly" as const, features: [], components: [] };
    const c = { id: "a", name: "Rám", placement: { position: [10, 0, 0], rotation: [0, 0, 0] }, source: { kind: "asm", doc: inner } } as unknown as AsmComponent;
    const d = componentDoc(c);
    expect(d.kind).toBe("assembly");
    expect(d).not.toBe(inner);
    const f = componentDoc({ id: "b", name: "Čep", source: { kind: "file", fileName: "x.step", format: "step", data: "mnblob:x" } } as unknown as AsmComponent);
    expect(f.kind).toBe("part");
    expect(f.features[0]).toMatchObject({ type: "import", data: "mnblob:x" });
  });
  it("--max-mem určuje počet pomocných jader a jejich výměnu", () => {
    expect(partBudget(0, 8)).toEqual({ count: 3, recycle: 120 * 1048576 });
    expect(partBudget(1024, 8).count).toBe(1);
    expect(partBudget(1024, 8).recycle).toBeLessThan(partBudget(4096, 8).recycle);
    expect(partBudget(256, 8).recycle).toBeGreaterThan(0);
  });
});
