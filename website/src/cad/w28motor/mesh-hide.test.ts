import * as r from "replicad";
import { beforeAll, describe, expect, it } from "vitest";
import type { Cam } from "../drawing";
import { pathToPolys } from "../drawing";
import type { Vec2 } from "../types";
import { splitPaths } from "../w27velky/edge-paths";
import { realKernel } from "../w26drobnosti/real-run";
import { dropMeshHide, maskOf, meshHide, sparse, wantsMeshHide } from "./mesh-hide";

/** skříň: kuželový a válcový plášť, příruby, `n` příčných otvorů po obvodu (z 22) a řada děr v přírubě */
function casing(n: number, bolts: number): r.Shape3D {
  const prof: [number, number][] = [[0, 72], [0, 84], [3, 84], [3, 78], [12, 88], [70, 88], [79, 85], [79, 94], [82, 94], [82, 83], [70, 86], [13, 86]];
  let d = r.draw(prof[0]);
  for (const p of prof.slice(1)) d = d.lineTo(p);
  let s = (d.close().sketchOnPlane("XZ") as unknown as { revolve: (a: number[]) => r.Shape3D }).revolve([1, 0, 0]);
  const drill = (c: r.Shape3D, k: number, of: number) => (s = s.cut(c.rotate((360 / of) * k, [0, 0, 0], [1, 0, 0]) as never) as never);
  for (let i = 0; i < n; i++) drill(r.makeCylinder(3.4, 16, [19, 0, 80], [0, 0, 1]) as never, i, 22);
  for (let i = 0; i < bolts; i++) drill(r.makeCylinder(1.1, 12, [-2, 0, 80], [1, 0, 0]) as never, i, bolts);
  return s;
}
const CAMS: Record<string, Cam> = { front: { d: [0, -1, 0], x: [1, 0, 0] }, top: { d: [0, 0, 1], x: [1, 0, 0] }, left: { d: [-1, 0, 0], x: [0, -1, 0] }, iso: { d: [0.57735, -0.57735, 0.57735], x: [0.70711, 0.70711, 0] } };
/** hustě vzorkované čáry */
const dots = (paths: string[]): Vec2[] =>
  paths.flatMap(pathToPolys).flatMap(({ pts }) =>
    pts.slice(1).flatMap((b, i) => {
      const a = pts[i];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.2));
      return Array.from({ length: n }, (_, k): Vec2 => [a[0] + ((b[0] - a[0]) * (k + 0.5)) / n, a[1] + ((b[1] - a[1]) * (k + 0.5)) / n]);
    }),
  );
/** podíl bodů `a`, které nemají do 0,15 mm žádný bod `b` */
const missing = (a: Vec2[], b: Vec2[]): number => miss(a, b).length / Math.max(1, a.length);
function miss(a: Vec2[], b: Vec2[]): Vec2[] {
  const g = new Set<string>();
  const S = 0.15;
  for (const q of b) g.add(`${Math.round(q[0] / S)},${Math.round(q[1] / S)}`);
  return a.filter((q) => ![-1, 0, 1].some((i) => [-1, 0, 1].some((j) => g.has(`${Math.round(q[0] / S) + i},${Math.round(q[1] / S) + j}`))));
}

