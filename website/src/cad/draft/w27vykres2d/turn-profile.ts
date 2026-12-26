/** Obrys pro Rotovat z pohledu na rotační díl (DD27-10): horní obálka čar nad osou, uzavřená podél osy. Osa je vodorovná v y = 0. */
import { circle3, dist } from "../geom";
import { uid, type SketchEntity, type Vec2 } from "../../types";

type Seg = { x0: number; x1: number; y: (x: number) => number; arc?: { c: Vec2; r: number; s: 1 | -1 } };
const E = 1e-6;

/** svislá osa se před výpočtem překlopí (x ↔ y) */
export function turnProfile(list: SketchEntity[], axis: "x" | "y", off: number): SketchEntity[] {
  const t = (p: Vec2): Vec2 => (axis === "x" ? [p[0], p[1] - off] : [p[1], p[0] - off]);
  const back = (p: Vec2): Vec2 => (axis === "x" ? [p[0], p[1] + off] : [p[1] + off, p[0]]);
  const segs: Seg[] = [];
  const line = (a: Vec2, b: Vec2) => {
    const [p, q] = a[0] <= b[0] ? [a, b] : [b, a];
    if (q[0] - p[0] > E) segs.push({ x0: p[0], x1: q[0], y: (x) => p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0]) });
  };
  for (const e of list) {
    if (e.construction) continue;
    if (e.type === "line") line(t(e.a), t(e.b));
    else if (e.type === "circle" || e.type === "arc") {
      const g = e.type === "circle" ? { c: t([e.cx, e.cy]), r: e.r } : circle3(t(e.a), t(e.b), t(e.c));
      if (!g) continue;
      const ends = e.type === "circle" ? [g.c[0] - g.r, g.c[0] + g.r] : arcXs(t(e.a), t(e.b), t(e.c), g.c, g.r);
      for (const s of [1, -1] as const)
        for (let i = 0; i + 1 < ends.length; i++) {
          const xm = (ends[i] + ends[i + 1]) / 2;
          const p: Vec2 = [xm, g.c[1] + s * Math.sqrt(Math.max(0, g.r * g.r - (xm - g.c[0]) ** 2))];
          if (ends[i + 1] - ends[i] > E && (e.type === "circle" || onArc(p, t(e.a), t(e.b), t(e.c)))) segs.push({ x0: ends[i], x1: ends[i + 1], y: (x) => g.c[1] + s * Math.sqrt(Math.max(0, g.r * g.r - (x - g.c[0]) ** 2)), arc: { c: g.c, r: g.r, s } });
        }
    } else if (e.type === "polyline" || e.type === "spline") for (let i = 0; i + 1 < e.points.length; i++) line(t(e.points[i]), t(e.points[i + 1]));
  }
  const xs = [...new Set(segs.flatMap((s) => [s.x0, s.x1]).map((x) => Math.round(x * 1e6) / 1e6))].sort((a, b) => a - b);
  const out: SketchEntity[] = [];
  let last: Vec2 | null = null;
  let first: Vec2 | null = null;
  const add = (a: Vec2, b: Vec2, s?: Seg) => {
    if (dist(a, b) < E) return;
    if (s?.arc) {
      const xm = (a[0] + b[0]) / 2;
      out.push({ id: uid(), type: "arc", a: back(a), b: back([xm, s.y(xm)]), c: back(b) });
    } else {
      // navazující rovná čára ve stejném směru se jen prodlouží
      const p = out[out.length - 1];
      if (p?.type === "line") {
        const [pa, pb] = [t(p.a), t(p.b)];
        if (dist(pb, a) < E && Math.abs((pb[0] - pa[0]) * (b[1] - a[1]) - (pb[1] - pa[1]) * (b[0] - a[0])) < E * dist(pa, pb) * dist(a, b) + 1e-12) return void (p.b = back(b));
      }
      out.push({ id: uid(), type: "line", a: back(a), b: back(b) });
    }
  };
  for (let i = 0; i + 1 < xs.length; i++) {
    const [a, b] = [xs[i], xs[i + 1]];
    const xm = (a + b) / 2;
    let top: Seg | null = null;
    for (const s of segs) if (s.x0 <= a + E * 2 && s.x1 >= b - E * 2 && s.y(xm) > E && (!top || s.y(xm) > top.y(xm))) top = s;
    if (!top) continue;
    const [p, q]: [Vec2, Vec2] = [[a, Math.max(0, top.y(a))], [b, Math.max(0, top.y(b))]];
    if (!last) add([a, 0], p);
    else add(last, p);
    first ??= [a, 0];
    add(p, q, top);
    last = q;
  }
  if (!last || !first) return [];
  add(last, [last[0], 0]);
  add([last[0], 0], first);
  return out;
}
/** x krajů oblouku a jeho bodů s nejmenším / největším x */
function arcXs(a: Vec2, b: Vec2, c: Vec2, m: Vec2, r: number): number[] {
  const xs = [a[0], c[0]];
  for (const s of [-1, 1]) if (onArc([m[0] + s * r, m[1]], a, b, c)) xs.push(m[0] + s * r);
  return [...new Set(xs)].sort((p, q) => p - q);
}
/** bod kružnice na oblouku a → b → c (na téže straně tětivy jako b) */
function onArc(p: Vec2, a: Vec2, b: Vec2, c: Vec2): boolean {
  const side = (q: Vec2) => (c[0] - a[0]) * (q[1] - a[1]) - (c[1] - a[1]) * (q[0] - a[0]);
  return side(p) * side(b) >= -1e-9;
}
