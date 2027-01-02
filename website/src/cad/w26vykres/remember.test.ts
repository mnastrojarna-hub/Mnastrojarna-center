import { expect, it } from "vitest";
import { defaultDrawingOptions, type DrawingOptions } from "../drawing";
import { portableOptions, rememberOptions, withoutSheetFit } from "./remember";

it("zapamatované volby nového výkresu nenesou řezy, detaily ani posuny pohledů předchozího dílu", () => {
  const o = { ...defaultDrawingOptions, projection: "A", hidden: true, cuts: [{ id: "c", label: "A", kind: "offset", parent: "top", points: [[0, 0], [1, 1]] }], details: [{ id: "d", label: "A", view: "front", cx: 0, cy: 0, r: 2, scale: 2 }], breaks: [], viewShift: [5, 0], isoAt: { x: 1, y: 1, scale: 0.5 }, dimFunctional: [26.5] } as unknown as DrawingOptions;
  const p = portableOptions(o);
  expect(p).toMatchObject({ projection: "A", hidden: true });
  for (const k of ["cuts", "details", "breaks", "viewShift", "isoAt", "dimFunctional", "section"]) expect(p, k).not.toHaveProperty(k);
});

it("pamatuje si jen to, co změnil člověk; pohledy vybrané programem dalšímu dílu nedá", () => {
  const shaft = { ...defaultDrawingOptions, views: { ...defaultDrawingOptions.views, top: false, left: true }, sheet: "A4" as const, scale: 1 };
  expect(rememberOptions(defaultDrawingOptions, shaft, shaft)).toBeNull();
  const r = rememberOptions(defaultDrawingOptions, shaft, { ...shaft, hidden: !shaft.hidden })!;
  expect(r.hidden).toBe(!shaft.hidden);
  expect(r.views).toEqual(defaultDrawingOptions.views);
  expect(withoutSheetFit(shaft)).not.toHaveProperty("views");
});
