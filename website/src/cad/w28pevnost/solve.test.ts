/** MO28-08: výpočet pevnosti proti ručně spočteným příkladům (tah, ohyb, tlustostěnná trubka, rotující kotouč, ohřátí). */
import * as r from "replicad";
import { beforeAll, describe, expect, it } from "vitest";
import { realKernel } from "../w26drobnosti/real-run";
import { strengthOf } from "./job";
import { tetMesh, vol6, type Surface, type TetMesh, type V3 } from "./mesh";
import { solveModes } from "./modes";
import { solveStatic, type Mat } from "./solve";

const STEEL: Mat = { E: 210_000, nu: 0.3, rho: 7850, alpha: 12e-6 };
function surface(s: r.Shape3D, tol: number): Surface {
  const v: number[] = [];
  const t: number[] = [];
  const f: number[] = [];
  const m = s.mesh({ tolerance: tol, angularTolerance: 0.1 });
  v.push(...m.vertices);
  t.push(...m.triangles);
  m.faceGroups.forEach((g, k) => {
    for (let i = 0; i < g.count; i += 3) f[(g.start + i) / 3] = k;
  });
  return { v, t, f };
}
/** čísla ploch, jejichž střed splní podmínku */
const faces = (s: r.Shape3D, ok: (c: V3) => boolean) => s.faces.flatMap((q, i) => (ok([q.center.x, q.center.y, q.center.z]) ? [i] : []));
const good = (m: TetMesh) => {
  for (let e = 0; e < m.el.length; e += 10) expect(vol6(m.x, m.el[e], m.el[e + 1], m.el[e + 2], m.el[e + 3])).toBeGreaterThan(0);
};

beforeAll(async () => void (await realKernel()), 60_000);

