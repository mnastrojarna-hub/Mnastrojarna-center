/** SI28-15: vedení tepla proti řešením známým z teorie (stěna, tyč, válec, chladicí žebro, chladnutí, tepelné napětí). */
import * as r from "replicad";
import { beforeAll, describe, expect, it } from "vitest";
import { realKernel } from "../w26drobnosti/real-run";
import { tetMesh, type Surface, type TetMesh, type V3 } from "../w28pevnost/mesh";
import { freeHold, solveStatic, type Mat } from "../w28pevnost/solve";
import { assemble, steady, transient, type HeatMat } from "./solve";

/** ocel 50 W/(m·K), 7850 kg/m³, 470 J/(kg·K) */
const STEEL: HeatMat = { k: 0.05, rc: 7850e-9 * 470 };
const MECH: Mat = { E: 210_000, nu: 0.3, rho: 7850, alpha: 12e-6 };
const H = 1e-6; // W/(m²·K) → W/(mm²·K)
function surface(s: r.Shape3D, tol: number): Surface {
  const [v, t, f]: number[][] = [[], [], []];
  const m = s.mesh({ tolerance: tol, angularTolerance: 0.1 });
  v.push(...m.vertices);
  t.push(...m.triangles);
  m.faceGroups.forEach((g, k) => {
    for (let i = 0; i < g.count; i += 3) f[(g.start + i) / 3] = k;
  });
  return { v, t, f: f as never };
}
const faces = (s: r.Shape3D, ok: (c: V3) => boolean) => s.faces.flatMap((q, i) => (ok([q.center.x, q.center.y, q.center.z]) ? [i] : []));
/** teplota v uzlu nejblíž bodu a jeho skutečná poloha */
const near = (m: TetMesh, T: ArrayLike<number>, p: V3): { T: number; p: V3 } => {
  let [d, at] = [Infinity, 0];
  for (let i = 0; i < T.length; i++) {
    const q = Math.hypot(m.x[3 * i] - p[0], m.x[3 * i + 1] - p[1], m.x[3 * i + 2] - p[2]);
    if (q < d) [d, at] = [q, i];
  }
  return { T: T[at], p: [m.x[3 * at], m.x[3 * at + 1], m.x[3 * at + 2]] };
};
const every = (m: TetMesh, T: ArrayLike<number>, f: (p: V3) => number): number => {
  let e = 0;
  for (let i = 0; i < T.length; i++) e = Math.max(e, Math.abs(T[i] - f([m.x[3 * i], m.x[3 * i + 1], m.x[3 * i + 2]])));
  return e;
};
const log: string[] = [];
const dev = (what: string, got: number, want: number, max: number) => {
  const d = Math.abs(got / want - 1);
  log.push(`${what}: ${got.toPrecision(6)} / teorie ${want.toPrecision(6)} = ${(100 * d).toFixed(4)} %`);
  expect(d, what).toBeLessThan(max);
};
beforeAll(async () => {
  await realKernel();
  return () => void (process.env.MCAD_VERIFY && console.log(log.join("\n")));
}, 60_000);

