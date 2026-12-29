import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import { testKit } from "../w26vykres/testkit";
import { volumeChange } from "./volume-change";

/** VE28-09: změna objemu po rozdílu jen ze změněných ploch = rozdíl celých objemů */
describe("změna objemu po rozdílu", () => {
  beforeAll(async () => void (await testKit()));
  const ring = () => r.makeCylinder(60, 40).cut(r.makeCylinder(50, 40)) as r.Shape3D;
  it("výřez, otvor i kulový důlek; beze změny přesně nula", () => {
    const a = ring();
    for (const tool of [r.makeCylinder(5, 200, [0, 0, 20], [1, 0, 0]), r.makeSphere(8).translate([55, 0, 40]), r.makeBaseBox(20, 20, 10).translate([55, 0, 30])]) {
      const cut = a.clone().cut(tool as r.Shape3D) as r.Shape3D;
      expect(volumeChange(a.wrapped, cut.wrapped) / (r.measureVolume(a) - r.measureVolume(cut))).toBeCloseTo(1, 4);
    }
    const far = a.clone().cut(r.makeBaseBox(5, 5, 5).translate([200, 0, 0]) as r.Shape3D) as r.Shape3D;
    expect(volumeChange(a.wrapped, far.wrapped)).toBe(0);
    // dotyk: válec přesně v otvoru nic neubere
    const touch = a.clone().cut(r.makeCylinder(50, 40)) as r.Shape3D;
    expect(Math.abs(volumeChange(a.wrapped, touch.wrapped))).toBeLessThan(1e-6);
  });
});
