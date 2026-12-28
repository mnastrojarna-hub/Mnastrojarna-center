/** MO28 (zkouška velké sestavy): kružnice vrácená jádrem dvakrát dokola a odkaz rámečku tolerance mimo vlastní rámeček. */
import { describe, expect, it } from "vitest";
import { pathToEntities, pathToPolys } from "../drawing";
import { gdtLeaderFrom } from "../w27znacky/kresba";

const PUL = "A 5.5 5.5 0 0 1 -201.56407 73.36332 A 5.5 5.5 0 0 1 -211.90069 77.12554";
describe("MO28 – výkres", () => {
  it("kružnice obkreslená dvakrát (720°) je jedna kružnice bez tětivy", () => {
    const once = pathToPolys(`M -211.90069 77.12554 ${PUL} Z`);
    const twice = pathToPolys(`M -211.90069 77.12554 ${PUL} ${PUL} Z`);
    expect(twice).toEqual(once);
    expect(twice).toHaveLength(1);
    expect(Math.abs(twice[0].arc!.da)).toBeCloseTo(2 * Math.PI, 4);
    const pts = twice[0].pts;
    const longest = Math.max(...pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1])));
    expect(longest).toBeLessThan(2);
    expect(pathToEntities(`M -211.90069 77.12554 ${PUL} ${PUL} Z`, false).filter((e) => e.t !== "line")).toHaveLength(1);
  });
  it("odkaz rámečku tolerance vychází z bližšího konce, nad / pod rámečkem z jeho okraje", () => {
    expect(gdtLeaderFrom([100, 50], [80, 90], 30, 7)).toEqual([100, 53.5]);
    expect(gdtLeaderFrom([100, 50], [160, 90], 30, 7)).toEqual([130, 53.5]);
    expect(gdtLeaderFrom([100, 50], [115, 90], 30, 14)).toEqual([115, 64]);
    expect(gdtLeaderFrom([100, 50], [115, 20], 30, 7)).toEqual([115, 50]);
  });
});