const LIM = 0.005;
describe("MO28: rychlý průmět skříně s příčnými otvory", () => {
  beforeAll(async () => void (await realKernel()), 120_000);
  it("rozpozná jen díl s mnoha průniky oblých ploch", () => {
    expect(wantsMeshHide(casing(4, 0))).toBe(false);
    expect(wantsMeshHide(casing(8, 0))).toBe(true);
    expect(wantsMeshHide(r.makeBaseBox(10, 10, 10) as never)).toBe(false);
  }, 60_000);
  it("dva velké křížené válce (LT28-19): rychlá cesta se spustí, pohled je hned a čáry leží na čarách jádra", () => {
    const tee = r.makeCylinder(50, 400, [0, -200, 0], [0, 1, 0]).fuse(r.makeCylinder(30, 300, [-150, 0, 0], [1, 0, 0])) as r.Shape3D;
    expect(wantsMeshHide(tee)).toBe(true);
    const equal = r.makeCylinder(50, 400, [0, -200, 0], [0, 1, 0]).fuse(r.makeCylinder(50, 300, [-150, 0, 0], [1, 0, 0])) as r.Shape3D;
    expect(wantsMeshHide(equal)).toBe(false); // průnik jsou elipsy, jádro je hotové za setiny sekundy
    for (const [name, cam] of Object.entries(CAMS)) {
      const exact = splitPaths(tee, new r.ProjectionCamera([0, 0, 0], cam.d, cam.x));
      const fast = meshHide(tee, cam);
      const [e, f] = [dots([...exact.visible, ...exact.tangent]), dots([...fast.visible, ...fast.tangent])];
      expect(missing(e, f), `${name}: chybí`).toBeLessThan(LIM);
      expect(missing(f, e), `${name}: navíc`).toBeLessThan(LIM);
    }
  }, 120_000);
  it("dává tytéž čáry jako přesný výpočet jádra", () => {
    const s = casing(4, 6);
    for (const [name, cam] of Object.entries(CAMS)) {
      const exact = splitPaths(s, new r.ProjectionCamera([0, 0, 0], cam.d, cam.x));
      const fast = meshHide(s, cam);
      const [e, f] = [dots([...exact.visible, ...exact.tangent]), dots([...fast.visible, ...fast.tangent])];
      expect(e.length, name).toBeGreaterThan(100);
      expect(missing(e, f), `${name}: chybí`).toBeLessThan(LIM);
      expect(missing(f, e), `${name}: navíc`).toBeLessThan(LIM);
    }
  }, 120_000);
  it("úsporné pole a mřížka rozhodnou jako průchod všemi trojúhelníky; opakovaná pracovní pole nic nezmění (VE28-10)", () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const v = Array.from({ length: 900 }, (_, i) => rnd() * (i % 3 === 2 ? 20 : 60));
    const t = Array.from({ length: 1500 }, () => Math.floor(rnd() * 300));
    const tol = 1e-4; // malá odchylka: ostrý roh úzkého trojúhelníku jinak sahá i mimo své políčko
    const hid = maskOf(v, t, tol);
    const all = ([x, y, z]: number[]) => {
      for (let k = 0; k < t.length; k += 3) {
        const [a, b, c] = [t[k], t[k + 2], t[k + 1]].map((i) => [v[3 * i], v[3 * i + 1], v[3 * i + 2]]);
        const n = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
        const len = Math.hypot(...n);
        if (!(len > 1e-12) || n[2] < 1e-6 * len) continue;
        const inside = [[a, b], [b, c], [c, a]].every(([p, q]) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]) >= -1.5 * tol * Math.hypot(q[0] - p[0], q[1] - p[1]));
        if (inside && (n[0] * (a[0] - x) + n[1] * (a[1] - y) + n[2] * (a[2] - z)) / len > 4.5 * tol + 1e-4) return true;
      }
      return false;
    };
    const pts = Array.from({ length: 3000 }, () => [rnd() * 64 - 2, rnd() * 64 - 2, rnd() * 22 - 1] as [number, number, number]);
    const got = pts.map(hid);
    expect(new Set(got).size).toBe(2);
    expect(got).toEqual(pts.map(all));

    const [big, small] = [casing(6, 6), casing(2, 0)];
    const one = () => [meshHide(big, CAMS.iso), meshHide(small, CAMS.iso), meshHide(big, CAMS.left)];
    const first = one();
    expect(one()).toEqual(first);
    dropMeshHide();
    expect([meshHide(small, CAMS.iso), meshHide(big, CAMS.iso)]).toEqual([first[1], first[0]]);
  }, 60_000);
  it("celá skříň (22 otvorů, 40 děr) je hotová za vteřiny a díry zůstanou kružnice", () => {
    const s = casing(22, 40);
    const t = performance.now();
    const left = meshHide(s, CAMS.left);
    meshHide(s, CAMS.front);
    expect(performance.now() - t).toBeLessThan(20_000);
    const holes = left.visible.flatMap(pathToPolys).filter((p) => p.arc && Math.abs(p.arc.r - 1.1) < 1e-3 && Math.abs(Math.abs(p.arc.da) - 2 * Math.PI) < 1e-3);
    expect(holes.length).toBe(40);
    // průniky otvorů s kuželem nejsou kružnice: žádný smyšlený poloměr (střed by se pak musel kótovat)
    const radii = new Set(meshHide(s, CAMS.front).visible.flatMap(pathToPolys).flatMap((p) => (p.arc ? [Math.round(p.arc.r * 100) / 100] : [])));
    expect([...radii].filter((x) => x !== 3.4)).toEqual([]);
  }, 120_000);
  it("hrana na vlastní ploše se nezakryje, za plochou ano", () => {
    const hid = maskOf([0, 0, 5, 10, 0, 5, 0, 10, 5], [0, 2, 1], 0.01);
    expect(hid([2, 2, 5])).toBe(false);
    expect(hid([2, 2, 4.9])).toBe(true);
    expect(hid([2, 2, 6])).toBe(false);
    expect(hid([8, 8, 0])).toBe(false);
    // odvrácená strana (rub tělesa) nezakrývá
    expect(maskOf([0, 0, 5, 10, 0, 5, 0, 10, 5], [0, 1, 2], 0.01)([2, 2, 0])).toBe(false);
  });
});

describe("řidší body obrysu volné plochy (MO28-96)", () => {
  it("rovný úsek stačí po dílcích, zakřivený drží odchylku a krajní body zůstanou", () => {
    const line = Array.from({ length: 101 }, (_, i): [number, number, number] => [i, 0, 0]);
    expect(sparse(line, 0.01, 25)).toEqual([0, 25, 50, 75, 100]);
    const arc = Array.from({ length: 401 }, (_, i): [number, number, number] => [50 * Math.cos(i / 400), 50 * Math.sin(i / 400), 0]);
    const kept = sparse(arc, 0.01, 1e9);
    expect(kept[0]).toBe(0);
    expect(kept.at(-1)).toBe(400);
    expect(kept.length).toBeLessThan(40);
    const sag = Math.max(...kept.slice(1).map((k, i) => 50 * (1 - Math.cos((k - kept[i]) / 800))));
    expect(sag).toBeLessThan(0.0105);
    // zlom v hloubce se nesmí ztratit – podle hloubky se rozhoduje o zakrytí
    expect(sparse([[0, 0, 0], [1, 0, 0], [2, 0, 5], [3, 0, 5]], 0.01, 99)).toEqual([0, 1, 2, 3]);
  });
});