describe("pevnost", { timeout: 120_000 }, () => {
  const bar = () => r.makeBox([0, 0, 0], [100, 10, 10]) as unknown as r.Shape3D;

  it("tah: napětí F/A a prodloužení FL/EA", () => {
    const s = bar();
    const m = tetMesh(surface(s, 0.05), 4);
    good(m);
    expect(m.volume).toBeCloseTo(10_000, 4);
    const x0 = faces(s, (c) => c[0] < 1e-6);
    const y0 = faces(s, (c) => c[1] < 1e-6);
    const z0 = faces(s, (c) => c[2] < 1e-6);
    const res = solveStatic(m, STEEL, [x0, y0, z0].map((f) => ({ faces: f, slide: true })), { force: [{ faces: faces(s, (c) => c[0] > 99.999), f: [5000, 0, 0] }] });
    expect(res.vmMax.v).toBeCloseTo(50, 4);
    expect(Math.min(...res.vm)).toBeCloseTo(50, 4);
    expect(Math.max(...Array.from({ length: m.x.length / 3 }, (_, i) => res.u[3 * i]))).toBeCloseTo((5000 * 100) / (100 * 210_000), 7);
    expect(res.reaction[0]).toBeCloseTo(-5000, 3);
    expect(res.error).toBeLessThan(1e-6);
  });

  it("ohyb vetknutého nosníku: průhyb FL³/3EI se smykem a napětí M/W", () => {
    const s = bar();
    const m = tetMesh(surface(s, 0.05), 3.4);
    const res = solveStatic(m, STEEL, [{ faces: faces(s, (c) => c[0] < 1e-6) }], { force: [{ faces: faces(s, (c) => c[0] > 99.999), f: [0, 0, -100] }] });
    const I = 10 ** 4 / 12;
    const w = (100 * 100 ** 3) / (3 * 210_000 * I) + (100 * 100) / ((5 / 6) * 100 * (210_000 / 2.6));
    expect(res.uMax.v / w).toBeGreaterThan(0.985);
    expect(res.uMax.v / w).toBeLessThan(1.01);
    // uprostřed délky na horním vlákně M/W = 100·50·6/1000
    let best = [Infinity, 0];
    for (let i = 0; i < m.corners; i++) {
      const d = Math.hypot(m.x[3 * i] - 50, m.x[3 * i + 1] - 5, m.x[3 * i + 2] - 10);
      if (d < best[0]) best = [d, i];
    }
    const x = m.x[3 * best[1]];
    expect(res.s[6 * best[1]] / (((100 - x) * 100 * 6) / 1000)).toBeCloseTo(1, 1);
    expect(res.reaction[2]).toBeCloseTo(100, 4);
  });

  it("tlustostěnná trubka s vnitřním tlakem (Lamé)", () => {
    const s = (r.makeCylinder(40, 20) as unknown as r.Solid).cut(r.makeCylinder(20, 20) as never) as unknown as r.Shape3D;
    const quarter = s.intersect(r.makeBox([0, 0, 0], [50, 50, 20]) as never) as unknown as r.Shape3D;
    const m = tetMesh(surface(quarter, 0.02), 3);
    good(m);
    expect(m.volume / ((Math.PI * (1600 - 400) * 20) / 4)).toBeCloseTo(1, 2);
    const at = (n: V3) => quarter.faces.flatMap((q, i) => (String(q.geomType) === "PLANE" && Math.abs(q.normalAt().x * n[0] + q.normalAt().y * n[1] + q.normalAt().z * n[2]) > 0.99 && Math.abs(q.center.x * n[0] + q.center.y * n[1] + q.center.z * n[2]) < 1e-6 ? [i] : []));
    const inner = quarter.faces.flatMap((q, i) => (/^CYL/.test(String(q.geomType)) && Math.hypot(q.center.x, q.center.y) < 25 ? [i] : []));
    const res = solveStatic(m, STEEL, [at([1, 0, 0]), at([0, 1, 0]), at([0, 0, 1])].map((f) => ({ faces: f, slide: true })), { pressure: [{ faces: inner, p: 100 }] });
    // obvodové napětí uvnitř p (R² + r²)/(R² − r²) = 166,67; radiální −100; volné konce
    const hoop = (100 * (1600 + 400)) / 1200;
    const vm = Math.sqrt(hoop ** 2 + 100 ** 2 + hoop * 100);
    expect(res.vmMax.v / vm).toBeGreaterThan(0.95);
    expect(res.vmMax.v / vm).toBeLessThan(1.05);
    expect(Math.hypot(m.x[3 * res.vmMax.at], m.x[3 * res.vmMax.at + 1])).toBeCloseTo(20, 1);
  });

  it("rotující kotouč s dírou: obvodové napětí u díry", () => {
    const s = (r.makeCylinder(100, 6) as unknown as r.Solid).cut(r.makeCylinder(25, 6) as never) as unknown as r.Shape3D;
    const quarter = s.intersect(r.makeBox([0, 0, 0], [101, 101, 6]) as never) as unknown as r.Shape3D;
    const m = tetMesh(surface(quarter, 0.05), 4);
    const plane = (k: 0 | 1 | 2) => quarter.faces.flatMap((q, i) => (String(q.geomType) === "PLANE" && Math.abs([q.center.x, q.center.y, q.center.z][k]) < 1e-6 ? [i] : []));
    const w = 1000;
    const res = solveStatic(m, STEEL, [plane(0), plane(1), plane(2)].map((f) => ({ faces: f, slide: true })), { spin: { p: [0, 0, 0], d: [0, 0, 1], w } });
    const rho = 7850e-12;
    const hoop = ((rho * w ** 2) / 4) * ((3 + 0.3) * 100 ** 2 + (1 - 0.3) * 25 ** 2);
    expect(res.vmMax.v / hoop).toBeGreaterThan(0.96);
    expect(res.vmMax.v / hoop).toBeLessThan(1.04);
  });

  it("volné ohřátí nedělá napětí, jen prodloužení αLΔT; nezachycený díl výpočet odmítne", () => {
    const s = bar();
    const m = tetMesh(surface(s, 0.05), 5);
    const sup = [0, 1, 2].map((k) => ({ faces: faces(s, (c) => Math.abs(c[k]) < 1e-6), slide: true }));
    const res = solveStatic(m, STEEL, sup, { dT: 100 });
    expect(res.vmMax.v).toBeLessThan(1e-3);
    expect(Math.max(...res.u)).toBeCloseTo(12e-6 * 100 * 100, 6);
    expect(() => solveStatic(m, STEEL, [sup[0]], { force: [{ faces: sup[1].faces, f: [0, 10, 0] }] })).toThrow();
  });

  it("krut hřídele: napětí 16M/πd³ a zkroucení ML/GJ", () => {
    const s = r.makeCylinder(10, 80, [0, 0, 0], [1, 0, 0]) as unknown as r.Shape3D;
    const m = tetMesh(surface(s, 0.02), 4);
    const M = 200_000;
    const res = solveStatic(m, STEEL, [{ faces: faces(s, (c) => c[0] < 1e-6) }], { moment: [{ faces: faces(s, (c) => c[0] > 79.999), m: [M, 0, 0] }] });
    const tau = (16 * M) / (Math.PI * 20 ** 3);
    expect(res.vmMax.v / (tau * Math.sqrt(3))).toBeGreaterThan(0.97);
    expect(res.vmMax.v / (tau * Math.sqrt(3))).toBeLessThan(1.04);
    const twist = (M * 80) / ((210_000 / 2.6) * ((Math.PI * 20 ** 4) / 32));
    expect(res.uMax.v / (twist * 10)).toBeCloseTo(1, 1);
    expect(Math.hypot(...res.reaction)).toBeLessThan(1);
  });

  it("vlastní kmity: vetknutý nosník a volná tyč (Euler–Bernoulli, podélná vlna)", () => {
    const s = r.makeBox([0, 0, 0], [200, 10, 6]) as unknown as r.Shape3D;
    const m = tetMesh(surface(s, 0.05), 5);
    const c = Math.sqrt(210_000 / 7850e-12);
    const beam = (k: number, h: number) => ((k / 200) ** 2 * c * h) / Math.sqrt(12) / (2 * Math.PI);
    const held = solveModes(m, STEEL, [{ faces: faces(s, (q) => q[0] < 1e-6) }], 4);
    expect(held.free).toBe(false);
    const want = [beam(1.8751, 6), beam(1.8751, 10), beam(4.6941, 6), beam(4.6941, 10)];
    held.modes.forEach((q, i) => {
      expect(q.f / want[i]).toBeGreaterThan(0.975);
      expect(q.f / want[i]).toBeLessThan(1.015);
    });
    const free = solveModes(m, STEEL, [], 3);
    expect(free.free).toBe(true);
    expect(free.modes[0].f / beam(4.73, 6)).toBeGreaterThan(0.975);
    expect(free.modes[0].f / beam(4.73, 6)).toBeLessThan(1.01);
  });
});

