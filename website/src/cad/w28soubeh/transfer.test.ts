/** SI28-10: přestup tepla proti nezávislým vzorcům, přenos tlaku na síť pevnosti proti ručním výpočtům. */
import * as r from "replicad";
import { beforeAll, describe, expect, it } from "vitest";
import { realKernel } from "../w26drobnosti/real-run";
import { tetMesh } from "../w28pevnost/mesh";
import { solveStatic, type Mat } from "../w28pevnost/solve";
import { airAt, rim, sealed } from "./couple";
import { carryOf, H_ERR, inside, outside, recovery } from "./transfer";

const STEEL: Mat = { E: 210_000, nu: 0.3, rho: 7850, alpha: 12e-6 };
beforeAll(async () => void (await realKernel()), 60_000);

type Flat = { v: number[]; t: number[]; f: number[] };
function surface(s: r.Shape3D, tol = 0.05): Flat {
  const m = s.mesh({ tolerance: tol, angularTolerance: 0.1 });
  const f: number[] = [];
  m.faceGroups.forEach((g, k) => {
    for (let i = 0; i < g.count; i += 3) f[(g.start + i) / 3] = k;
  });
  return { v: [...m.vertices], t: [...m.triangles], f };
}
/** tlak p(x, y, z) [MPa] v těžištích povrchových trojúhelníků */
function skin(s: Flat, p: (c: number[]) => number) {
  const x: number[] = [];
  const q: number[] = [];
  for (let t = 0; t < s.f.length; t++) {
    const c = [0, 1, 2].map((k) => (s.v[3 * s.t[3 * t] + k] + s.v[3 * s.t[3 * t + 1] + k] + s.v[3 * s.t[3 * t + 2] + k]) / 3);
    x.push(...c);
    q.push(p(c));
  }
  return { x, f: [...s.f], p: q, r: q.map(() => 50) };
}

describe("přestup tepla", () => {
  it("vlastnosti vody a vzduchu sedí s tabulkami", () => {
    expect(carryOf({ kind: "water" }, 20)!.k).toBeCloseTo(0.598, 2);
    expect(carryOf({ kind: "water" }, 80)!.k).toBeCloseTo(0.67, 2);
    expect(carryOf({ kind: "air" }, 20)!.k).toBeCloseTo(0.0257, 3);
    expect(carryOf({ kind: "liquid" }, 20)).toBeNull();
    expect(recovery(0, 100, carryOf({ kind: "air" }, 0)!)).toBeCloseTo(4.43, 1);
  });
  it("válec napříč proudem: proti Hilpertovi a Churchillovi nejvýš o deklarovanou nejistotu a 10 % jejich rozptylu", () => {
    const air = carryOf({ kind: "air" }, 20)!;
    for (const [v, d] of [[2, 0.01], [10, 0.02], [30, 0.05]]) {
      const re = (1.204 * v * d) / 1.82e-5;
      const pr = (1.82e-5 * air.cp) / air.k;
      const [C, m] = re < 4000 ? [0.683, 0.466] : re < 40_000 ? [0.193, 0.618] : [0.027, 0.805];
      const nu = (outside(v, (Math.PI * d) / 2, 1.204, 1.82e-5, air).h * d) / air.k; // délka = povrch / obvod průmětu = πd/2
      expect(Math.abs(nu / (C * re ** m * Math.cbrt(pr)) - 1)).toBeLessThan(H_ERR.outside);
      const cb = 0.3 + ((0.62 * Math.sqrt(re) * Math.cbrt(pr)) / (1 + (0.4 / pr) ** (2 / 3)) ** 0.25) * (1 + (re / 282_000) ** 0.625) ** 0.8;
      expect(Math.abs(nu / cb - 1)).toBeLessThan(H_ERR.outside + 0.1);
    }
  });
  it("trubka: turbulentně do 25 % od Dittuse a Boeltera, laminárně Nu → 3,66", () => {
    const c = carryOf({ kind: "water" }, 20)!;
    const re = (998 * 2 * 0.01) / 1e-3;
    const pr = (1e-3 * c.cp) / c.k;
    expect(Math.abs(inside(2, 0.01, 2, 998, 1e-3, c).h / ((0.023 * re ** 0.8 * pr ** 0.4 * c.k) / 0.01) - 1)).toBeLessThan(0.25);
    expect((inside(0.001, 0.01, 50, 998, 1e-3, c).h * 0.01) / c.k).toBeCloseTo(3.66, 1);
  });
  it("vzduch ve výšce: 3000 m podle standardní atmosféry", () => {
    const a = airAt(3000);
    expect(a.rho).toBeCloseTo(0.909, 2);
    expect(a.t).toBeCloseTo(-4.5, 1);
    expect(a.mu * 1e5).toBeCloseTo(1.694, 2);
  });
});

describe("přenos tlaku na díl", { timeout: 120_000 }, () => {
  it("tlak rostoucí s hloubkou = vztlak ρgV v reakci (Archimédes)", () => {
    const s = surface(r.makeCylinder(10, 40, [0, 0, 0], [0, 0, 1]) as unknown as r.Shape3D, 0.02);
    const g = 1e-3; // MPa/mm
    const m = tetMesh(s, 5);
    const base = new Set(s.f.filter((_, t) => [0, 1, 2].every((k) => s.v[3 * s.t[3 * t + k] + 2] < 1e-6)));
    const out = solveStatic(m, STEEL, [{ faces: [...base] }], { skin: skin(s, (c) => g * (40 - c[2])) });
    const R = out.reaction;
    expect(R[2]).toBeCloseTo(-g * m.volume, 0);
    expect(Math.abs(R[2] / (g * m.volume) + 1)).toBeLessThan(0.02);
    expect(Math.hypot(R[0], R[1])).toBeLessThan(0.02 * g * m.volume);
  });
  it("uzavřená dutina se pozná, obvod průmětu kvádru sedí", () => {
    const box = r.makeBox([0, 0, 0], [30, 20, 10]) as unknown as r.Shape3D;
    const hollow = (r.makeBox([0, 0, 0], [30, 20, 10]) as unknown as r.Shape3D & { cut: (o: unknown) => r.Shape3D }).cut(r.makeBox([5, 5, 3], [25, 15, 7]));
    const flat = (q: Flat) => q.t.flatMap((i) => [q.v[3 * i], q.v[3 * i + 1], q.v[3 * i + 2]]);
    const [a, b] = [surface(box), surface(hollow)];
    expect(sealed(flat(a), a.f).size).toBe(0);
    expect(sealed(flat(b), b.f).size).toBe(6);
    expect(rim(flat(a), [1, 0, 0])).toBeCloseTo(60, 6);
    expect(rim(flat(a), [0, 0, -1])).toBeCloseTo(100, 6);
  });
});
