import { describe, expect, it } from "vitest";
import { briefFacts } from "../w25a21/brief-facts";
import { briefBores, briefDerived, stackLengths } from "./brief-derived";
import { outerThread } from "./outer-thread";
import { readBrief } from "./brief-read";
import type { Feature } from "../types";

describe("údaje, které plynou jen ze zadání (AG28-02)", () => {
  it("rovné části plechu a dno kapsy", () => {
    expect(briefDerived(["Plechový úhelník 60 × 40, šířka 50, tloušťka 2, vnitřní poloměr ohybu 2."])).toEqual(expect.arrayContaining([56, 36]));
    expect(briefDerived(["Winkelblech 80 × 50, Breite 40, Dicke 3, Biegeradius 3"])).toEqual(expect.arrayContaining([74, 44]));
    expect(briefDerived(["Deska 150 × 100 × 12, uprostřed kapsa 60 × 40 hloubka 5"])).toContain(7);
    expect(briefDerived(["Deska 60 × 40 × 2"])).toEqual([]);
  });
  it("vnitřní průměr trubky", () => {
    expect(briefBores("trubka ø50/ø40 delka 100")).toEqual([40]);
    expect(briefBores("pouzdro vnejsi ø40, vnitrni ø25")).toEqual([25]);
    expect(briefBores("priruba ø160, 6x ø11 na ø120")).toEqual([]);
  });
  it("vnější závit hřídele není díra; špatná délka je neshoda", () => {
    const h = briefFacts(["Hřídel Ø24 × 30, závit M24 délka 20"]).holes[0];
    const f = (over: object) => [{ id: "t", type: "thread", name: "Závit", designation: "M24", length: 20, modeled: false, ...over }] as unknown as Feature[];
    expect(outerThread(h, f({}))).toEqual([]);
    expect(outerThread({ ...h, depth: 20 }, f({ length: 18 }))).toHaveLength(1);
    expect(outerThread(h, f({ internal: true }))).toBeNull();
    expect(outerThread(h, f({ designation: "M20" }))).toBeNull();
    expect(outerThread({ ...h, pos: [[1, 2]] }, f({}))).toBeNull();
  });
  it("počty a prvky, které čtečka zadání četla špatně", () => {
    expect(briefFacts(["Four M8 holes 15 mm from the edges"]).holes[0].n).toBe(4);
    expect(briefFacts(["4× M10 rozteč 120 × 70"]).holes[0].pcr).toBeUndefined();
    expect(briefFacts(["one hole Ø20 through in the middle, 2x M8 depth 16 at 10,25 and 70,25"]).holes).toHaveLength(2);
    expect([...briefFacts(["Break edges 0.5, corners R5"]).kinds].sort()).toEqual(["chamfer", "fillet"]);
    expect(briefFacts(["Materiál S235, sražení hran 1 mm"]).toks.map((t) => t.v)).toEqual([1]);
  });
  it("jedna díra uprostřed a dva závity", () => {
    const r = readBrief("Block 80 x 50 x 30, material C45, one hole Ø20 H7 through in the middle, 2x M8 depth 16 at 10,25 and 70,25");
    expect(r.missing).toEqual([]);
    expect(r.part?.holes).toEqual([{ diameter: 20, positions: [[40, 25]] }, { thread: "M8", depth: 16, positions: [[10, 25], [70, 25]] }]);
  });
});

it("celková délka hřídele se dvěma shodnými úseky", () => {
  expect(stackLengths(["Hřídel Ø30 × 30, Ø45 × 80, Ø30 × 30, C45", "Deska 80 × 50 × 10"])).toEqual([140]);
  expect(briefDerived(["Hřídel Ø12 × 25, Ø16 × 60, Ø12 × 25, Ø8 × 15"])).toEqual(expect.arrayContaining([85, 110]));
});

it("Ø18 h6 bez slova díry je hřídel, Ø18 H7 a „díra Ø18 h6“ díra", () => {
  expect(briefFacts(["chci hladký čep průměr 18 h6, délka 90"]).holes).toEqual([]);
  expect(briefFacts(["Deska 50 × 50 × 10, Ø18 H7 skrz"]).holes).toHaveLength(1);
  expect(briefFacts(["díra Ø18 h6"]).holes).toHaveLength(1);
});
