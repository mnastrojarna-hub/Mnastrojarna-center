import { describe, expect, it } from "vitest";
import { decodeSel3d, encodeSel3d, SEL3D_MAX, sel3dKey } from "./sel3d";

describe("L3: výběr kolegy ve 3D (prchavá vrstva)", () => {
  it("plochy, hrany, vrcholy, komponenty a tělesa projdou tam a zpět; prvky stromu a duplicity se vynechají", () => {
    const l = encodeSel3d([
      { kind: "face", index: 3 },
      { kind: "face", index: 3 },
      { kind: "edge", index: 7, compId: "c1", point: [1, 2, 3] },
      { kind: "vertex", index: 2, point: [1.23456, -0.0004, 10] },
      { kind: "component", compId: "c2" },
      { kind: "body" },
      { kind: "feature", featureId: "f1" },
    ]);
    expect(l).toEqual([
      ["f", 3],
      ["e", 7, "c1", [1, 2, 3]],
      ["v", 2, "", [1.235, -0, 10]],
      ["c", 0, "c2"],
      ["b", 0],
    ]);
    const back = decodeSel3d(JSON.parse(JSON.stringify(l)));
    expect(back).toEqual([
      { kind: "face", index: 3 },
      { kind: "edge", index: 7, compId: "c1", point: [1, 2, 3] },
      { kind: "vertex", index: 2, point: [1.235, 0, 10] },
      { kind: "component", compId: "c2" },
      { kind: "body" },
    ]);
    expect(sel3dKey(l)).toBe("f3,e7@c1,v2,c0@c2,b0");
  });
  it("cizí / poškozená data se tiše vynechají, počet je omezený", () => {
    expect(decodeSel3d(null)).toEqual([]);
    expect(decodeSel3d("f3")).toEqual([]);
    expect(decodeSel3d([["f", -1], ["e", 1.5], ["x", 1], ["v", 1, "", [1, 2]], ["v", 1, "", [1, 2, "3"]], ["c", 0], ["f", 2, "x".repeat(200)], 5])).toEqual([{ kind: "face", index: 2 }]);
    const many = Array.from({ length: SEL3D_MAX + 50 }, (_, i) => ({ kind: "face" as const, index: i }));
    expect(encodeSel3d(many)).toHaveLength(SEL3D_MAX);
    expect(decodeSel3d(many.map((x) => ["f", x.index]))).toHaveLength(SEL3D_MAX);
  });
});
