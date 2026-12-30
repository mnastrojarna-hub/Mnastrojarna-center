/** MO28-60: úzké žebro přes dlouhý oblouk nesmí padnout mezi vzorky zakrytí. */
import * as r from "replicad";
import { beforeAll, describe, expect, it } from "vitest";
import { meshHide } from "../w28motor/mesh-hide";
import { testKit } from "../w26vykres/testkit";
import { visibilityNodes } from "./crossings";

beforeAll(async () => void (await testKit()), 120_000);

describe("MO28-60 zakrytí mezi vzorky", () => {
  it("dílky čáry dělí každé křížení", () => {
    const n = visibilityNodes([[[0, 0], [100, 0]], [[40, -5], [40, 5]], [[41.5, -5], [41.5, 5]], [[0, 9], [100, 9]]], 0.1);
    expect(n[0]).toEqual([0, 0.4, 0.415, 1]);
    expect(n[3]).toEqual([0, 1]);
  });
  it("kružnice za úzkým žebrem je přerušená a žebro končí na okraji náboje", () => {
    // věnec, za ním širší kroužek; před kroužkem žebro 2 mm, jeho kořen kryje čelo náboje
    const tube = (ro: number, ri: number, x: number, l: number) => (r.makeCylinder(ro, l, [x, 0, 0], [1, 0, 0]) as r.Shape3D).cut(r.makeCylinder(ri, l, [x, 0, 0], [1, 0, 0]) as r.Shape3D) as r.Shape3D;
    const rib = r.makeBox([20, -1, 195], [30, 1, 480]) as r.Shape3D;
    const s = r.makeCompound([tube(200, 190, 0, 40), tube(500, 470, 0, 40), rib, tube(330, 320, 60, 10)] as never) as unknown as r.Shape3D;
    const v = meshHide(s, { d: [-1, 0, 0], x: [0, -1, 0] }).visible;
    const num = (p: string) => (p.match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g) ?? []).map(Number);
    const ends = v.filter((p) => p.includes("L") && !p.includes("A")).map(num).filter((q) => q.length === 4 && Math.abs(Math.abs(q[0]) - 1) < 1e-3 && Math.abs(q[0] - q[2]) < 1e-3);
    expect(ends).toHaveLength(2);
    for (const q of ends) expect(Math.min(Math.abs(q[1]), Math.abs(q[3]))).toBeCloseTo(200, 0);
    // oblouky kroužku R 330 a R 320 nikde neprocházejí x = 0 nahoře
    for (const p of v.filter((q) => q.includes("A"))) {
      const m = num(p);
      const R = Math.hypot(m[0], m[1]);
      if (Math.abs(R - 330) > 0.5 && Math.abs(R - 320) > 0.5) continue;
      expect(Math.hypot(m[0] - 0, m[1] + R)).toBeGreaterThan(0.9);
    }
    expect(v.filter((q) => q.includes("A")).map(num).filter((m) => Math.abs(Math.hypot(m[0], m[1]) - 330) < 0.5 && Math.abs(Math.abs(m[0]) - 1) < 0.1).length).toBeGreaterThan(0);
  });
});
