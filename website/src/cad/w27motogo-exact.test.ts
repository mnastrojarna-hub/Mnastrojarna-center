/** MG27-02: přesná kontrola velké sestavy, rady odpovídající stavu. MG27-01: běh v relaci s mnoha dokumenty. */
import { describe, expect, it } from "vitest";
import { MemoryWorkspace } from "./engine/memory-workspace";
import { fastOnlyParts } from "./w25pravda19/exact-scope";
import type { RunReport } from "./engine/protocol-types";
import { runReal, texts } from "./w26drobnosti/real-run";
import { emptyDoc, type CadDoc } from "./types";

const plate = (name: string, s: number): CadDoc => ({ ...emptyDoc(name), features: [{ id: `f${s}`, name: "Kvádr", type: "box", size: [s, 5, 5], position: [0, 0, 0], centered: false, mode: "new" }] }) as CadDoc;

describe("MG27-02 přesná kontrola STEP", () => {
  it("sestava nad 5 000 ploch: výslovná kontrola přesně step ověří soubor po tělesech, neradí totéž ani přísný režim", async () => {
    const n = 850; // 850 kvádrů = 5 100 ploch
    const d = { ...emptyDoc("Pole"), kind: "assembly", components: Array.from({ length: n }, (_, i) => ({ id: `c${i}`, name: `D${i % 5}`, source: { kind: "part", doc: plate(`D${i % 5}`, 5 + (i % 5)) }, placement: { position: [(i % 40) * 12, Math.floor(i / 40) * 8, 0], rotation: [0, 0, 0] } })) } as unknown as CadDoc;
    const ws = new MemoryWorkspace();
    await ws.openInTab(d, { origin: "open" });
    const t = texts(await runReal("kontrola sestava přesně step", {}, ws)).join("\n");
    expect(t).toMatch(/kontrola STEP: soubor znovu načten jádrem.*věrná kopie modelu/);
    expect(t).not.toMatch(/PŘESNĚ NEOVĚŘENO|přísný režim ji zkontroluje/);
  }, 300_000);

  it("rada „nad 400 ploch“ jen u dílu, který jich tolik má", () => {
    const r = (faces?: number) => ({ files: [{ name: "a.step", format: "step" }], docs: [{ ref: "A", name: "A", kind: "part", valid: true, validCheck: "fast", faces }] }) as unknown as RunReport;
    expect(fastOnlyParts(r(8))).toEqual([]);
    expect(fastOnlyParts(r(401))).toEqual(["A"]);
    expect(fastOnlyParts(r())).toEqual(["A"]);
  });
});

describe("MG27-01 dlouhá relace", () => {
  it("řádky nad jedním dílem nezdražují s počtem otevřených dokumentů (poměr 150 : 1)", async () => {
    const step = async (docs: number): Promise<number> => {
      const ws = new MemoryWorkspace();
      for (let i = 0; i < docs; i++) await ws.openInTab(plate(`D${i}`, 20 + i), { origin: "open" });
      await runReal('nový díl "Zahřátí"\nkvádr 11 12 13', {}, ws);
      let best = Infinity;
      // nejlepší ze tří běhů – vedlejší zátěž stroje čas jen přidává
      for (let k = 0; k < 3; k++) {
        const t0 = performance.now();
        await runReal(`nový díl "N${k}"\nkvádr ${50 + k} 40 10\ndíra 6 skrz v 10 10\ndíra 6 skrz v 30 10\nstav\nkontrola`, {}, ws);
        best = Math.min(best, performance.now() - t0);
      }
      return best;
    };
    const one = await step(1);
    const many = await step(150);
    process.stderr.write(`MG27-01: 1 dokument ${one.toFixed(0)} ms, 150 dokumentů ${many.toFixed(0)} ms, poměr ${(many / one).toFixed(2)}\n`);
    expect(many / one).toBeLessThan(5);
  }, 300_000);
});
