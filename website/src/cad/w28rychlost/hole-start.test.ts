/** MO28-105: rychlý důkaz „díra začíná ve vzduchu“ nikdy neodporuje přesnému dotazu na těleso a u běžných děr rozhodne. */
import * as r from "replicad";
import { beforeAll, describe, expect, it } from "vitest";
import type { Vec3 } from "../types";
import { testKit } from "../w26vykres/testkit";
import { startsInAir } from "./hole-start";
import { facing } from "./facing";

beforeAll(async () => void (await testKit()), 60_000);
const exact = (s: r.Shape3D, p: Vec3, up: Vec3, lift: number) => r.measureDistanceBetween(r.makeVertex([p[0] + up[0] * lift, p[1] + up[1] * lift, p[2] + up[2] * lift]) as never, s) >= 1e-7;

describe("začátek díry ve vzduchu", () => {
  it("příruba, stupňovitý hřídel, vnitřní dutina i stěna 0,1 mm nad dírou: shoda s přesným dotazem", () => {
    const ring = r.makeCylinder(60, 12).cut(r.makeCylinder(30, 12)).fuse(r.makeCylinder(40, 30, [0, 0, 12]).cut(r.makeCylinder(30, 30, [0, 0, 12]))) as r.Shape3D;
    const hollow = ring.fuse(r.makeBox([-60, -60, -40], [60, 60, 0]).cut(r.makeBox([-20, -20, -30], [20, 20, -10])) as r.Shape3D) as r.Shape3D;
    const roof = r.makeBox([0, 0, 0], [20, 20, 10]).cut(r.makeBox([5, -1, 5], [15, 21, 5.1])) as r.Shape3D;
    let fast = 0;
    const cases: [r.Shape3D, Vec3, Vec3][] = [
      ...[0, 40, 111, 200].map((a): [r.Shape3D, Vec3, Vec3] => [ring, [50 * Math.cos(a), 50 * Math.sin(a), 12], [0, 0, 1]]),
      [ring, [50, 0, 12], [0, 0, -1]], // obráceně – bod v materiálu
      [ring, [50, 0, 6], [0, 0, 1]], // uvnitř
      [ring, [40, 0, 12], [0, 0, 1]], // v koutě
      [ring, [60, 0, 12], [0, 0, 1]], // na hraně
      [ring, [0, 60, 6], [0, 1, 0]], // válcová plocha ven
      [ring, [0, 30, 6], [0, -1, 0]], // vnitřní válec
      [ring, [80, 0, 12], [0, 0, 1]], // mimo těleso
      [hollow, [0, 0, -30], [0, 0, 1]], // dno dutiny
      [hollow, [0, 0, -30], [0, 0, -1]],
      [roof, [10, 10, 5], [0, 0, 1]], // nad plochou je 0,1 mm vzduch a pak zase materiál
      [roof, [10, 10, 10], [0, 0, 1]],
    ];
    for (const [s, p, up] of cases)
      for (const lift of [0.05, 0.2]) {
        const solid = (s as unknown as { solids?: r.Shape3D[] }).solids?.[0] ?? s;
        if (!startsInAir([solid], [p], up, lift)) continue;
        fast++;
        expect(exact(solid, p, up, lift), JSON.stringify([p, up, lift])).toBe(true);
      }
    expect(fast).toBeGreaterThanOrEqual(15);
    const row = [0, 1, 2, 3, 4, 5].map((k): Vec3 => [50 * Math.cos(k), 50 * Math.sin(k), 12]);
    const solid = (ring as unknown as { solids?: r.Shape3D[] }).solids?.[0] ?? ring;
    expect(startsInAir([solid], row, [0, 0, 1], 0.2)).toBe(true);
    expect(startsInAir([solid], [...row, [50, 0, 6]], [0, 0, 1], 0.2)).toBe(false);
  });
  it("rovina kolmo ke směru se pozná bez těžiště", () => {
    const box = r.makeBox([0, 0, 0], [10, 20, 30]) as unknown as r.Shape3D;
    expect(box.faces.filter((f) => facing(f, [1, 0, 0])).map((f) => Math.round(f.center.x)).sort()).toEqual([0, 10]);
  });
});