describe("síla na tenkostěnnou plochu", () => {
  it("výslednice jde skutečným těžištěm: pásnice se stojinou se jen protáhne", { timeout: 120_000 }, () => {
    // T průřez 50 × 8 + 2 × 24 mm, délka 60 mm; bez příčného smršťování je posun N·L/(E·A)
    const o: [number, number][] = [[-25, 0], [-1, 0], [1, 0], [25, 0], [25, 8], [1, 8], [1, 32], [-1, 32], [-1, 8], [-25, 8]];
    const v = [0, 60].flatMap((x) => o.flatMap(([a, b]) => [x, a, b]));
    const t: number[] = [];
    const f: number[] = [];
    for (const [a, b, c] of [[0, 1, 8], [0, 8, 9], [1, 2, 5], [1, 5, 8], [2, 3, 4], [2, 4, 5], [8, 5, 6], [8, 6, 7]]) t.push(a, c, b, 10 + a, 10 + b, 10 + c), f.push(0, 1);
    for (let i = 0; i < 10; i++) {
      const j = (i + 1) % 10;
      t.push(i, j, 10 + j, i, 10 + j, 10 + i);
      const q = i < 3 ? 2 : i;
      f.push(q, q);
    }
    const r = strengthOf({ v, t, f, volume: 448 * 60, area: 2 * 448 + 164 * 60 }, { mat: { E: 70_000, nu: 0, rho: 2700 }, supports: [{ faces: [0] }], loads: { force: [{ faces: [1], f: [34_286, 0, 0] }] }, size: 3 } as never);
    const u = (34_286 * 60) / (70_000 * 448);
    expect(Math.abs(r.stat!.u.v / u - 1)).toBeLessThan(0.1);
  });
});
