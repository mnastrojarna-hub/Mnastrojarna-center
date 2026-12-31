// MO28-95: pole komponent jako celek (sbalit, skrýt, upravit, odstranit)
import { describe, expect, it } from "vitest";
import { componentCopy, dissolveSubassembly, makeSubassembly, patternComponent, removeComponents, type CompPattern } from "../assembly";
import { dissolveSubassembly as dissolveUi, makeSubassembly as makeUi } from "../asm-flatten";
import { emptyDoc, type AsmComponent, type CadDoc, type Mate } from "../types";
import { editPattern, hidePattern, patternInfo, patternOf, patternText, releasePattern, removePattern, treeRows } from "./comp-pattern";

const comp = (id: string, name: string, position: [number, number, number] = [0, 0, 100]): AsmComponent => ({ id, name, source: { kind: "part", doc: emptyDoc(name) }, placement: { position, rotation: [0, 0, 0] } });
const ring = (count: number, angle = 360): CompPattern => ({ kind: "circular", count, angle, axis: "X", center: [0, 0, 0] });
const asm = (): CadDoc => ({ ...emptyDoc("S"), kind: "assembly", components: [comp("v", "Lopatka"), comp("b", "Buben")] });
const angles = (d: CadDoc, id: string) => patternInfo(d, id)!.members.map((c) => Math.round((((Math.atan2(-c.placement.position[1], c.placement.position[2]) * 180) / Math.PI + 360) % 360) * 1000) / 1000);

describe("pole komponent jako celek (MO28-95)", () => {
  const d = patternComponent(asm(), "v", ring(6));
  const id = patternOf(d, "v")!.id;

  it("kopie i vzor patří do jednoho pole a strom z nich má jediný řádek", () => {
    const info = patternInfo(d, id)!;
    expect(info.members).toHaveLength(6);
    expect(info.base.id).toBe("v");
    expect(patternText(info)).toBe("6× · 360°");
    const shut = treeRows(d.components!, () => false);
    expect(shut.map((r) => (r.pattern ? "pole" : r.comp.name))).toEqual(["pole", "Buben"]);
    expect(treeRows(d.components!, () => true)).toHaveLength(8);
  });

  it("zvětšení doplní kusy, stávající si nechají id a pole zůstane rovnoměrné", () => {
    const ids = patternInfo(d, id)!.members.map((c) => c.id);
    const e = editPattern(d, id, ring(8));
    const m = patternInfo(e, id)!.members;
    expect(m).toHaveLength(8);
    expect(m.slice(0, 6).map((c) => c.id)).toEqual(ids);
    expect(new Set(m.map((c) => c.name)).size).toBe(8);
    expect(angles(e, id)).toEqual([0, 45, 90, 135, 180, 225, 270, 315]);
    expect(e.components![e.components!.length - 1].id).toBe("b");
    expect(d.components).toHaveLength(7); // původní dokument beze změny (krok zpět)
  });

  it("zmenšení odebere kusy od konce i s jejich vazbami", () => {
    const last = patternInfo(d, id)!.members[5];
    const mate: Mate = { id: "m", type: "concentric", a: { compId: last.id, face: 0 }, b: { compId: "b", face: 0 } };
    const e = editPattern({ ...d, mates: [mate] }, id, ring(4, 90));
    expect(angles(e, id)).toEqual([0, 30, 60, 90]);
    expect(e.mates).toEqual([]);
    expect(patternInfo(e, id)!.def).toEqual(ring(4, 90));
  });

  it("totéž zadání srovná pole po posunutí vzoru; změna na lineární", () => {
    const moved = { ...d, components: d.components!.map((c) => (c.id === "v" ? { ...c, placement: { ...c.placement, position: [40, 0, 100] as [number, number, number] } } : c)) };
    expect(patternInfo(editPattern(moved, id, ring(6)), id)!.members.every((c) => c.placement.position[0] === 40)).toBe(true);
    const lin = editPattern(d, id, { kind: "linear", count: 3, spacing: 25, direction: [1, 0, 0] });
    expect(patternInfo(lin, id)!.members.map((c) => c.placement.position[0])).toEqual([0, 25, 50]);
    expect(() => editPattern(d, id, ring(0))).toThrow();
  });

  it("po smazání vzoru převezme zadání další kus", () => {
    const e = removeComponents(d, ["v"]).doc;
    expect(patternInfo(e, id)!.def).toEqual(ring(6));
    expect(patternInfo(editPattern(e, id, ring(6)), id)!.members).toHaveLength(6);
  });

  it("skrýt, rozpojit, odstranit; duplikát kusu do pole nepatří", () => {
    expect(hidePattern(d, id, true).components!.filter((c) => c.hidden)).toHaveLength(6);
    const free = releasePattern(d, id);
    expect(free.components).toHaveLength(7);
    expect(free.components!.some((c) => c.pattern)).toBe(false);
    expect(removePattern(d, id).components!.map((c) => c.id)).toEqual(["b"]);
    expect(componentCopy(d.components![0]).pattern).toBeUndefined();
  });

  it("pole v podsestavě: rozpuštění přenese osu i střed s podsestavou", () => {
    for (const [make, dissolve] of [[makeSubassembly, dissolveSubassembly], [(a: CadDoc, ids: string[], n: string) => ({ doc: makeUi(a, ids, n), id: "" }), dissolveUi]] as const) {
      const made = make(d, d.components!.filter((c) => c.pattern).map((c) => c.id), "P").doc;
      const sub = made.components!.find((c) => c.source.kind === "asm")!;
      const placed = { ...made, components: made.components!.map((c) => (c.id === sub.id ? { ...c, placement: { position: [0, 500, 0] as [number, number, number], rotation: [0, 0, 90] as [number, number, number] } } : c)) };
      const back = dissolve(placed, sub.id);
      const p = patternOf(back, back.components!.find((c) => c.pattern)!.id)!;
      expect(p.members).toHaveLength(6);
      const again = patternInfo(editPattern(back, p.id, p.def!), p.id)!;
      again.members.forEach((c, i) => c.placement.position.forEach((v, k) => expect(v).toBeCloseTo(p.members[i].placement.position[k], 4)));
    }
  });
});
