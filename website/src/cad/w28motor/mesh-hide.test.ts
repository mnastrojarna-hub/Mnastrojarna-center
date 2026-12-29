import * as r from "replicad";
import { beforeAll, describe, expect, it } from "vitest";
import type { Cam } from "../drawing";
import { pathToPolys } from "../drawing";
import type { Vec2 } from "../types";
import { splitPaths } from "../w27velky/edge-paths";
import { realKernel } from "../w26drobnosti/real-run";
import { maskOf, meshHide, wantsMeshHide } from "./mesh-hide";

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
