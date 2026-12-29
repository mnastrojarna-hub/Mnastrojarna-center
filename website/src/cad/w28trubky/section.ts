/**
 * TR28-01 – průřez trubky jako obrys z úseček a oblouků v místních osách (x = podél osy prvního ohybu, y = ven z prvního
 * ohybu, osa trubky v počátku) a dráha ze skici. Obrys začíná nahoře (y+) a běží proti směru hodin při pohledu proti ose.
 */
import { tr } from "../i18n";
import { circleFrom3, findLoops, type Seg } from "../sketch";
import type { SketchF } from "../ext/registry";
import type { SketchEntity, Vec2, Vec3 } from "../types";
import type { PathPoint } from "./path";
import type { SectionKind } from "./spec";

/** `t` = stěna (0 = plná tyč; u vlastního průřezu nejmenší tloušťka není známá = 0) */
export type Section = { kind: SectionKind; w: number; h: number; t: number; rc: number; outer: Seg[]; inner: Seg[][]; hollow: boolean };

const arc = (c: Vec2, r: number, a0: number, a1: number): Seg => {
  const p = (a: number): Vec2 => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
  return { kind: "arc", a: p(a0), m: p((a0 + a1) / 2), b: p(a1) };
};
/** zaoblený obdélník od horního středu proti směru hodin; rc = polovina = kruh / ovál */
function rounded(w: number, h: number, rc: number): Seg[] {
  const out: Seg[] = [];
  const Q = Math.PI / 2;
  const [x, y] = [w / 2, h / 2];
  const line = (a: Vec2, b: Vec2) => void (Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-9 && out.push({ kind: "line", a, b }));
  const corner = (c: Vec2, a: number) => void (rc > 1e-9 && out.push(arc(c, rc, a, a + Q)));
  line([0, y], [-x + rc, y]);
  corner([-x + rc, y - rc], Q);
  line([-x, y - rc], [-x, -y + rc]);
  corner([-x + rc, -y + rc], 2 * Q);
  line([-x + rc, -y], [x - rc, -y]);
  corner([x - rc, -y + rc], 3 * Q);
  line([x, -y + rc], [x, y - rc]);
  corner([x - rc, y - rc], 0);
  line([x - rc, y], [0, y]);
  return out;
}
export function roundedOutline(kind: SectionKind, w: number, h: number, rc: number, t: number): Section {
  return { kind, w, h, t, rc, outer: rounded(w, h, rc), inner: t > 0 ? [rounded(w - 2 * t, h - 2 * t, Math.max(0, rc - t))] : [], hollow: t > 0 };
}

export function sketchSection(f: SketchF): Section {
  const { loops } = findLoops(f.entities);
  if (!loops.length) throw new Error(tr("Průřez ze skici „{0}“: skica nemá uzavřený obrys.", f.name));
  const segs = loops.map((l): Seg[] => (l.kind === "circle" ? [arc([l.cx, l.cy], l.r, Math.PI / 2, 1.5 * Math.PI), arc([l.cx, l.cy], l.r, 1.5 * Math.PI, 2.5 * Math.PI)] : l.segs));
  const flat = segs.map((s) => sample(s, 24).map((p) => p.p));
  const areas = flat.map((p) => Math.abs(area(p)));
  const o = areas.indexOf(Math.max(...areas));
  const xs = flat[o].map((p) => p[0]);
  const ys = flat[o].map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  if (x0 > 0 || x1 < 0 || y0 > 0 || y1 < 0) throw new Error(tr("Průřez ze skici „{0}“: obrys musí ležet kolem počátku skici, tudy vede osa trubky.", f.name));
  const ccw = (s: Seg[], p: Vec2[]) => (area(p) > 0 ? s : s.slice().reverse().map((q): Seg => (q.kind === "line" ? { kind: "line", a: q.b, b: q.a } : { kind: "arc", a: q.b, m: q.m, b: q.a })));
  // rozměry pro ohyb: dvojnásobek dosahu od osy
  return { kind: "sketch", w: 2 * Math.max(x1, -x0), h: 2 * Math.max(y1, -y0), t: 0, rc: 0, outer: ccw(segs[o], flat[o]), inner: segs.filter((_, i) => i !== o).map((s, i) => ccw(s, flat.filter((_, k) => k !== o)[i])), hollow: segs.length > 1 };
}

