/** MO28-62: úzká sestava na skoro prázdném A0 patří na menší list, slité převody do detailu. */
import { describe, expect, it } from "vitest";
import type { DrawingResult } from "../drawing";
import type { Vec2 } from "../types";
import { denseSpots, smallerSheets } from "./slim-asm";

const sheet = (name: string, w: number, h: number, views: [number, number][], s = 0.2) =>
  ({ sheet: { name, w, h }, scaleValue: s, views: views.map(([a, b], i) => ({ key: `v${i}`, w: a, h: b, s, px: 0, py: 0, x0: 0, y0: 0 })) }) as unknown as DrawingResult;

describe("MO28-62 úzká sestava", () => {
  it("skoro prázdný A0 → menší listy v nejbližším menším měřítku; plný list a A3 zůstanou", () => {
    expect(smallerSheets(sheet("A0", 1189, 841, [[527, 2012], [527, 2012], [527, 640]]))).toEqual([{ n: "A3", scale: 0.1 }, { n: "A2", scale: 0.1 }, { n: "A1", scale: 0.1 }]);
    expect(smallerSheets(sheet("A1", 841, 594, [[650, 1600], [1600, 1600]]))).toEqual([]);
    expect(smallerSheets(sheet("A3", 420, 297, [[100, 300]]))).toEqual([]);
  });
  it("slité místo najde ozubení; čáry přesně přes sebe se počítají jednou", () => {
    const line = (a: Vec2, b: Vec2) => ({ layer: "visible" as const, pts: [a, b] });
    const teeth = Array.from({ length: 40 }, (_, i) => line([20 + i * 0.6, 30], [20 + i * 0.6, 42]));
    const same = Array.from({ length: 9 }, () => line([70, 100], [70, 150]));
    const v = { key: "front", w: 1000, h: 2000, s: 0.1, px: 0, py: 0, x0: 0, y0: 0 };
    const spots = denseSpots({ views: [v], polys: [...teeth, ...same, line([0, 0], [100, 0])] } as unknown as DrawingResult, "front");
    expect(spots).toHaveLength(1);
    const { c, r } = spots[0];
    expect(Math.hypot(c[0] - 318, c[1] - 360)).toBeLessThan(25);
    // celé ozubení je v kruhu
    for (const q of [[200, 300], [434, 300], [200, 420], [434, 420]]) expect(Math.hypot(q[0] - c[0], q[1] - c[1])).toBeLessThan(r);
  });
});
