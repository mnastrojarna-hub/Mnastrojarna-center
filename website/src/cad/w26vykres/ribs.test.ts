/** Vlna 26 (A1): žebro se v podélném řezu nešrafuje a od tělesa ho dělí hrana; hodnocení šrafované žebro najde. */
import { describe, expect, it } from "vitest";
import { chainLoop, withoutRibs } from "./ribs";
import { testKit } from "./testkit";
import { hatchLines, hatchedWhole } from "./norm";
import { readPdfPages } from "../drawing-readback";
import type { Vec2 } from "../types";

const PART = ['nový díl "Úhelník"', "skica XZ: čára 0 0 80 0 80 10 10 10 10 60 0 60 uzavřít", "vysunout 50 symetricky", 'skica XZ název "Žeb": čára 10 40 50 10', "prvek rib sketchId=$last thickness=6 direction=normal flip=false", "díra 8 skrz v 65 0 10", "materiál 1.0570", "výkres auto"];

describe("w26 žebro v podélném řezu", () => {
  it("bez šraf uvnitř žebra, těleso šrafované, hrana mezi nimi; hlavní pohled ukazuje žebro shora", async () => {
    const x = await (await testKit())([...PART, "výkres hodnocení", "výkres export pdf"]);
    expect(x.errors.map((e) => e.text)).toEqual([]);
    const s = x.doc.drawings![0];
    expect((s.options as { views: Record<string, boolean> }).views).toMatchObject({ front: true, top: true }); // ne zespodu
    expect(x.txt).not.toMatch(/šrafovan/);
    const pdf = [...x.files.entries()].find(([n]) => n.endsWith(".pdf"))![1];
    const page = (await readPdfPages(pdf.data))[0];
    const h = hatchLines(page);
    expect(h.length).toBeGreaterThan(20);
    // žebro: trojúhelník (10; 10) (50; 10) (10; 40) mm – roh úhelníku z krajních bodů šraf řezu
    const pts = h.flat();
    const x0 = Math.min(...pts.map((q) => q[0]));
    const y1 = Math.max(...pts.map((q) => q[1]));
    const at = (u: number, v: number): Vec2 => [x0 + u, y1 - v];
    expect(hatchedWhole(page, [{ name: "žebro", polys: [[at(10, 10), at(50, 10), at(10, 40)]] }])).toEqual([]);
    expect(hatchedWhole(page, [{ name: "stojina", polys: [[at(0, 10), at(10, 10), at(10, 60), at(0, 60)]] }])).toEqual(["stojina"]);
  }, 200_000);
  it("dokument bez žeber a řetězení hran", () => {
    expect(withoutRibs({ features: [{ type: "box" }] } as never)).toBeNull();
    expect(withoutRibs({ features: [{ type: "rib", thickness: 4 }] } as never)?.features[0].suppressed).toBe(true);
    expect(chainLoop([[[0, 0], [1, 0]], [[1, 1], [0, 0]], [[1, 0], [1, 1]]]).length).toBe(4);
  });
});
