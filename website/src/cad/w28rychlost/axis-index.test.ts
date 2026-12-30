/** RZ28-08: rejstřík os vrací tytéž položky ve stejném pořadí jako průchod celého seznamu. */
import { expect, it } from "vitest";
import { AxisIndex, PointIndex } from "./axis-index";

type V3 = [number, number, number];
type Ax = { p: V3; dir: V3 };
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

it("blízké osy přes rejstřík = přes celý seznam, i se šikmými a pod mezí počtu", () => {
  const dirs: V3[] = [[0, 0, 1], [0, 0, -1], [1, 0, 0], [0, -1, 0], [0, Math.SQRT1_2, Math.SQRT1_2]];
  const mk = (): Ax => ({ p: [rnd() * 30 - 15, rnd() * 30 - 15, rnd() * 30 - 15], dir: dirs[Math.floor(rnd() * dirs.length)] });
  const dist = (a: Ax, b: Ax) => {
    const w = a.p.map((v, i) => v - b.p[i]);
    const t = w[0] * b.dir[0] + w[1] * b.dir[1] + w[2] * b.dir[2];
    return Math.hypot(...w.map((v, i) => v - t * b.dir[i]));
  };
  const par = (a: Ax, b: Ax) => Math.abs(Math.abs(a.dir[0] * b.dir[0] + a.dir[1] * b.dir[1] + a.dir[2] * b.dir[2]) - 1) < 1e-9;
  let hits = 0;
  for (const n of [10, 1200]) {
    const list = Array.from({ length: n }, mk);
    const x = new AxisIndex(list, (a) => a);
    for (const q of [...list.slice(0, 200), ...Array.from({ length: 200 }, mk)]) {
      const f = (a: Ax) => par(a, q) && dist(a, q) < 0.95;
      const all = list.filter(f);
      hits += all.length;
      expect(x.near(q.p, q.dir).filter(f)).toEqual(all);
    }
  }
  expect(hits).toBeGreaterThan(300);
});

it("body do 1 mm, vzestupně", () => {
  const pts = Array.from({ length: 900 }, () => [rnd() * 20 - 10, rnd() * 20 - 10] as [number, number]);
  const x = new PointIndex(pts);
  for (const q of pts.slice(0, 100)) {
    const f = (i: number) => Math.hypot(pts[i][0] - q[0], pts[i][1] - q[1]) <= 1;
    expect(x.near(q).filter(f)).toEqual(pts.map((_, i) => i).filter(f));
  }
});