describe("vedení tepla", { timeout: 180_000 }, () => {
  const box = (a: number, b: number, c: number) => r.makeBox([0, 0, 0], [a, b, c]) as unknown as r.Shape3D;
  let bar: r.Shape3D;
  let [x0, x1]: number[][] = [];
  beforeAll(() => {
    bar = box(100, 10, 10);
    x0 = faces(bar, (c) => c[0] < 1e-6);
    x1 = faces(bar, (c) => c[0] > 99.999);
  });
  const mesh = (s: r.Shape3D, h: number) => tetMesh(surface(s, 0.02), h);

  it("tyč s danými teplotami: lineární průběh a tok λAΔT/L", () => {
    const m = mesh(bar, 5);
    const s = assemble(m, STEEL, [{ kind: "temp", faces: x0, t: 100 }, { kind: "temp", faces: x1, t: 20 }]);
    const T = steady(s);
    expect(every(m, T, (p) => 100 - 0.8 * p[0])).toBeLessThan(1e-5);
    const [a, b] = s.flow(T);
    dev("tyč, tepelný tok", a, (0.05 * 100 * 80) / 100, 1e-6);
    expect(a + b).toBeCloseTo(0, 5);
  });

  it("stěna: tok z jedné strany, proudění z druhé – odpory v sérii", () => {
    const m = mesh(bar, 5);
    // q = 5000 W/m², h = 50 W/m²K, okolí 20 °C
    const s = assemble(m, STEEL, [{ kind: "flux", faces: x0, q: 5000 * H }, { kind: "conv", faces: x1, h: 50 * H, t: 20 }]);
    const T = steady(s);
    dev("stěna, teplota u proudění", near(m, T, [100, 0, 0]).T, 20 + 5000 / 50, 1e-6);
    dev("stěna, teplota u zdroje", near(m, T, [0, 0, 0]).T, 20 + 5000 / 50 + (5000 * 0.1) / 50, 1e-6);
    // stejné teplo zadané výkonem
    const w = steady(assemble(m, STEEL, [{ kind: "power", faces: x0, p: 0.5 }, { kind: "conv", faces: x1, h: 50 * H, t: 20 }]));
    expect(every(m, w, (p) => 130 - 0.1 * p[0])).toBeLessThan(1e-5);
  });

  it("deska s vlastním zdrojem tepla: parabola q‴L²/8λ", () => {
    const m = mesh(bar, 5);
    const T = steady(assemble(m, STEEL, [{ kind: "temp", faces: [...x0, ...x1], t: 20 }], 10));
    dev("deska se zdrojem, střed", near(m, T, [50, 5, 5]).T - 20, ((10 / 10_000) * 100 ** 2) / (8 * 0.05), 2e-3);
  });

  it("dutý válec: logaritmický průběh a tok 2πλLΔT/ln(r2/r1)", () => {
    const s = (r.makeCylinder(30, 20) as unknown as r.Shape3D).cut(r.makeCylinder(10, 20) as never) as unknown as r.Shape3D;
    const m = mesh(s, 4);
    const f = s.faces.map((q) => q.geomType as string);
    const cyl = f.flatMap((g, i) => (g === "CYLINDRE" || g === "CYLINDER" ? [i] : []));
    const rad = (i: number) => { const p = s.faces[i].pointOnSurface(0.5, 0.5); return Math.hypot(p.x, p.y); };
    const inn = cyl.filter((i) => rad(i) < 20);
    const out = cyl.filter((i) => rad(i) > 20);
    const q = assemble(m, STEEL, [{ kind: "temp", faces: inn, t: 100 }, { kind: "temp", faces: out, t: 20 }]);
    const T = steady(q);
    dev("dutý válec, tok", q.flow(T)[0], (2 * Math.PI * 0.05 * 20 * 80) / Math.log(3), 0.01);
    const at = near(m, T, [20, 0, 10]);
    dev("dutý válec, teplota uprostřed stěny", at.T, 20 + (80 * Math.log(30 / Math.hypot(at.p[0], at.p[1]))) / Math.log(3), 5e-3);
  });

  it("chladicí žebro: cosh m(L − x) / cosh mL a odvedené teplo", () => {
    // žebro 50 × 100 × 2 mm, h = 40, λ = 160 (Bi = hδ/λ ≪ 1), konec bez přestupu
    const AL: HeatMat = { k: 0.16, rc: 2700e-9 * 900 };
    const fin = box(50, 100, 2);
    const m = mesh(fin, 2);
    const base = faces(fin, (c) => c[0] < 1e-6);
    const big = faces(fin, (c) => c[2] < 1e-6 || c[2] > 1.999);
    const s = assemble(m, AL, [{ kind: "temp", faces: base, t: 100 }, { kind: "conv", faces: big, h: 40 * H, t: 20 }]);
    const T = steady(s);
    const mm = Math.sqrt((2 * 40 * H) / (0.16 * 2));
    dev("žebro, teplota konce", near(m, T, [50, 50, 1]).T - 20, 80 / Math.cosh(mm * 50), 1e-3);
    dev("žebro, odvedené teplo", s.flow(T)[0], Math.sqrt(2 * 40 * H * 100 * 0.16 * 200) * 80 * Math.tanh(mm * 50), 2e-3);
  });

  it("chladnutí malého dílu: exp(−hAt/ρcV)", () => {
    const c = box(10, 10, 10);
    const m = mesh(c, 3);
    const all = c.faces.map((_, i) => i);
    const s = assemble(m, STEEL, [{ kind: "conv", faces: all, h: 25 * H, t: 20 }]);
    const tau = (STEEL.rc * 1000) / (25 * H * 600);
    let half = 0;
    const T0 = new Float64Array(s.n).fill(200);
    const q = transient(s, T0, 2 * tau, 0.05, (k) => void (k.t <= tau && (half = k.t)));
    expect(half).toBeGreaterThan(0);
    // Bi = h·(V/A)/λ = 0,0008 – teplota v celém dílu stejná
    dev("chladnutí, čas 2τ", q.T[0] - 20, 180 * Math.exp(-2), 2e-3);
  });

  it("náhlé ohřátí konce tyče: řada pro desku", () => {
    const m = mesh(bar, 3.5);
    const s = assemble(m, STEEL, [{ kind: "temp", faces: x0, t: 100 }]);
    const al = STEEL.k / STEEL.rc; // mm²/s
    const end = (0.2 * 100 ** 2) / al; // Fo = 0,2
    const seen: [number, number][] = [];
    const p: V3 = [50, 5, 5];
    transient(s, new Float64Array(s.n).fill(20), end, 0.1, (k) => void seen.push([k.t, near(m, k.T, p).T]));
    const xx = near(m, s.cap, p).p[0];
    const exact = (t: number) => {
      let v = 0;
      for (let n = 0; n < 200; n++) {
        const b = (n + 0.5) * Math.PI;
        v += (2 / b) * Math.exp((-b * b * al * t) / 100 ** 2) * Math.sin((b * xx) / 100);
      }
      return 100 - 80 * v;
    };
    dev("náhlé ohřátí konce, střed tyče", seen.at(-1)![1] - 20, exact(end) - 20, 0.005);
    expect(Math.max(...seen.map(([t, v]) => (t ? Math.abs(v - exact(t)) : 0)))).toBeLessThan(0.6);
  });

  it("energie: dodané teplo = uložené teplo (ohřev výkonem bez odvodu)", () => {
    const m = mesh(bar, 5);
    const s = assemble(m, STEEL, [{ kind: "power", faces: x0, p: 20 }]);
    const q = transient(s, new Float64Array(s.n).fill(20), 60, 0.2, () => {});
    const stored = q.T.reduce((a, T, i) => a + s.cap[i] * (T - 20), 0);
    dev("ohřev výkonem, uložené teplo", stored, 1200, 1e-5);
  });

  it("tepelné napětí: sevřená tyč −EαΔT, volná tyč bez napětí a s prodloužením αΔTL", () => {
    const m = mesh(bar, 5);
    const temp = new Float64Array(m.x.length / 3).fill(80);
    const [y0, z0] = [faces(bar, (c) => c[1] < 1e-6), faces(bar, (c) => c[2] < 1e-6)];
    const held = solveStatic(m, MECH, [x0, x1, y0, z0].map((f) => ({ faces: f, slide: true })), { temp });
    dev("sevřená tyč, napětí", held.vmMax.v, 210_000 * 12e-6 * 80, 1e-6);
    const free = solveStatic(m, MECH, [], { temp }, freeHold(m));
    expect(free.vmMax.v).toBeLessThan(1e-3);
    const xs = Array.from({ length: m.x.length / 3 }, (_, i) => m.x[3 * i] + free.u[3 * i]);
    dev("volná tyč, prodloužení", Math.max(...xs) - Math.min(...xs) - 100, 12e-6 * 80 * 100, 1e-6);
    // lineární spád teploty podél volné tyče: průhyb bez napětí
    const grad = Float64Array.from({ length: m.x.length / 3 }, (_, i) => 8 * m.x[3 * i + 2]);
    const bow = solveStatic(m, MECH, [], { temp: grad }, freeHold(m));
    expect(bow.vmMax.v).toBeLessThan(0.05);
    const top = Array.from({ length: m.corners }, (_, i) => i).filter((i) => m.x[3 * i + 2] < 1e-6 && m.x[3 * i + 1] < 1e-6);
    const z = (at: number) => { const i = top.reduce((a, b) => (Math.abs(m.x[3 * b] - at) < Math.abs(m.x[3 * a] - at) ? b : a)); return [m.x[3 * i], m.x[3 * i + 2] + bow.u[3 * i + 2]]; };
    const [a, c, b] = [z(0), z(50), z(100)];
    // poloměr 1/(α·dT/dz); prohnutí mezi body kružnice
    const sag = Math.abs(c[1] - (a[1] + ((b[1] - a[1]) * (c[0] - a[0])) / (b[0] - a[0])));
    dev("spád teploty, prohnutí", sag, ((c[0] - a[0]) * (b[0] - c[0]) * 12e-6 * 8) / 2, 2e-3);
  });

  it("deska se spádem teploty bez možnosti ohybu: EαΔT/2(1 − ν)", () => {
    const pl = box(60, 60, 6);
    const m = mesh(pl, 3);
    const temp = Float64Array.from({ length: m.x.length / 3 }, (_, i) => (m.x[3 * i + 2] - 3) * 20); // ±60 K
    const sides = [0, 1].flatMap((k) => [0, 60].map((v) => faces(pl, (c) => Math.abs(c[k] - v) < 1e-6)));
    const res = solveStatic(m, MECH, [...sides, faces(pl, (c) => c[2] < 1e-6)].map((f) => ({ faces: f, slide: true })), { temp });
    dev("sevřená deska se spádem, napětí", res.vmMax.v, (210_000 * 12e-6 * 60) / 0.7, 0.01);
  });
});
