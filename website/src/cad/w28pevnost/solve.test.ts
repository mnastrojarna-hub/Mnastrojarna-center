/** MO28-08: výpočet pevnosti proti ručně spočteným příkladům (tah, ohyb, tlustostěnná trubka, rotující kotouč, ohřátí). */
import { readFileSync } from "node:fs";
import * as r from "replicad";
import { beforeAll, describe, expect, it } from "vitest";
import { buildDoc } from "../build";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { realKernel, runReal } from "../w26drobnosti/real-run";
import { strengthOf, surfaceOf } from "./job";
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

  it("píst tlumiče s vidlicí a drážkami: žádný prvek se při převodu sítě nepřeklopí", async () => {
    const text = readFileSync("testdata/letadlo/podvozek/valec-vnitrni.txt", "utf8").split("\n").filter((l) => !/^(výkres|export|stav)/.test(l)).join("\n");
    const ws = new MemoryWorkspace();
    await runReal(text, {}, ws);
    const m = tetMesh(surfaceOf((await buildDoc(ws.present())).mesh!), 16);
    good(m);
    expect(Math.abs(m.volume / 24_630_200 - 1)).toBeLessThan(0.03);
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

describe("tenké stěny a hrany", () => {
  type Q = [number, number];
  /** hranol podél X z obrysu v rovině YZ (trojúhelníky čel zadané), pootočený kolem X */
  const prism = (o: Q[], caps: number[][], L: number, area: number, turn = 0) => {
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const n = o.length;
    const v = [0, L].flatMap((x) => o.flatMap(([a, b]) => [x, a * c - b * s, a * s + b * c]));
    const t: number[] = [];
    const f: number[] = [];
    for (const [a, b, d] of caps) t.push(a, d, b, n + a, n + b, n + d), f.push(0, 1);
    let side = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      t.push(i, j, n + j, i, n + j, n + i);
      f.push(2 + i, 2 + i);
      side += L * Math.hypot(o[j][0] - o[i][0], o[j][1] - o[i][1]);
    }
    return { v, t, f, volume: area * L, area: 2 * area + side };
  };
  const TEE: [Q[], number[][]] = [[[-25, 0], [-1, 0], [1, 0], [25, 0], [25, 8], [1, 8], [1, 32], [-1, 32], [-1, 8], [-25, 8]], [[0, 1, 8], [0, 8, 9], [1, 2, 5], [1, 5, 8], [2, 3, 4], [2, 4, 5], [8, 5, 6], [8, 6, 7]]];
  const pull = (s: ReturnType<typeof prism>, f: V3, nu = 0.33, size = 3) => strengthOf(s, { mat: { E: 70_000, nu, rho: 2700 }, supports: [{ faces: [0] }], loads: { force: [{ faces: [1], f }] }, size } as never).stat!;
  const [N, A, L] = [34_286, 448, 60];

  it("tah pásnice se stojinou: hrany nejsou sražené a mimo vetknutí je všude N/A", { timeout: 120_000 }, () => {
    const r = pull(prism(...TEE, L, A), [N, 0, 0]);
    expect(Math.abs(r.u.v / ((N * L) / (70_000 * A)) - 1)).toBeLessThan(0.02);
    expect(r.clear!.v / (N / A)).toBeGreaterThan(0.99);
    expect(r.clear!.v / (N / A)).toBeLessThan(1.1);
    expect(r.chip).toBeUndefined();
  });
  it("pootočený profil: kde síť hranu srazí, výsledek to řekne", { timeout: 120_000 }, () => {
    const tee: Q[] = [[-20, 0], [-4, 0], [4, 0], [20, 0], [20, 8], [4, 8], [4, 24], [-4, 24], [-4, 8], [-20, 8]];
    const r = pull(prism(tee, TEE[1], L, A, 0.4), [N, 0, 0], 0.33, 4);
    expect(Math.abs(r.u.v / ((N * L) / (70_000 * A)) - 1)).toBeLessThan(0.1);
    if (r.clear!.v > 1.15 * (N / A)) expect(r.chip).toBe(true);
  });
  it("prostý tah a vetknutý nosník z obdélníku: posun a napětí podle vzorců", { timeout: 120_000 }, () => {
    const bar = prism([[-5, -10], [5, -10], [5, 10], [-5, 10]], [[0, 1, 2], [0, 2, 3]], 200, 200);
    const t = pull(bar, [20_000, 0, 0], 0.33, 4);
    expect(Math.abs(t.u.v / ((20_000 * 200) / (70_000 * 200)) - 1)).toBeLessThan(0.02);
    // b 10, výška 20: I = b·h³/12; průhyb F·L³/3EI a smyk 1,2·F·L/GA
    const b = pull(bar, [0, 0, 500], 0.33, 4);
    const I = (10 * 20 ** 3) / 12;
    const w = (500 * 200 ** 3) / (3 * 70_000 * I) + (1.2 * 500 * 200 * 2 * 1.33) / (70_000 * 200);
    expect(Math.abs(b.u.v / w - 1)).toBeLessThan(0.02);
    expect(b.clear!.v / ((500 * 200 * 10) / I)).toBeGreaterThan(0.9);
    expect(b.clear!.v / ((500 * 200 * 10) / I)).toBeLessThan(1.05);
  });
});
