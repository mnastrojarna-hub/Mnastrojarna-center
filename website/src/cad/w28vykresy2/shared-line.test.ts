/** MO28-80: dvě kóty na jedné čáře; koule s kótou SØ a přerušený hřídel bez falešných výtek. */
import { describe, expect, it } from "vitest";
import { measuredDims } from "../w26vykres/score";
import type { Vec2 } from "../types";
import { sharedLines } from "./shared-line";

/** vodorovná kóta s vynášecími čarami a šipkami */
const dim = (id: string, x0: number, x1: number, y: number, up = 10) => {
  const p = (pts: Vec2[], fill = false) => ({ layer: "dim" as const, pts, u: `dim:${id}`, ...(fill ? { fill } : {}) });
  return [p([[x0, y - up], [x0, y + 1]]), p([[x1, y - up], [x1, y + 1]]), p([[x0, y], [x1, y]]), p([[x0, y], [x0 + 3, y - 0.5], [x0 + 3, y + 0.5]], true), p([[x1, y], [x1 - 3, y - 0.5], [x1 - 3, y + 0.5]], true)];
};

describe("dvě kóty na jedné čáře", () => {
  it("hlásí překryv na téže čáře, řetězec ani odsazené kóty ne", () => {
    const run = (l: ReturnType<typeof dim>[]) => sharedLines(l.flat() as never).map((h) => h.ids);
    expect(run([dim("a", 0, 123, 50), dim("b", 0, 161, 50)])).toEqual([["a", "b"]]);
    expect(run([dim("a", 0, 123, 50), dim("b", 0, 161, 57)])).toEqual([]);
    expect(run([dim("a", 0, 40, 50), dim("b", 40, 90, 50)])).toEqual([]);
    // společná vynášecí čára dvou kót je v pořádku
    expect(run([dim("a", 0, 40, 50), dim("b", 0, 90, 60, 20)])).toEqual([]);
  });
  it("kóta koule SØ je délková kóta", () => {
    const page = { w: 297, h: 210, texts: [{ s: "SØ34", x: 34, y: 48.5, size: 3.5, rot: 0, anchor: "middle" }], lines: [[[0, 50], [68, 50]]], fills: [[[0, 50], [3, 49.5], [3, 50.5]], [[68, 50], [65, 49.5], [65, 50.5]]] };
    expect(measuredDims(page as never)).toMatchObject([{ value: 34, len: 68, dia: true }]);
  });
});
