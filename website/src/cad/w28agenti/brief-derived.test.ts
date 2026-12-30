import { briefPhrases } from "./phrases";
import { briefFilletRadii } from "../w25a21g/brief-feat";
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

describe("vlna 28: hloubka kapsy a poloměr ohybu patří svému prvku", () => {
  it("hloubka za slovem kapsa není hloubka děr před ním", () => {
    const h = briefFacts(["Deska 180 x 120 x 20 mm, v rozích 4 díry Ø11 skrz 15 mm od hran, uprostřed kapsa 60 x 40 hloubka 8."]).holes[0];
    expect(h).toMatchObject({ d: 11, through: true });
    expect(h.depth).toBeUndefined();
    expect(briefFacts(["Deska 60 × 40 × 20, díra Ø11 hloubka 8 v 10; 10."]).holes[0].depth).toBe(8);
  });
  it("„hloubka díry 14 v …“ není průměr", () => {
    expect(briefPhrases("závit M8 hloubka 10, hloubka díry 14 v 40; 25")).toContain("hloubka díry 14 v");
    expect(briefPhrases("středová díra 70 H7")).toBe("středová díra Ø70 H7");
  });
  it("bend radius není zaoblení hrany, corner radius ano", () => {
    expect(briefFilletRadii(["Bracket from 3 mm sheet, legs 60 x 40, bend radius 3."])).toEqual([]);
    expect(briefFilletRadii(["Plate 60 x 40 x 10, corner radius 3."])).toEqual([3]);
  });
});
