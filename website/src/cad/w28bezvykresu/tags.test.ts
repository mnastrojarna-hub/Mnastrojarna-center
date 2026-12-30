import { describe, expect, it } from "vitest";
import { placeTags, tagPoint, wrapFacts, type Spot, type Tag } from "./tags";

const hit = (a: { lx: number; ly: number; w: number; h: number }, b: typeof a) => a.lx < b.lx + b.w && a.lx + a.w > b.lx && a.ly < b.ly + b.h && a.ly + a.h > b.ly;

describe("popisky údajů ve 3D (BD28-05)", () => {
  it("popisky se nepřekrývají, drží se v okně a nezakrývají svůj bod", () => {
    const spots: Spot[] = Array.from({ length: 14 }, (_, i) => ({ id: `t${i}`, x: 120 + (i % 5) * 35, y: 150 + Math.floor(i / 5) * 25, w: 110, h: 23 }));
    const out = placeTags(spots, { w: 390, h: 420 });
    expect(out.length).toBeGreaterThan(8);
    out.forEach((a, i) => {
      expect(a.lx >= 0 && a.ly >= 0 && a.lx + a.w <= 390 && a.ly + a.h <= 420).toBe(true);
      expect(a.x > a.lx && a.x < a.lx + a.w && a.y > a.ly && a.y < a.ly + a.h).toBe(false);
      out.slice(i + 1).forEach((b) => expect(hit(a, b)).toBe(false));
    });
    expect(placeTags(spots, { w: 60, h: 40 })).toEqual([]);
    // kostka pohledu v rohu: popisek se jí vyhne
    const cube = { x: 230, y: 0, w: 160, h: 160 };
    const near = placeTags([{ id: "a", x: 225, y: 100, w: 90, h: 23 }], { w: 390, h: 420 }, [cube]);
    expect(near.length).toBe(1);
    expect(hit(near[0], { lx: cube.x, ly: cube.y, w: cube.w, h: cube.h })).toBe(false);
  });
  it("díra se popisuje u ústí blíž pohledu, odvrácená rovina se pozná", () => {
    const t = (at: Tag["at"]): Tag => ({ id: "t", group: "holes", faces: [1], lines: ["H7"], at });
    const hole = t({ o: [5, 5, 0], d: [0, 0, 1], r: 4, h: [0, 20], inner: true });
    expect(tagPoint(hole, [0.5, 0, 0.8]).p).toEqual([5, 5, 20]);
    expect(tagPoint(hole, [0.5, 0, -0.8]).p).toEqual([5, 5, 0]);
    expect(tagPoint(t({ o: [0, 0, 0], d: [0, 0, 1], r: 4, h: [0, 20], inner: false }), [1, 0, 0]).p).toEqual([4, 0, 10]);
    expect(tagPoint(t({ p: [0, 0, 0], n: [0, 0, -1] }), [0, 0, 1]).back).toBe(true);
  });
  it("dlouhý údaj se zalomí mezi údaji", () => {
    expect(wrapFacts("Ø10 H7 · Ra 1,6 · poloha Ø0,1 A B C")).toEqual(["Ø10 H7 · Ra 1,6", "poloha Ø0,1 A B C"]);
  });
});
