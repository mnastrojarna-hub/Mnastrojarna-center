/**
 * Vlna 28 (MO28-61): kruh paprskových děr v plášti. Protilehlé díry leží na téže přímce, jejich osy se ale kreslí zvlášť –
 * jinak se uprostřed pláště sejdou desítky čar. Dvě protilehlé dvojice (kříž) zůstanou společnou osou přes střed.
 */
import type { Vec3 } from "../types";

type Ring = { c: Vec3; r: number; a: Vec3 };
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const memo = new WeakMap<object, (a: Vec3, r: number, p: Vec3) => number | null>();

/** poloha (podél jednotkového směru `a` od počátku) společného průsečíku os paprskového pole, do kterého osa patří; null = nepatří */
export function radialCentre(circles: readonly Ring[]): (a: Vec3, r: number, p: Vec3) => number | null {
  const hit = memo.get(circles);
  if (hit) return hit;
  const lines = new Map<string, Map<string, { a: Vec3; p: Vec3 }>>();
  for (const c of circles) {
    const lead = c.a.find((n) => Math.abs(n) > 1e-6) ?? 1;
    const a = (lead < 0 ? c.a.map((v) => -v) : c.a) as Vec3;
    const t = dot(c.c, a);
    const p = c.c.map((v, i) => v - a[i] * t) as Vec3;
    const l = lines.get(c.r.toFixed(2)) ?? new Map<string, { a: Vec3; p: Vec3 }>();
    lines.set(c.r.toFixed(2), l);
    if (l.size < 600) l.set([...a.map((v) => v.toFixed(3)), ...p.map((v) => v.toFixed(1))].join(), { a, p });
  }
  const f = (a: Vec3, r: number, p: Vec3): number | null => {
    const at = new Map<string, { n: number; t: number }>();
    for (const l of lines.get(r.toFixed(2))?.values() ?? []) {
      const k = dot(a, l.a);
      if (Math.abs(k) > 0.99999) continue;
      const w = p.map((v, i) => v - l.p[i]) as Vec3;
      const [d, e] = [dot(a, w), dot(l.a, w)];
      const t = (k * e - d) / (1 - k * k);
      const u = (e - k * d) / (1 - k * k);
      if (Math.hypot(...w.map((v, i) => v + a[i] * t - l.a[i] * u)) > 0.05) continue;
      const key = (Math.round(t * 5) / 5).toFixed(1);
      const g = at.get(key) ?? { n: 0, t };
      g.n++;
      at.set(key, g);
    }
    const best = [...at.values()].sort((x, y) => y.n - x.n)[0];
    return best && best.n >= 2 ? best.t : null;
  };
  memo.set(circles, f);
  return f;
}

/** úseky osy podle poloh kružnic: osa paprskové díry se u středu pole přeruší */
export function axisRuns(ts: readonly number[], centre: number | null): [number, number][] {
  const span = (l: number[]): [number, number][] => (l.length ? [[Math.min(...l), Math.max(...l)]] : []);
  if (centre === null || !ts.some((t) => t < centre - 1e-3) || !ts.some((t) => t > centre + 1e-3)) return span([...ts]);
  return [...span(ts.filter((t) => t < centre)), ...span(ts.filter((t) => t >= centre))];
}
