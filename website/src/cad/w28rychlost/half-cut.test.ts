/** Ověření řezu z ploch: správný řez projde, neúplný nebo neprovedený ne. */
import * as r from "replicad";
import { beforeAll, describe, expect, it } from "vitest";
import type { Vec3 } from "../types";
import { testKit } from "../w26vykres/testkit";
import { cutawaySure } from "./half-cut";

beforeAll(async () => void (await testKit()), 60_000);
const FAR = 500;
const box = (lo: Vec3, hi: Vec3) => r.makeBox(lo, hi) as unknown as r.Shape3D;

describe("řez výkresu ověřený z ploch", () => {
  it("polovina i čtvrtina příruby s dírami", () => {
    let part = (r.makeCylinder(60, 12) as r.Shape3D).fuse(r.makeCylinder(40, 40) as r.Shape3D).cut(r.makeCylinder(30, 40) as r.Shape3D) as r.Shape3D;
    for (let i = 0; i < 8; i++) part = part.cut(r.makeCylinder(4, 12, [50 * Math.cos(i * 0.785 + 0.2), 50 * Math.sin(i * 0.785 + 0.2), 0]) as r.Shape3D) as r.Shape3D;
    const areas: { lo: Vec3; hi: Vec3 }[] = [
      { lo: [-FAR, 0, -FAR], hi: [FAR, FAR, FAR] },
      { lo: [-FAR, -FAR, -FAR], hi: [FAR, 5, FAR] },
      { lo: [0, 0, -FAR], hi: [FAR, FAR, FAR] },
    ];
    for (const a of areas) {
      const out = part.clone().cut(box(a.lo, a.hi)) as r.Shape3D;
      expect(cutawaySure(part, out, a)).toBe(true);
      expect(cutawaySure(part, part.clone() as r.Shape3D, a)).toBe(false); // neřezané
      // ztracená díra: řez téhož tvaru bez jedné díry
      const lost = out.clone().fuse(r.makeCylinder(4, 12, [50 * Math.cos(4 * 0.785 + 0.2), 50 * Math.sin(4 * 0.785 + 0.2), 0]) as r.Shape3D) as r.Shape3D;
      if (a === areas[0]) expect(cutawaySure(part, lost, a)).toBe(false);
    }
  });
  it("rovina v ploše tělesa se nerozhoduje", () => {
    const b = box([0, 0, 0], [10, 10, 10]).cut(box([-1, -1, 4], [5, 11, 11])) as r.Shape3D;
    const a = { lo: [-FAR, -FAR, 4] as Vec3, hi: [FAR, FAR, FAR] as Vec3 };
    expect(cutawaySure(b, b.clone().cut(box(a.lo, a.hi)) as r.Shape3D, a)).toBe(false);
  });
});
