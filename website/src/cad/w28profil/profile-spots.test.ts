import { describe, expect, it } from "vitest";
import { findLoops } from "../sketch";
import type { SketchDim, SketchEntity, Vec2 } from "../types";
import { chosenEntities } from "./chosen";
import { profileSpots, repairProfile } from "./profile-spots";

const L = (id: string, a: Vec2, b: Vec2): SketchEntity => ({ id, type: "line", a, b });
/** obdélník 40 × 20, konec e1 je o `g` mm jinde než začátek e2 */
const rect = (dx: number, dy = 0): SketchEntity[] => [L("e1", [0, 0], [40 + dx, dy]), L("e2", [40, 0], [40, 20]), L("e3", [40, 20], [0, 20]), L("e4", [0, 20], [0, 0])];

describe("místa neuzavřeného obrysu", () => {
  it("uzavřený obrys nemá žádné místo", () => {
    expect(profileSpots(rect(0))).toEqual({ loops: 1, curves: 4, spots: [] });
  });
  it.each([
    [-0.01, 0, 40],
    [-1, 0, 40],
    [0.02, 0, 40],
    [0, 0.05, 40],
  ])("mezera %s; %s: jedno místo a dopojení do rohu", (dx, dy, x) => {
    const es = rect(dx, dy);
    const s = profileSpots(es);
    expect(s.loops).toBe(0);
    expect(s.spots).toHaveLength(1);
    const r = repairProfile({ entities: es });
    expect(r.left).toBe(0);
    expect(r.done).toHaveLength(1);
    expect(r.entities).toHaveLength(4);
    expect(findLoops(r.entities).loops).toHaveLength(1);
    const e1 = r.entities[0] as Extract<SketchEntity, { type: "line" }>;
    expect(e1.b[0]).toBeCloseTo(x, 1);
  });
  it("chybějící strana se uzavře úsečkou", () => {
    const es = rect(0).slice(0, 3);
    const s = profileSpots(es);
    expect(s.spots).toHaveLength(2);
    const r = repairProfile({ entities: es }, { key: s.spots[0].key });
    expect(r.entities).toHaveLength(4);
    expect(findLoops(r.entities).loops).toHaveLength(1);
    expect(r.left).toBe(0);
  });
  it("větší mezera v rohu: dvě místa, jedno dotažení", () => {
    const r = repairProfile({ entities: rect(-2) });
    expect(profileSpots(rect(-2)).spots).toHaveLength(2);
    expect([r.done.length, r.left, r.entities.length]).toEqual([1, 0, 4]);
  });
  it("vazby skici zůstanou splněné a konce se svážou", () => {
    const es = rect(-0.05);
    const r = repairProfile({ entities: es, constraints: [{ id: "h", type: "horizontal", refs: [{ e: "e1", k: "self" }] }, { id: "v", type: "vertical", refs: [{ e: "e2", k: "self" }] }] });
    expect(findLoops(r.entities).loops).toHaveLength(1);
    expect(r.constraints).toHaveLength(3);
  });
  it("oblouk zůstane, posune se k němu úsečka", () => {
    const es: SketchEntity[] = [L("e1", [0, 0], [30, 0.03]), { id: "e2", type: "arc", a: [30, 0], b: [40, 10], c: [30, 20] }, L("e3", [30, 20], [0, 20]), L("e4", [0, 20], [0, 0])];
    const r = repairProfile({ entities: es });
    expect(r.entities[1]).toEqual(es[1]);
    expect(findLoops(r.entities).loops).toHaveLength(1);
  });
  it("kóta se nemění: raději krátká úsečka", () => {
    const es = rect(-2);
    const dims: SketchDim[] = [
      { id: "d1", type: "length", refs: [{ e: "e1", k: "" }], value: 38, driving: true },
      { id: "d2", type: "length", refs: [{ e: "e3", k: "" }], value: 40, driving: true },
    ];
    const fixed = es.map((e, i) => ({ id: `c${i}`, type: "fixed" as const, refs: [{ e: e.id, k: "self" }], value: [...(e as { a: Vec2 }).a, ...(e as { b: Vec2 }).b] }));
    const r = repairProfile({ entities: es, dims, constraints: fixed });
    expect(findLoops(r.entities).loops).toHaveLength(1);
    expect(r.entities).toHaveLength(5);
    expect((r.entities[0] as { b: Vec2 }).b[0]).toBeCloseTo(38, 6);
  });
  it("dvojí čára se smaže, křížení uprostřed zůstane na člověku", () => {
    const r = repairProfile({ entities: [...rect(0), L("e5", [40, 20], [0, 20])] });
    expect(r.entities.map((e) => e.id)).toEqual(["e1", "e2", "e3", "e4"]);
    const c = repairProfile({ entities: [L("a", [0, 0], [40, 20]), L("b", [40, 20], [40, 0]), L("c", [40, 0], [0, 20]), L("d", [0, 20], [0, 0])] });
    expect(c.left).toBeGreaterThan(0);
    expect(c.done).toEqual([]);
  });
  it("jen vybrané křivky; doplněná úsečka se k nim přidá", () => {
    const es = [...rect(0), L("x", [100, 100], [120, 100])];
    expect(chosenEntities(es, ["x"])).toHaveLength(1);
    expect(profileSpots(es, ["e1", "e2", "e3", "e4"]).spots).toEqual([]);
    const r = repairProfile({ entities: es }, { curves: ["e1", "e2", "e3"] });
    expect(r.curves).toHaveLength(4);
  });
});
