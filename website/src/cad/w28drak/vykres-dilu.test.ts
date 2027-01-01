/** LT28-20 – falešné duplicity na výkresech dílů trupu: dvě skupiny nýtových děr a dva soustředné poloměry plechu */
import { expect, it } from "vitest";
import { dimDuplicates } from "../drawing-dimdup";
import type { PlacedView } from "../drawing";
import type { DrawingAnnotation } from "../types";

const arc = (c: [number, number], r: number) => ({ t: "arc", c, r, a0: 0, da: 2 * Math.PI });
const view = (ents: unknown[]) => [{ key: "front", x0: -3000, y0: -3000, w: 6000, h: 6000, s: 1, ents, cam: { d: [0, -1, 0], x: [1, 0, 0] } }] as unknown as PlacedView[];
const call = (id: string, text: string, c: [number, number], r: number) => ({ id, view: "front", type: "callout", tip: [c[0] + r, c[1]], at: [c[0] + r + 9, c[1]], lines: [text] }) as unknown as DrawingAnnotation;

it("10× Ø4,9 a 2× Ø4,9 na různých dírách jsou dvě skupiny, na téže díře duplicita", () => {
  const v = view([arc([0, 0], 2.45), arc([50, 0], 2.45)]);
  const a = call("a", "10× Ø4,9 skrz", [0, 0], 2.45);
  expect(dimDuplicates(v, [a, call("b", "2× Ø4,9 skrz", [50, 0], 2.45)])).toHaveLength(0);
  expect(dimDuplicates(v, [a, call("b", "2× Ø4,9 skrz", [0, 0], 2.45)])).toHaveLength(1);
  expect(dimDuplicates(v, [a, call("b", "10× Ø4,9 skrz", [50, 0], 2.45)])).toHaveLength(1);
});

it("R2859,2 a R2857,2 nejsou týž rozměr, ani když je vidět jen jeden oblouk", () => {
  const v = view([arc([0, 0], 2859.2)]);
  expect(dimDuplicates(v, [call("a", "R2859,2", [0, 0], 2859.2), call("b", "R2857,2", [0, 0], 2859.2)])).toHaveLength(0);
});
