/** MO28-50 (jeden Ø přes věnec nekruhových konců) a MO28-61 (osy paprskových děr nechají střed volný). */
import { describe, expect, it } from "vitest";
import type { Vec2, Vec3 } from "../types";
import { axisRuns, radialCentre } from "./radial-axes";
import { ringOutline } from "./round-outline";

const rot = (q: Vec2, a: number): Vec2 => [q[0] * Math.cos(a) - q[1] * Math.sin(a), q[0] * Math.sin(a) + q[1] * Math.cos(a)];
const tips = (n: number, w = 10) => Array.from({ length: n }, (_, i) => ([[80, -w], [100, -w], [100, w], [80, w]] as Vec2[]).map((q) => rot(q, (2 * Math.PI * i) / n)));

describe("MO28-50 opsaná kružnice kruhového pole", () => {
  it("největší poloměr, ne šířka obálky", () => {
    expect(ringOutline(tips(22), [0, 0])).toBeCloseTo(Math.hypot(100, 10), 6);
    expect(ringOutline(tips(7), [0, 0])).toBeCloseTo(Math.hypot(100, 10), 6); // lichý počet: obálka není souměrná
  });
  it("obdélník, čtyři patky ani výstředný obrys Ø nemají", () => {
    expect(ringOutline([[[-100, -40], [100, -40], [100, 40], [-100, 40]]], [0, 0])).toBeNull();
    expect(ringOutline([Array.from({ length: 7 }, (_, i) => rot([50, 0], (Math.PI * i) / 3))], [0, 0])).toBeNull(); // šestihran
    expect(ringOutline(tips(4), [0, 0])).toBeCloseTo(Math.hypot(100, 10), 6); // kříž souměrný k osám: rozpětí ramen
    expect(ringOutline(tips(4).map((l) => l.map((q) => rot(q, Math.PI / 4))), [0, 0])).toBeNull(); // patky v rozích
    expect(ringOutline(tips(22), [30, 0])).toBeNull();
    expect(ringOutline([...tips(22).slice(0, 8)], [0, 0])).toBeNull(); // jen výseč
  });
});
describe("MO28-61 osy paprskových děr", () => {
  const holes = (n: number) => Array.from({ length: n }, (_, i) => (2 * Math.PI * i) / n).flatMap((t) => [90, 100].map((R) => ({ c: [0, R * Math.cos(t), R * Math.sin(t)] as Vec3, r: 5, a: [0, Math.cos(t), Math.sin(t)] as Vec3 })));
  it("osa protilehlých děr pole se u středu přeruší, kříž čtyř děr ne", () => {
    expect(radialCentre(holes(44))([0, 1, 0], 5, [0, 0, 0])).toBeCloseTo(0, 6);
    expect(radialCentre(holes(4))([0, 1, 0], 5, [0, 0, 0])).toBeNull();
    expect(axisRuns([-100, -90, 90, 100], 0)).toEqual([[-100, -90], [90, 100]]);
    expect(axisRuns([-100, -90, 90, 100], null)).toEqual([[-100, 100]]);
    expect(axisRuns([90, 100], 0)).toEqual([[90, 100]]);
  });
});
