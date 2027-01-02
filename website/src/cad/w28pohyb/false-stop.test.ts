/**
 * LT28-19: zatahování podvozku. Noha kolem čepu, lomená boční vzpěra dvou článků (v krajní poloze úplně natažená) mezi nohou
 * a trupem. Mechanismus projde celých 90°; s krokem 4° a 5° ale studie hlásila „motor stojí na mezi“ při 74–78°, s krokem 1° ne.
 */
import { describe, expect, it } from "vitest";
import type { FaceGeo, GeoProvider } from "../mates";
import { runMotion } from "../motion";
import { looseComps, looseInStudy } from "../w26m1/volnosti";
import { emptyDoc, type AsmComponent, type CadDoc, type Mate, type MateRef, type Placement, type Vec3 } from "../types";

const comp = (id: string, position: Vec3, ry = 0, fixed = false): AsmComponent => ({ id, name: id, source: { kind: "part", doc: emptyDoc(id) }, placement: { position, rotation: [0, ry, 0] } as Placement, ...(fixed ? { fixed: true } : {}) });
const f = (compId: string, face: number): MateRef => ({ compId, face });
const hole = (x: number, y: number, z: number): FaceGeo => ({ kind: "cylinder", origin: [x, y, z], normal: [0, 1, 0], radius: 25 });
const G: Record<string, FaceGeo[]> = {
  trup: [hole(0, 340, 2200), hole(925, 0, 2520)],
  noha: [hole(0, 330, 2200), hole(205, 0, 1560)],
  horní: [hole(0, 0, 0), hole(0, 35, 600), hole(0, 45, 515)],
  čep: [hole(0, 0, 0)],
  dolní: [hole(0, 0, 0), hole(0, 0, 600)],
};
const geo: GeoProvider = (r) => G[r.compId]?.[r.face] ?? null;
/** noha, dva články vzpěry a trup; `extra` = vazby navíc */
function gear(extra: Mate[] = []): CadDoc {
  const mates: Mate[] = [
    { id: "cep", type: "hinge", a: f("noha", 0), b: f("trup", 0) },
    { id: "nahore", type: "hinge", a: f("horní", 0), b: f("trup", 1) },
    { id: "dole", type: "hinge", a: f("dolní", 0), b: f("noha", 1) },
    { id: "kloub", type: "concentric", a: f("horní", 1), b: f("dolní", 1) },
    ...extra,
  ];
  return { ...emptyDoc("Podvozek"), kind: "assembly", components: [comp("trup", [0, 0, 0], 0, true), comp("noha", [0, 0, 0]), comp("horní", [925, 0, 2520], 216.8699), comp("dolní", [205, 0, 1560], 36.8699)], mates };
}
const study = (to: number, steps: number) => ({ motors: [{ id: "m", kind: "rotary" as const, mate: "cep", from: 0, to }], duration: 2, steps });

describe("LT28-19 falešné zaseknutí lomené vzpěry", () => {
  it.each([6, 9, 12, 18, 23, 30, 45, 90])("zatažení o 90° projde v %i krocích bez „motor stojí na mezi“", async (steps) => {
    const r = await runMotion(gear(), geo, study(-90, steps));
    expect(r.steps.filter((s) => s.status).map((s) => s.t)).toEqual([]);
    const end = r.steps.at(-1)!.place;
    expect(end["noha"].position[0]).toBeCloseTo(2200, 3);
    expect(end["noha"].position[2]).toBeCloseTo(2200, 3);
  });
  it("skutečná mez se hlásí dál a poloha je na ní", async () => {
    // za svislou polohu (o 20° víc dozadu) natažená vzpěra nohu nepustí
    const r = await runMotion(gear(), geo, study(20, 10));
    expect(r.steps.slice(1).every((s) => s.status === "stopped")).toBe(true);
    expect(Math.abs(r.steps.at(-1)!.place["noha"].position[0])).toBeLessThan(1);
  });
  it("v mrtvém bodě natažené vzpěry se díl řízený motorem nehlásí jako volný", async () => {
    // pojistný čep v horním článku: posuv řídí motor 1, zbytek jede s článkem
    const d0 = gear([{ id: "zamek", type: "concentric", a: f("čep", 0), b: f("horní", 2) }]);
    d0.components!.push(comp("čep", [616, 45, 2108], 216.8699));
    const s = { ...study(-90, 12), motors: [{ id: "p", kind: "linear" as const, mate: "zamek", from: 0, to: 50 }, ...study(-90, 12).motors] };
    const d = { ...d0, motion: s } as CadDoc;
    expect(looseComps(d, geo).map((c) => c.id)).toEqual(["čep"]);
    expect(looseInStudy(d, () => geo, (await runMotion(d0, geo, s)).steps)).toEqual([]);
  });
});
