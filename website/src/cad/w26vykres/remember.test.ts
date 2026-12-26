import { expect, it } from "vitest";
import { defaultDrawingOptions, type DrawingOptions } from "../drawing";
import { portableOptions } from "./remember";

it("zapamatované volby nového výkresu nenesou řezy, detaily ani posuny pohledů předchozího dílu", () => {
  const o = { ...defaultDrawingOptions, projection: "A", hidden: true, cuts: [{ id: "c", label: "A", kind: "offset", parent: "top", points: [[0, 0], [1, 1]] }], details: [{ id: "d", label: "A", view: "front", cx: 0, cy: 0, r: 2, scale: 2 }], breaks: [], viewShift: [5, 0], isoAt: { x: 1, y: 1, scale: 0.5 }, dimFunctional: [26.5] } as unknown as DrawingOptions;
  const p = portableOptions(o);
  expect(p).toMatchObject({ projection: "A", hidden: true });
  for (const k of ["cuts", "details", "breaks", "viewShift", "isoAt", "dimFunctional", "section"]) expect(p, k).not.toHaveProperty(k);
});
