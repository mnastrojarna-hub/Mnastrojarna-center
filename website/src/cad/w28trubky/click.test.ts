/** TR28-01 – klik ve 3D okně: průmět tam a zpět pro rovnoběžný i perspektivní pohled, náhled trubky */
import { describe, expect, it } from "vitest";
import type { Vec3 } from "../types";
import { bestPlane, planeMap, snapIn, tubeMesh, type Project } from "./click";
import { tubeSpec } from "./spec";

/** kamera v bodě (r·směr) mířící do počátku, okno 1000 × 800 */
const cam = (dir: Vec3, persp: boolean): Project => {
  const n = Math.hypot(...dir);
  const f = dir.map((x) => x / n) as Vec3;
  const h = Math.hypot(f[0], f[1]);
  const u: Vec3 = [-f[1] / h, f[0] / h, 0];
  const v: Vec3 = [-f[2] * u[1], f[2] * u[0], f[0] * u[1] - f[1] * u[0]];
  return (p) => {
    const d = (a: Vec3) => a[0] * p[0] + a[1] * p[1] + a[2] * p[2];
    const w = persp ? 1500 / (1500 - d(f)) : 1;
    const q = { x: 500 + d(u) * w, y: 400 - d(v) * w };
    return q.x < 0 || q.x > 1000 || q.y < 0 || q.y > 800 || w < 0 ? null : q;
  };
};
describe("klik do roviny", () => {
  it.each([[false], [true]])("perspektiva %s: bod roviny se z obrazovky vrátí přesně", (persp) => {
    const c = cam([1, 1.4, 0.8], persp);
    for (const [pl, p] of [["XY", [120, -60, 40]], ["XZ", [-80, 30, 90]], ["YZ", [25, 70, -110]]] as const) {
      const o: Vec3 = pl === "XY" ? [0, 0, 40] : pl === "XZ" ? [0, 30, 0] : [25, 0, 0];
      const s = c(p as unknown as Vec3)!;
      const got = planeMap(c, pl, o, 200)!.at(s.x, s.y);
      p.forEach((x, i) => expect(got[i]).toBeCloseTo(x, 6));
    }
  });
  it("pohled podél roviny se pozná, nabídne se rovina, na kterou je vidět", () => {
    expect(planeMap(cam([1, 0.001, 0.02], false), "XY", [0, 0, 0], 200)!.flat).toBe(true);
    expect(bestPlane(cam([1, 0.1, 0.1], false), [0, 0, 0], 200)).toBe("YZ");
    expect(bestPlane(cam([0.1, 0.1, 1], false), [0, 0, 0], 200)).toBe("XY");
    expect(planeMap(() => null, "XY", [0, 0, 0], 200)).toBeNull();
    expect(snapIn([12.4, 7.7, 33.3], "XZ", 5)).toEqual([10, 7.7, 35]);
  });
  it("náhled má rozměr trubky", () => {
    const s = tubeSpec({ outer: 30, inner: 26, radius: 90, path: "0 0 0; 0 0 200; 200 0 200" });
    const m = tubeMesh(s.path, s.sec, 0);
    const z = m.positions.filter((_, i) => i % 3 === 2);
    expect(Math.max(...z)).toBeCloseTo(215, 6);
    expect(Math.max(...m.indices)).toBeLessThan(m.positions.length / 3);
  });
});
