/** Středový kříž patří ke kružnici, kterou pohled ukazuje – ne k díře otevřené jen z druhé strany dílu. */
import { beforeAll, expect, it } from "vitest";
import * as r from "replicad";
import { makeDrawing } from "../drawing";
import { realKernel } from "../w26drobnosti/real-run";
import type { Vec2 } from "../types";

beforeAll(async () => void (await realKernel()), 120_000);

const bore = (d: number, x: number, y: number, z0: number, h: number) => r.makeCylinder(d / 2, h, [x, y, z0], [0, 0, 1]) as r.Shape3D;
/** na které body pohledu (souřadnice dílu X, Y) míří středový kříž */
const crosses = (shape: r.Shape3D, view: "top" | "bottom", at: readonly Vec2[], hidden = false) => {
  const d = makeDrawing(shape, { name: "x", material: "" } as never, { sheet: "A3", scale: 1, dimensions: "none", hidden, views: { front: true, top: false, bottom: false, iso: false, [view]: true } } as never);
  const v = d.views.find((x) => x.key === view)!;
  const right = v.cam!.x[0];
  return at.map(([x, y]) => {
    const q: Vec2 = [v.px + (x * right - v.x0) * v.s, v.py + (y * (view === "top" ? -1 : 1) - v.y0) * v.s];
    return d.polys.filter((p) => p.layer === "center" && p.pts.length === 2 && Math.hypot((p.pts[0][0] + p.pts[1][0]) / 2 - q[0], (p.pts[0][1] + p.pts[1][1]) / 2 - q[1]) < 0.05).length;
  });
};

it("deska se slepou dírou shora, zespodu a skrz", () => {
  const plate = (r.makeBaseBox(100, 60, 12) as r.Shape3D).cut(bore(20, -25, 0, 4, 10)).cut(bore(12, 25, 15, -1, 6)).cut(bore(9, 0, -10, -1, 20)) as r.Shape3D;
  const at: Vec2[] = [[-25, 0], [25, 15], [0, -10]];
  expect(crosses(plate, "top", at)).toEqual([2, 0, 2]);
  expect(crosses(plate, "bottom", at)).toEqual([0, 2, 2]);
  // s čárkovanými hranami je skrytá díra na listu vidět i se středem
  expect(crosses(plate, "bottom", at, true)).toEqual([2, 2, 2]);
}, 120_000);

it("ústí díry na válci kříž má, i když jeho hrana není kružnice", () => {
  const shaft = r.makeCylinder(20, 100, [-50, 0, -20], [1, 0, 0]) as r.Shape3D;
  expect(crosses(shaft.cut(bore(16, 10, 0, -20, 40)) as r.Shape3D, "top", [[10, 0]])).toEqual([2]);
}, 120_000);
