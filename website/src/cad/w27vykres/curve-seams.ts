/**
 * Švy ploch z křivky skici se na výkres nekreslí (vlna 27).
 *
 * Spline se staví řetězcem krátkých oblouků; na jejich spojích má těleso hrany – rotace kružnice, vysunutí úsečky. Hladký náboj
 * oběžného kola tak měl v půdorysu desítky soustředných kružnic a zepředu desítky vodorovných čar, které na dílu nejsou vidět.
 * Průmět takový šev pozná podle polohy (`PartGeom.curve.seams`) a čáru, která na něm celá leží, vynechá. Čisté funkce.
 */
import type { CurveSeam, PartGeom } from "../drawing-dims-geom";
import type { ViewEnt } from "../drawing";
import type { Vec2, Vec3 } from "../types";

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

type Curve = NonNullable<PartGeom["curve"]>;
let active: Curve | null = null;
/** křivky právě kresleného dílu (jádro kreslí listy jeden po druhém) */
export function setCurve(c: Curve | undefined): void {
  active = c ?? null;
}

const projOf = (cam: { d: Vec3; x: Vec3 }) => {
  const y = cross(cam.d, cam.x);
  return (v: Vec3): Vec2 => [dot(v, cam.x), -dot(v, y)];
};

/** oblouky křivky v pohledu – značku středu nedostanou, na dílu jejich střed není */
export function curveArcs2d(cam: { d: Vec3; x: Vec3 }): { c: Vec2; r: number }[] {
  if (!active) return [];
  const P = projOf(cam);
  const out = active.cyls.filter((c) => Math.abs(dot(c.dir, cam.d)) > 0.999).map((c) => ({ c: P(c.p), r: c.r }));
  for (const t of active.tori) {
    if (Math.abs(dot(t.dir, cam.d)) > 1e-3) continue;
    const s = cross(t.dir, cam.d);
    for (const k of [t.R, -t.R]) out.push({ c: P([0, 1, 2].map((i) => t.p[i] + t.t * t.dir[i] + k * s[i]) as Vec3), r: t.r });
  }
  return out;
}

/** šev v bodě obratu křivky je obrysem pohledu – ten zůstává */
function outline(s: CurveSeam, cam: { d: Vec3; x: Vec3 }): boolean {
  if (s.nb?.length !== 2) return true;
  const P = projOf(cam);
  const side = (v: Vec3): number => {
    if (!s.r) {
      const [a, d, q] = [P(s.p), P(s.dir), P(v)];
      return (q[0] - a[0]) * d[1] - (q[1] - a[1]) * d[0];
    }
    const w = v.map((x, k) => x - s.p[k]) as Vec3;
    const t = dot(w, s.dir);
    return Math.abs(dot(s.dir, cam.d)) < 1e-4 ? t : Math.hypot(...(w.map((x, k) => x - t * s.dir[k]) as Vec3)) - s.r;
  };
  return side(s.nb[0]) * side(s.nb[1]) >= 0;
}

/** zkouška bodu obrazu: leží na průmětu švu? */
function onSeam(s: CurveSeam, cam: { d: Vec3; x: Vec3 }): (q: Vec2) => boolean {
  const P = projOf(cam);
  const c = P(s.p);
  const tol = 0.02 + 2e-5 * (s.r ?? 0);
  if (!s.r) {
    const d = P(s.dir);
    const l = Math.hypot(...d);
    if (l < 1e-6) return () => false;
    return (q) => Math.abs((q[0] - c[0]) * d[1] - (q[1] - c[1]) * d[0]) / l < tol;
  }
  const u = cross(s.dir, Math.abs(s.dir[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]);
  const lu = Math.hypot(...u);
  const u1 = u.map((k) => k / lu) as Vec3;
  const [a, b] = [P(u1), P(cross(s.dir, u1))];
  const det = a[0] * b[1] - a[1] * b[0];
  const r = s.r;
  if (Math.abs(det) < 1e-4) {
    // osa v rovině obrazu: kružnice je úsečka kolmá na osu
    const n = P(s.dir);
    return (q) => {
      const [x, z] = [q[0] - c[0], q[1] - c[1]];
      return Math.abs(x * n[0] + z * n[1]) < tol && Math.abs(x * n[1] - z * n[0]) < r + tol;
    };
  }
  return (q) => {
    const [x, z] = [q[0] - c[0], q[1] - c[1]];
    const [m, n] = [(x * b[1] - z * b[0]) / det, (z * a[0] - x * a[1]) / det];
    return Math.abs(Math.hypot(m, n) - r) * Math.abs(det) < tol;
  };
}

/** geometrie pohledu bez švů (týž objekt, když díl žádnou křivku nemá nebo se nic nevynechá) */
export function dropSeams<G extends { lines: Vec2[][]; arcs: unknown[]; ents: ViewEnt[] }>(g: G, cam: { d: Vec3; x: Vec3 }): G {
  if (!active) return g;
  const on = active.seams.filter((s) => !outline(s, cam)).map((s) => onSeam(s, cam));
  const hit = (pts: readonly Vec2[]) => on.some((f) => pts.every(f));
  const mid = (a: Vec2, b: Vec2, k: number): Vec2 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  const ents = g.ents.filter((e) => !hit(e.t === "line" ? [e.a, mid(e.a, e.b, 0.37), e.b] : [0, 0.21, 0.5, 0.77, 1].map((k): Vec2 => [e.c[0] + e.r * Math.cos(e.a0 + e.da * k), e.c[1] + e.r * Math.sin(e.a0 + e.da * k)])));
  const lines: Vec2[][] = [];
  const arcs: unknown[] = [];
  let cut = false;
  g.lines.forEach((l, i) => {
    // celá čára na jednom švu
    if (l.length > 1 && hit(l.length === 2 ? [l[0], mid(l[0], l[1], 0.37), l[1]] : l)) return void (cut = true);
    // průmět spojuje navazující hrany do jedné čáry: vypadnou jen úseky na švu
    const drop = g.arcs[i] || l.length < 3 ? [] : l.slice(1).map((b, k) => on.findIndex((f) => f(l[k]) && f(b) && f(mid(l[k], b, 0.5))));
    if (!drop.some((d, k) => d >= 0 && (drop[k + 1] === d || Math.hypot(l[k + 1][0] - l[k][0], l[k + 1][1] - l[k][1]) > 1))) {
      lines.push(l);
      arcs.push(g.arcs[i]);
      return;
    }
    cut = true;
    let run: Vec2[] = [l[0]];
    const flush = () => {
      if (run.length < 2) return;
      lines.push(run);
      arcs.push(undefined);
    };
    drop.forEach((d, k) => {
      if (d < 0) return void run.push(l[k + 1]);
      flush();
      run = [l[k + 1]];
    });
    flush();
  });
  return cut || ents.length !== g.ents.length ? { ...g, lines, arcs, ents } : g;
}
