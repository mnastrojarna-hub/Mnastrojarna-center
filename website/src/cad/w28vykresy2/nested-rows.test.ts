import { expect, it } from "vitest";
import type { DrawingResult } from "../drawing";
import type { DrawingAnnotation } from "../types";
import { nestRows, wrongRows } from "./nested-rows";

/** řez 100 × 200 mm v měřítku 1:1, svislé kóty průměrů vpravo od něj */
const view = { key: "front", px: 100, py: 50, x0: 0, y0: 0, w: 100, h: 200, s: 1, cam: {}, polys: [] };
const res = { views: [view], scaleValue: 1, texts: [], polys: [], balloons: [], sheet: { name: "A2", w: 594, h: 420 }, frameRect: { x: 20, y: 10, w: 564, h: 400 } } as unknown as DrawingResult;
const dia = (id: string, d: number, row: number, p: object = {}) => ({ id, view: "front", type: "dim", kind: "vertical", a: [100, 100 - d / 2], b: [100, 100 + d / 2], offset: row, filled: true, ...p }) as unknown as DrawingAnnotation;
const rows = (l: readonly DrawingAnnotation[]) => [...l].sort((p, q) => (p as { offset: number }).offset - (q as { offset: number }).offset).map((a) => a.id);

it("MO28-92: kratší kóta blíž k obrysu, řady zůstanou, kóta posunutá člověkem se nehne", () => {
  const anns = [dia("150", 150, 8), dia("190", 190, 15), dia("90", 90, 22), dia("152", 152, 29)];
  expect(wrongRows(res.views, anns)).toBe(3);
  const out = nestRows(res, anns);
  expect(rows(out)).toEqual(["90", "150", "152", "190"]);
  expect(out.map((a) => (a as { offset: number }).offset).sort((p, q) => p - q)).toEqual([8, 15, 22, 29]);
  expect(wrongRows(res.views, out)).toBe(0);
  expect(nestRows(res, out)).toEqual(out);
  const own = [dia("150", 150, 8), dia("190", 190, 15, { placed: "user" }), dia("90", 90, 22)];
  const o2 = nestRows(res, own);
  expect(o2[1]).toBe(own[1]);
  expect(rows(o2)).toEqual(["90", "190", "150"]);
});
