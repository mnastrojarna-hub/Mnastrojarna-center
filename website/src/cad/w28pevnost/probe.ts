/**
 * Vlna 28, LT28-19 – napětí v zadaném místě dílu (`pevnost … sonda x y z`). Největší napětí bývá špička u hrany, s prutovým
 * vzorcem se porovnat nedá; v místě uprostřed rovného úseku ano.
 */
import type { TetMesh, V3 } from "./mesh";

export type Probe = { p: V3; /** redukované napětí MPa */ vm: number; /** σx, σy, σz, τxy, τyz, τxz MPa */ s: number[]; /** mm k nejbližšímu materiálu, když místo leží mimo díl */ out?: number };

/** napětí z prvku, ve kterém místo leží (lineárně mezi jeho rohy); na povrchu stačí nejbližší prvek do čtvrtiny velikosti sítě */
export function probeAt(m: Pick<TetMesh, "x" | "el" | "h">, s: ArrayLike<number>, p: V3): Probe {
  let [best, at, w] = [-Infinity, 0, [1, 0, 0, 0]];
  const q = (i: number) => [m.x[3 * i] - p[0], m.x[3 * i + 1] - p[1], m.x[3 * i + 2] - p[2]];
  const vol = (a: number[], b: number[], c: number[]) => a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  for (let e = 0; e < m.el.length; e += 10) {
    const [a, b, c, d] = [q(m.el[e]), q(m.el[e + 1]), q(m.el[e + 2]), q(m.el[e + 3])];
    // střed prvku dál než jeho dosah: nemá smysl počítat
    if ([0, 1, 2].some((k) => Math.min(a[k], b[k], c[k], d[k]) > m.h || Math.max(a[k], b[k], c[k], d[k]) < -m.h)) continue;
    const v = [vol(b, d, c), vol(a, c, d), vol(a, d, b), vol(a, b, c)];
    const sum = v[0] + v[1] + v[2] + v[3];
    if (!sum) continue;
    const u = v.map((x) => x / sum);
    const low = Math.min(...u);
    if (low > best) [best, at, w] = [low, e, u];
    if (low >= 0) break;
  }
  const near = () => {
    let d = Infinity;
    for (let i = 0; i < m.x.length / 3; i++) d = Math.min(d, Math.hypot(...q(i)));
    return d;
  };
  if (!(best > -0.25)) return { p, vm: NaN, s: [], out: Math.max(near(), 0.01) };
  const t = w.map((x) => Math.max(0, x));
  const all = t.reduce((x, y) => x + y, 0);
  const r = [0, 1, 2, 3, 4, 5].map((k) => t.reduce((x, y, i) => x + (y / all) * s[6 * m.el[at + i] + k], 0));
  const vm = Math.sqrt(0.5 * ((r[0] - r[1]) ** 2 + (r[1] - r[2]) ** 2 + (r[2] - r[0]) ** 2) + 3 * (r[3] ** 2 + r[4] ** 2 + r[5] ** 2));
  return { p, vm, s: r };
}
