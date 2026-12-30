import { describe, expect, it } from "vitest";
import type { DrawingResult } from "../drawing";
import type { DrawingAnnotation, Vec2 } from "../types";
import { nearestHoles, throughHole } from "./leader-hole";

const hole = (deg: number, pr: number) => ({ t: "arc", c: [pr * Math.cos((deg * Math.PI) / 180), pr * Math.sin((deg * Math.PI) / 180)] as Vec2, r: 5, a0: 0, da: 2 * Math.PI });
const view = { key: "left", s: 1, px: 0, py: 0, x0: -200, y0: -200, w: 400, h: 400, ents: [{ t: "arc", c: [0, 0], r: 200, a0: 0, da: 2 * Math.PI }, ...Array.from({ length: 24 }, (_, i) => hole(i * 15, 180)), hole(5, 150)] };
const res = { views: [view] } as unknown as Pick<DrawingResult, "views">;
const call = (tip: Vec2, at: Vec2) => ({ id: "a1", type: "callout", view: "left", tip, at, lines: ["24× Ø10"] }) as unknown as Extract<DrawingAnnotation, { type: "callout" }>;

describe("odkaz popisu přes celý pohled (MO28-67)", () => {
  it("míří na nejbližší díru téže rozteče", () => {
    const a = call([-175, 0], [260, 0]);
    expect(throughHole(view as never, a)).toBe(true);
    const [b] = nearestHoles(res, [a]) as [typeof a];
    expect(b.tip).toEqual([185, 0]);
    expect(b.at).toEqual(a.at);
  });
  it("krátký odkaz a ručně umístěný popis nechá být", () => {
    const a = call([185, 0], [260, 0]);
    expect(nearestHoles(res, [a])[0]).toBe(a);
    const u = { ...call([-175, 0], [260, 0]), placed: "user" } as DrawingAnnotation;
    expect(nearestHoles(res, [u])[0]).toBe(u);
  });
});
