/**
 * Vlna 25 kolo 9 (A21, stopa a21f): čtení zadání bez jádra – změna „X bude N“, tisíce, palcové zlomky, poloha lomítkem,
 * materiál, uložení, zahloubení, polohy od hran, kapsa. Syntetické texty.
 */
import { describe, expect, it } from "vitest";
import { briefFacts, briefNumbers } from "../w25a21/brief-facts";
import { briefPre } from "./brief-pre";
import { setChanges } from "./brief-set";
import { briefMaterials, materialFindings, sameMaterial } from "./brief-material";
import { briefFits } from "./brief-tol";
import { briefPockets, counterboreOf, edgeOk, edgePosOf } from "./brief-part";

const triple = (t: string[]) => briefFacts(t).tuples.map((x) => x.vals.map((v) => v.v));

describe("A21 kolo 9 (a21f): čtení zadání", () => {
  it("V8-3: „tloušťka bude 12“ / EN / DE – platí poslední hodnota, stará není požadavek", () => {
    expect(triple(["Deska 70 × 70 × 10. Oprava od zákazníka: tloušťka bude 12."])).toEqual([[70, 70, 12]]);
    expect(triple(["Plate 70 x 70 x 10. Customer correction: change thickness to 12."])).toEqual([[70, 70, 12]]);
    expect(triple(["Platte 70 × 70 × 10. Korrektur vom Kunden: Dicke wird 12."])).toEqual([[70, 70, 12]]);
    expect(triple(["Deska 70 × 70 × 10", "Oprava: tloušťka bude 12.", "Nová oprava: tloušťka bude 14."])).toEqual([[70, 70, 14]]);
    expect(triple(["Deska 70 × 50 × 10. Změna: délka bude 80, šířka bude 40."])).toEqual([[80, 40, 10]]);
    expect(triple(["Deska 70 × 70 × 10, nová tloušťka 12"])).toEqual([[70, 70, 12]]);
    // stará hodnota už není mezi čísly zadání
    expect(briefFacts(["Deska 70 × 70 × 10. Oprava: tloušťka bude 12."]).toks.some((t) => t.v === 10)).toBe(false);
    // „z 10 na 12“ zůstává změnou z → na (ne druhá změna na 10)
    expect(triple(["Deska 80 × 50 × 10", "Změna: tloušťku zvětšit z 10 na 12."])).toEqual([[80, 50, 12]]);
    // výrok bez změny („tloušťka 10“, „tloušťka je 10“) není změna
    expect(setChanges("Deska 80 × 50, tloušťka 10. Tloušťka je 10.")).toEqual([]);
    // stará hodnota nejde určit → otázka (R23), ne tichá ztráta
    expect(briefFacts(["Kolík, tloušťka bude 12."]).setQ?.length).toBe(1);
  });

  it("V8-5: tisíce „1 200“ a „1.200“ (de), palcové zlomky, poloha „bei 10/10“", () => {
    expect(briefPre("Deska 1 200 × 300 × 20")).toBe("Deska 1200 × 300 × 20");
    expect(triple(["Deska 1 200 × 300 × 20"])).toEqual([[1200, 300, 20]]);
    expect(triple(["Platte 1.200 × 300 × 20"])).toEqual([[1200, 300, 20]]);
    // anglická desetinná tečka zůstává
    expect(triple(["Plate 1.200 x 3 x 2 in"])).toEqual([[30.48, 76.2, 50.8]]);
    expect(triple(["Plate 4 x 2 x 1/2 in"])).toEqual([[101.6, 50.8, 12.7]]);
    expect(triple(["Plate 4 x 2 x 1 1/2 in"])).toEqual([[101.6, 50.8, 38.1]]);
    expect(briefFacts(["Plate 4 x 2 x 1/2 in, hole Ø1/4 in through"]).holes.map((h) => h.d)).toEqual([6.35]);
    expect(briefPre("Platte 90 x 45 x 8 mm, Bohrung Ø 6 durchgehend bei 10/10")).toMatch(/bei 10; 10/);
    expect(briefFacts(["Platte 90 x 45 x 8 mm, Bohrung Ø 6 durchgehend bei 10/10"]).holes.map((h) => h.pos)).toEqual([[[10, 10]]]);
    // obyčejná čísla v řadě se nespojují
    expect(briefPre("díra Ø8 skrz v 20; 20, 4 díry")).toBe("díra Ø8 skrz v 20; 20, 4 díry");
  });

  it("materiál nastavený třídou s označením (materiál 1.2311) zadání splní; jiné označení je NESHODA", () => {
    expect(materialFindings(["Deska, materiál 1.2311"], { material: "1.2311" })).toEqual([]);
    expect(materialFindings(["Deska, materiál 1.2379"], { material: "1.2311" })[0]?.kind).toBe("mismatch");
    expect(materialFindings(["Deska, materiál 1.2311"], { material: "ocel" })[0]?.kind).toBe("added");
  });
  it("V8-4: materiál ze zadání – označení, shody norem, „6082“ není rozměr", () => {
    expect(briefMaterials(["Destička 40 × 30 × 5 z hliníku EN AW-6082"])).toEqual(["EN AW-6082"]);
    expect(briefNumbers("Destička 40 × 30 × 5 z hliníku EN AW-6082")).toEqual([40, 30, 5]);
    expect(briefNumbers("Deska 50 × 40 × 8 z nerezu 1.4301")).toEqual([50, 40, 8]);
    expect(sameMaterial("S235JR", "1.0038")).toBe(true);
    expect(sameMaterial("ocel 11 523", "ČSN 11 523")).toBe(true);
    expect(sameMaterial("EN AW-6082", "S235JR")).toBe(false);
    const f = (b: string, m: { material?: string; materialName?: string }) => materialFindings([b], m).map((x) => x.kind);
    expect(f("Destička z hliníku EN AW-6082", { material: "ocel", materialName: "S235JR" })).toEqual(["mismatch"]);
    expect(f("Destička z hliníku EN AW-6082", { material: "hlinik", materialName: "EN AW-6082" })).toEqual([]);
    expect(f("Destička z hliníku EN AW-6082", { material: "ocel" })).toEqual(["added"]);
    expect(f("Deska 80 × 50 × 10, ocel 11 523", { material: "ocel", materialName: "ČSN 11 523" })).toEqual([]);
    expect(f("Krytka z hliníku", { material: "ocel" })).toEqual(["mismatch"]);
    expect(f("Krytka z hliníku", { material: "hlinik" })).toEqual([]);
  });

  it("V8-4: uložení u průměru v zadání", () => {
    expect(briefFits(["Deska 60 × 60 × 10, středová díra Ø10 H7 skrz"])).toEqual([{ d: 10, fit: "H7" }]);
    expect(briefFits(["Čep Ø20 h6, díra Ø8 H7/g6, otvor Ø10 mm"])).toEqual([{ d: 20, fit: "h6" }, { d: 8, fit: "H7/g6" }]);
  });

  it("V8-5: zahloubení, polohy od hran, kapsa", () => {
    const h = briefFacts(["Deska 60 × 40 × 12, díra Ø8,5 skrz se zahloubením Ø15 hloubky 9 v 15; 20"]).holes[0];
    expect([h.d, h.through, h.depth, h.cb]).toEqual([8.5, true, undefined, { d: 15, depth: 9 }]);
    expect(counterboreOf("dira o8 bez zahloubeni")).toBeNull();
    const e = edgePosOf("dira Ø7 skrz 25 mm od leve hrany a 15 mm od spodni hrany")!;
    expect(edgeOk(e, 25, 15, [0, 0], [90, 50])).toBe(true);
    expect(edgeOk(e, 25, 20, [0, 0], [90, 50])).toBe(false);
    const any = edgePosOf("4× dira Ø6 skrz 10 mm od hran")!;
    expect([[10, 10], [90, 10], [10, 50], [90, 50]].every(([u, v]) => edgeOk(any, u, v, [0, 0], [100, 60]))).toBe(true);
    expect(edgeOk(any, 88, 50, [0, 0], [100, 60])).toBe(false);
    expect(edgePosOf("hole Ø7 through 20 mm from the right edge")!.x).toEqual([{ side: "hi", v: 20 }]);
    expect(briefPockets("deska 100 × 60 × 15, vybrani 20 × 20 hloubky 5 uprostred horni plochy")).toEqual([{ a: 20, b: 20, depth: 5, center: true, text: "vybrani 20 × 20" }]);
  });
});