const area = (p: Vec2[]) => p.reduce((s, a, i) => s + a[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * a[1], 0) / 2;
/** body obrysu s délkou po obvodu; `n` = dílků na čtvrtkruh. První a poslední bod je tentýž. */
export function sample(segs: Seg[], n: number, line = 1): { p: Vec2; at: number }[] {
  const out: { p: Vec2; at: number }[] = [{ p: segs[0].a, at: 0 }];
  let at = 0;
  for (const s of segs) {
    const c = s.kind === "arc" ? circleFrom3(s.a, s.m, s.b) : null;
    if (s.kind === "line" || !c) {
      const l = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
      for (let i = 1; i <= line; i++) out.push({ p: [s.a[0] + ((s.b[0] - s.a[0]) * i) / line, s.a[1] + ((s.b[1] - s.a[1]) * i) / line], at: at + (l * i) / line });
      at += l;
      continue;
    }
    const a0 = Math.atan2(s.a[1] - c.c[1], s.a[0] - c.c[0]);
    const T = 2 * Math.PI;
    const turn = (p: Vec2) => (((Math.atan2(p[1] - c.c[1], p[0] - c.c[0]) - a0) % T) + T) % T;
    const [m, b] = [turn(s.m), turn(s.b) || T];
    const sw = m < b ? b : b - T;
    const k = Math.max(2, Math.ceil((Math.abs(sw) / (Math.PI / 2)) * n - 1e-9));
    for (let i = 1; i <= k; i++) out.push({ p: [c.c[0] + c.r * Math.cos(a0 + (sw * i) / k), c.c[1] + c.r * Math.sin(a0 + (sw * i) / k)], at: at + (c.r * Math.abs(sw) * i) / k });
    at += c.r * Math.abs(sw);
  }
  return out;
}
export const perimeter = (segs: Seg[]) => sample(segs, 2).at(-1)!.at;
/** plocha řezu (materiál) */
export function sectionArea(s: Section): number {
  const one = (g: Seg[]) => {
    let A = area(g.map((x) => x.a));
    for (const x of g) {
      if (x.kind !== "arc") continue;
      // úseč oblouku nad tětivou
      const c = circleFrom3(x.a, x.m, x.b);
      if (!c) continue;
      const l = sample([x], 2).at(-1)!.at / c.r;
      const cr = (x.b[0] - x.a[0]) * (x.m[1] - x.a[1]) - (x.b[1] - x.a[1]) * (x.m[0] - x.a[0]);
      A += (-Math.sign(cr) * c.r * c.r * (l - Math.sin(l))) / 2;
    }
    return Math.abs(A);
  };
  return one(s.outer) - s.inner.reduce((a, g) => a + one(g), 0);
}

/** body dráhy ze skici: otevřený řetěz úseček, rohy = ohyby; oblouk mezi tečnými úsečkami = ohyb s jeho poloměrem */
export function pathOfSketch(f: SketchF): PathPoint[] {
  type Run = { a: Vec2; b: Vec2; m?: Vec2 };
  const runs: Run[] = [];
  for (const e of f.entities as SketchEntity[]) {
    if (e.construction || e.type === "point") continue;
    if (e.type === "line") runs.push({ a: e.a, b: e.b });
    else if (e.type === "polyline" && !e.closed) for (let i = 1; i < e.points.length; i++) runs.push({ a: e.points[i - 1], b: e.points[i] });
    else if (e.type === "arc") {
      // oblouk skici: a → c přes b
      runs.push({ a: e.a, b: e.c, m: e.b });
    } else throw new Error(tr("Dráha ze skici „{0}“: použijte jen úsečky a oblouky mezi nimi.", f.name));
  }
  if (!runs.length) throw new Error(tr("Dráha ze skici „{0}“: skica je prázdná.", f.name));
  const near = (p: Vec2, q: Vec2) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-3;
  const chain = [runs.shift()!];
  while (runs.length) {
    const [s, e] = [chain[0].a, chain[chain.length - 1].b];
    const i = runs.findIndex((r) => near(r.a, e) || near(r.b, e) || near(r.a, s) || near(r.b, s));
    if (i < 0) throw new Error(tr("Dráha ze skici „{0}“: čáry na sebe nenavazují – spojte jejich konce.", f.name));
    const r = runs.splice(i, 1)[0];
    const back = { ...r, a: r.b, b: r.a };
    if (near(r.a, e)) chain.push(r);
    else if (near(r.b, e)) chain.push(back);
    else chain.unshift(near(r.b, s) ? r : back);
  }
  if (chain[0].m || chain[chain.length - 1].m) throw new Error(tr("Dráha ze skici „{0}“: začít i skončit musí rovnou čarou – ohýbačka potřebuje konec chytit.", f.name));
  const pl = f.plane as unknown as Plane;
  const { o, x, y } = frame(pl);
  const w = (p: Vec2): Vec3 => [0, 1, 2].map((k) => o[k] + x[k] * p[0] + y[k] * p[1]) as Vec3;
  const pts: PathPoint[] = [{ p: w(chain[0].a) }];
  chain.forEach((r, i) => {
    if (r.m) {
      const [p, q] = [chain[i - 1], chain[i + 1]];
      if (p.m || !q || q.m) throw new Error(tr("Dráha ze skici „{0}“: dva oblouky za sebou – mezi ohyby dejte rovnou čáru.", f.name));
      const d1: Vec2 = [p.b[0] - p.a[0], p.b[1] - p.a[1]];
      const d2: Vec2 = [q.b[0] - q.a[0], q.b[1] - q.a[1]];
      const det = d1[0] * d2[1] - d1[1] * d2[0];
      const c = circleFrom3(r.a, r.m, r.b);
      const tangent = (d: Vec2, at: Vec2) => c && Math.abs(d[0] * (at[0] - c.c[0]) + d[1] * (at[1] - c.c[1])) < 1e-3 * Math.hypot(...d) * c.r;
      if (!c || Math.abs(det) < 1e-9 || !tangent(d1, r.a) || !tangent(d2, r.b)) throw new Error(tr("Dráha ze skici „{0}“: oblouk musí na rovné čáry navazovat tečně (a otočit méně než 180°).", f.name));
      const k = ((r.b[0] - r.a[0]) * d2[1] - (r.b[1] - r.a[1]) * d2[0]) / det;
      pts.push({ p: w([r.a[0] + d1[0] * k, r.a[1] + d1[1] * k]), r: c.r });
    } else if (!chain[i + 1]?.m) pts.push({ p: w(r.b) });
  });
  return pts;
}
type Plane = { kind: "base"; name: string; offset: number } | { kind: "custom"; origin: Vec3; normal: Vec3; xDir?: Vec3 };
/** počátek a osy skici stejně jako v jádře (XZ má normálu −Y) */
function frame(pl: Plane): { o: Vec3; x: Vec3; y: Vec3 } {
  if (pl.kind === "custom") {
    const u = (v: Vec3): Vec3 => (v.map((k) => k / (Math.hypot(...v) || 1)) as Vec3);
    const n = u(pl.normal);
    const x = u(pl.xDir ?? [1, 0, 0]);
    return { o: pl.origin, x, y: [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]] };
  }
  if (pl.name === "XZ") return { o: [0, -pl.offset, 0], x: [1, 0, 0], y: [0, 0, 1] };
  if (pl.name === "YZ") return { o: [pl.offset, 0, 0], x: [0, 1, 0], y: [0, 0, 1] };
  return { o: [0, 0, pl.offset], x: [1, 0, 0], y: [0, 1, 0] };
}
