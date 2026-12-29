/**
 * Vlna 28 (MO28-21): uzavřená hladká křivka skici, která kříží sama sebe.
 *
 * U tenkého profilu s řídkými body (náběžná hrana lopatky) se křivka mezi body zaoblí přes sebe a udělá smyčku. Kontrola
 * jádra to u některých profilů pustila jako platné, u jiných ohlásila jen „neplatnou geometrii“ bez místa.
 */
import type { SmoothCurve } from "../sketch";
import type { Vec2 } from "../types";

/** dílků na jeden úsek mezi zadanými body */
const FINE = 32;
const known = new WeakMap<SmoothCurve, Vec2 | null>();

/** první místo, kde uzavřená křivka kříží sama sebe (souřadnice skici), jinak null */
export function curveCrossing(c: SmoothCurve): Vec2 | null {
  const hit = known.get(c);
  if (hit !== undefined) return hit;
  const out = find(c);
  known.set(c, out);
  return out;
}

function find(c: SmoothCurve): Vec2 | null {
  const n = c.p.length - 1;
  const P: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const h = c.t[i + 1] - c.t[i];
    for (let k = 0; k < FINE; k++) {
      const s = k / FINE;
      const [a, b, d, e] = [(1 + 2 * s) * (1 - s) ** 2, s * (1 - s) ** 2 * h, s * s * (3 - 2 * s), s * s * (s - 1) * h];
      P.push([0, 1].map((x) => a * c.p[i][x] + b * c.m[i][x] + d * c.p[i + 1][x] + e * c.m[i + 1][x]) as Vec2);
    }
  }
  const N = P.length;
  const side = (p: Vec2, q: Vec2, r: Vec2) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  for (let i = 0; i < N - 2; i++) {
    const [a, b] = [P[i], P[i + 1]];
    const [x0, x1, y0, y1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1])];
    for (let j = i + 2; j < N; j++) {
      if (!i && j === N - 1) continue; // sousední dílky přes začátek
      const [d, e] = [P[j], P[(j + 1) % N]];
      if (Math.max(d[0], e[0]) < x0 || Math.min(d[0], e[0]) > x1 || Math.max(d[1], e[1]) < y0 || Math.min(d[1], e[1]) > y1) continue;
      const [s1, s2] = [side(d, e, a), side(d, e, b)];
      if (s1 * s2 < 0 && side(a, b, d) * side(a, b, e) < 0) {
        const t = s1 / (s1 - s2);
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      }
    }
  }
  return null;
}
