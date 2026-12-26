import { describe, expect, it } from "vitest";
import type { CadDoc } from "../types";
import { modelDims, setModelDim } from "./model-dims";

const doc = (features: unknown[], o: Partial<CadDoc> = {}) => ({ name: "Deska", kind: "part", features, ...o }) as unknown as CadDoc;
const box = { id: "b", name: "Kvádr", type: "box", size: [80, 60, 15], position: [0, 0, 0], mode: "new" };
const cyl = { id: "c", name: "Válec", type: "cylinder", radius: 10, height: 15, position: [0, 0, 0], axis: "Z", mode: "cut" };

describe("R26-03 rozměr modelu, který řídí kótu výkresu", () => {
  it("jedna shoda; poloha a počet prvků se nenabízejí", () => {
    const h = modelDims(doc([box, { ...cyl, position: [80, 0, 0] }]), "horizontal", 80);
    expect(h.map((x) => x.path)).toEqual(["size.0"]);
    expect((setModelDim(doc([box]), h[0], 95).features[0] as unknown as typeof box).size).toEqual([95, 60, 15]);
  });
  it("průměr na výkrese = poloměr v modelu", () => {
    const h = modelDims(doc([box, cyl]), "diameter", 20);
    expect(h).toHaveLength(1);
    expect((setModelDim(doc([box, cyl]), h[0], 25).features[1] as unknown as typeof cyl).radius).toBe(12.5);
    expect(modelDims(doc([box, cyl]), "radius", 10)).toHaveLength(1);
  });
  it("víc rozměrů se stejnou hodnotou = výběr; složený rozměr = nic", () => {
    expect(modelDims(doc([box, cyl]), "vertical", 15).map((x) => x.featureId)).toEqual(["b", "c"]);
    expect(modelDims(doc([box, cyl]), "horizontal", 33)).toEqual([]);
  });
  it("rozměr řízený proměnnou změní proměnnou, složený výraz se nenabídne", () => {
    const d = doc([box], { variables: [{ name: "L", expr: "80" }], bindings: { "b:size.0": "L", "b:size.1": "L-20" } } as Partial<CadDoc>);
    const h = modelDims(d, "horizontal", 80);
    expect(h[0].variable).toBe("L");
    expect(setModelDim(d, h[0], 90).variables).toEqual([{ name: "L", expr: "90" }]);
    expect(modelDims(d, "vertical", 60)).toEqual([]);
  });
  it("sestava a nesmyslná hodnota", () => {
    expect(modelDims(doc([], { kind: "assembly" }), "horizontal", 80)).toEqual([]);
    expect(() => setModelDim(doc([box]), { featureId: "b", path: "size.0", label: "", ratio: 1 }, 0)).toThrow();
  });
});
