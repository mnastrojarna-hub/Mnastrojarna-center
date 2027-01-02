/**
 * Vlna 28 (MO28-15): přesný objem, plocha, těžiště a setrvačnost těles s plochami z hladkých křivek.
 *
 * `BRepGProp` integruje podél celé hrany najednou několika body bez ohledu na uzly B-spline: u profilu lopatky vyšel objem
 * o 0,01–16 % vedle a s ním hmotnost (i u dílů načtených ze STEP). Varianta s odchylkou konverguje špatně a Gauss–Kronrod
 * má nepředvídatelný čas. Tady se každá plocha integruje po hladkých úsecích: Greenova věta v rovině parametrů (u, v),
 * obrys po úsecích mezi uzly křivky i plochy, Gauss 4–8 bodů. Tělesa bez takových ploch se dál měří jádrem beze změny.
 */
import * as r from "replicad";
import type { UnitInertia, Vec3 } from "../types";
import { noteBug } from "../w28hlaseni/quiet";
import { xyReader, xyzReader } from "./fast-xyz";

/* eslint-disable @typescript-eslint/no-explicit-any */
type OC = any;

export type MassProps = { volume: number; area: number; com: Vec3; inertia: UnitInertia };

/** Gaussovy body a váhy na [−1, 1] (kladná polovina) */
const gauss = (x: number[], w: number[]) => ({ x: [...x.map((v) => -v).reverse(), ...x], w: [...[...w].reverse(), ...w] });
const G8 = gauss([0.1834346424956498, 0.525532409916329, 0.7966664774136267, 0.9602898564975363], [0.362683783378362, 0.3137066458778873, 0.2223810344533745, 0.1012285362903763]);
const G6 = gauss([0.2386191860831969, 0.6612093864662645, 0.9324695142031521], [0.467913934572691, 0.3607615730481386, 0.1713244923791704]);
const G4 = gauss([0.3399810435848563, 0.8611363115940526], [0.6521451548625461, 0.3478548451374538]);
const N = 11; // objem, plocha, x, y, z, xx, yy, zz, xy, xz, yz

/** hranice hladkých úseků (uzly) s nejdelším krokem `step` u goniometrických parametrů */
function cuts(knots: number[], step: number): number[] {
  const out = [knots[0]];
  for (let i = 1; i < knots.length; i++) {
    const n = Math.max(1, Math.ceil((knots[i] - knots[i - 1]) / step - 1e-9));
    for (let k = 1; k <= n; k++) out.push(knots[i - 1] + ((knots[i] - knots[i - 1]) * k) / n);
  }
  return out;
}

/** každý úsek na `n` stejných dílů */
const parts = (t: number[], n: number): number[] => [t[0], ...t.slice(1).flatMap((b, i) => Array.from({ length: n }, (_, k) => t[i] + ((b - t[i]) * (k + 1)) / n))];
/** na kolik dílů dělit úsek křivky stupně `deg`, aby Gaussovy body stačily (kubika 1, racionální o jeden víc) */
const split = (deg: number, rational: boolean) => Math.max(1, Math.ceil(deg / 3)) + (rational ? 1 : 0);

/** základní křivka vysunuté / rotační plochy: goniometrická, nebo dělení podle stupně */
function basisOf(oc: OC, ad: OC): { trig: boolean; sub: number } {
  const c = ad.BasisCurve();
  try {
    const K = oc.GeomAbs_CurveType;
    const t = c.GetType();
    if (t === K.GeomAbs_BSplineCurve || t === K.GeomAbs_BezierCurve) return { trig: false, sub: split(c.Degree(), c.IsRational()) };
    return { trig: t === K.GeomAbs_Circle || t === K.GeomAbs_Ellipse, sub: t === K.GeomAbs_Line ? 1 : 4 };
  } finally {
    c.delete();
  }
}

/** hranice úseků z jádra (`read` naplní pole o n + 1 hodnotách) */
function intervals(oc: OC, n: number, read: (a: unknown) => void): number[] {
  const a = new oc.NCollection_Array1_double(1, n + 1);
  try {
    read(a);
    return Array.from({ length: n + 1 }, (_, i) => a.Value(i + 1) as number);
  } finally {
    a.delete();
  }
}

type Side = { ad: OC; /** bod a tečna obrysu z řídicích bodů: u, v, u', v' */ flat?: (t: number, q: Float64Array) => void; t: number[]; sign: number; /** dělení úseku podle stupně křivky */ sub: number; /** mnohočlen nejvýš 3. stupně */ cubic?: boolean; /** přímka v (u, v): počátek a směr na jednotku parametru */ line?: [number, number, number, number] };

/** obrysové křivky plochy v (u, v) s orientací plochy FORWARD */
function sides(oc: OC, face: OC): Side[] {
  const out: Side[] = [];
  const T = oc.TopAbs_ShapeEnum;
  const O = oc.TopAbs_Orientation;
  // u obrácené plochy by jádro vrátilo druhou křivku švu – obrys se čte z plochy v kladné orientaci
  const fwd = oc.TopoDS.Face(face.Oriented(O.TopAbs_FORWARD));
  const xy = xyReader();
  const ex = new oc.TopExp_Explorer(fwd, T.TopAbs_EDGE, T.TopAbs_SHAPE);
  try {
    for (; ex.More(); ex.Next()) {
      const e = oc.TopoDS.Edge(ex.Current());
      const o = e.Orientation();
      if (o !== O.TopAbs_FORWARD && o !== O.TopAbs_REVERSED) continue; // vnitřní a vnější hrany obrys netvoří
      const ad = new oc.BRepAdaptor_Curve2d(e, fwd);
      const line = ad.GetType() === oc.GeomAbs_CurveType.GeomAbs_Line;
      const own = line ? null : flatSpline(oc, ad, xy);
      const n = line || own ? 1 : ad.NbIntervals(oc.GeomAbs_Shape.GeomAbs_CN);
      const t = own ? own.t : n > 1 ? intervals(oc, n, (a) => ad.Intervals(a, oc.GeomAbs_Shape.GeomAbs_CN)) : [ad.FirstParameter(), ad.LastParameter()];
      const ends = line ? t.map((x) => ad.Value(x)) : [];
      const [p, q] = ends.map((g) => [g.X(), g.Y()] as const);
      ends.forEach((g) => g.delete());
      const k = 1 / (t[t.length - 1] - t[0]);
      const free = !line && !own && [oc.GeomAbs_CurveType.GeomAbs_BSplineCurve, oc.GeomAbs_CurveType.GeomAbs_BezierCurve].includes(ad.GetType());
      out.push({ ad, ...(own ? { flat: own.at, cubic: own.cubic } : {}), sub: own ? own.sub : free ? split(ad.Degree(), ad.IsRational()) : 1, ...(line ? { line: [p[0] - (q[0] - p[0]) * k * t[0], p[1] - (q[1] - p[1]) * k * t[0], (q[0] - p[0]) * k, (q[1] - p[1]) * k] } : {}), t: line || free ? t : cuts(t, Math.PI / 4), sign: o === O.TopAbs_FORWARD ? 1 : -1 });
    }
  } finally {
    ex.delete();
  }
  return out;
}

type Eval = { /** bod a derivace podle u, v → d[0..8] */ at(u: number, v: number, d: Float64Array): void; /** S = A(u) + v·B(u): A, A', B, B' */ line?: (u: number) => Float64Array; delete(): void };

/**
 * Vyhodnocení plochy v JS: volání jádra po jednom bodu trvalo u kola s 200 zuby 11 s. Rovina, válec, kužel a vysunutá křivka
 * jsou v parametru v přímkové (S = A(u) + v·B(u)), B-spline se počítá z řídicích bodů; ostatní plochy vyhodnotí jádro.
 */
function evaluator(oc: OC, ad: OC, type: unknown): Eval {
  const S = oc.GeomAbs_SurfaceType;
  const P = new oc.gp_Pnt(0, 0, 0);
  const A = new oc.gp_Vec(0, 0, 0);
  const B = new oc.gp_Vec(0, 0, 0);
  const free = () => [P, A, B].forEach((x) => x.delete());
  const xyz = xyzReader();
  const kernel = (u: number, v: number, w: Float64Array) => {
    ad.D1(u, v, P, A, B);
    [w[0], w[1], w[2]] = xyz(P);
    [w[3], w[4], w[5]] = xyz(A);
    [w[6], w[7], w[8]] = xyz(B);
  };
  /** A(u), A'(u), B(u), B'(u) */
  let line: ((u: number) => Float64Array) | null = null;
  const read = (u: number, v: number) => {
    const w = new Float64Array(9);
    kernel(u, v, w);
    return w;
  };
  if (type === S.GeomAbs_Plane) {
    const w = read(0, 0);
    const q = new Float64Array(12);
    line = (u) => {
      for (let k = 0; k < 3; k++) {
        q[k] = w[k] + u * w[3 + k];
        q[3 + k] = w[3 + k];
        q[6 + k] = w[6 + k];
      }
      return q;
    };
  } else if (type === S.GeomAbs_Cylinder || type === S.GeomAbs_Cone) {
    // A(u) = střed + cos u · a + sin u · b, B(u) stejně; ze tří úhlů
    const [w0, w1, w2] = [0, Math.PI / 2, Math.PI].map((u) => read(u, 0));
    const h = [0, 1, 2, 6, 7, 8].map((k) => {
      const c = (w0[k] + w2[k]) / 2;
      return [c, w0[k] - c, w1[k] - c];
    });
    const q = new Float64Array(12);
    line = (u) => {
      const [c, s] = [Math.cos(u), Math.sin(u)];
      for (let k = 0; k < 3; k++) {
        q[k] = h[k][0] + c * h[k][1] + s * h[k][2];
        q[3 + k] = c * h[k][2] - s * h[k][1];
        q[6 + k] = h[3 + k][0] + c * h[3 + k][1] + s * h[3 + k][2];
        q[9 + k] = c * h[3 + k][2] - s * h[3 + k][1];
      }
      return q;
    };
  } else if (type === S.GeomAbs_SurfaceOfExtrusion) {
    // týž bod křivky se u čtyřstranné plochy čte pro každé v znovu
    const cache = new Map<number, Float64Array>();
    const curve = extrudedSpline(ad, read);
    line = (u) => {
      let q = cache.get(u);
      if (!q) {
        q = new Float64Array(12);
        if (curve) curve(u, q);
        else q.set(read(u, 0));
        cache.set(u, q);
      }
      return q;
    };
  } else if (type === S.GeomAbs_BSplineSurface) {
    const own = ad.BSpline();
    const b = new oc.Geom_BSplineSurface(own); // kopie – uzavřená plocha se rozevře, plocha tělesa se nesmí změnit
    if (b.IsUPeriodic()) b.SetUNotPeriodic();
    if (b.IsVPeriodic()) b.SetVNotPeriodic();
    const net = bsplineNet(b);
    b.delete();
    own.delete();
    return { at: net, delete: free };
  }
  if (!line) return { at: kernel, delete: free };
  const l = line;
  return {
    line: l,
    delete: free,
    at(u, v, w) {
      const q = l(u);
      for (let k = 0; k < 3; k++) {
        w[k] = q[k] + v * q[6 + k];
        w[3 + k] = q[3 + k] + v * q[9 + k];
        w[6 + k] = q[6 + k];
      }
    },
  };
}

type Basis = { /** první řídicí bod */ i: number; n: number[]; d: number[] };

/** úsek uzlové posloupnosti, ve kterém leží `t` (první, za jehož koncem už `t` není) */
function spanAt(U: number[], p: number, c: number, t: number): number {
  let [lo, hi] = [p, c - 1];
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (t >= U[m + 1]) lo = m + 1;
    else hi = m;
  }
  return lo;
}

type Scratch = { i: number; n: Float64Array; d: Float64Array; low: Float64Array };
const scratch = (p: number): Scratch => ({ i: 0, n: new Float64Array(p + 1), d: new Float64Array(p + 1), low: new Float64Array(p + 1) });
/** totéž co `basisAt` do připravených polí – bodů obrysu jsou miliony a pole na každý bod zahltila uvolňování paměti (MO28-105) */
function basisInto(U: number[], p: number, c: number, t: number, o: Scratch): void {
  const s = spanAt(U, p, c, t);
  const { n: N, d, low } = o;
  N[0] = 1;
  low[0] = 1;
  for (let j = 1; j <= p; j++) {
    if (j === p) for (let k = 0; k < j; k++) low[k] = N[k];
    let saved = 0;
    for (let k = 0; k < j; k++) {
      const r1 = U[s + k + 1] - t;
      const l1 = t - U[s + 1 - j + k];
      const q = N[k] / (r1 + l1);
      N[k] = saved + r1 * q;
      saved = l1 * q;
    }
    N[j] = saved;
  }
  for (let k = 0; k <= p; k++) d[k] = p * ((k > 0 ? low[k - 1] / (U[s + k] - U[s + k - p]) : 0) - (k < p ? low[k] / (U[s + k + 1] - U[s + k + 1 - p]) : 0));
  o.i = s - p;
}

/** nenulové bázové funkce B-spline stupně `p` a jejich derivace v `t` (uzlová posloupnost `U`, `c` řídicích bodů) */
function basisAt(U: number[], p: number, c: number, t: number): Basis {
  const s = spanAt(U, p, c, t);
  const N = [1];
  let low = [1];
  for (let j = 1; j <= p; j++) {
    if (j === p) low = [...N];
    let saved = 0;
    for (let k = 0; k < j; k++) {
      const [r1, l1] = [U[s + k + 1] - t, t - U[s + 1 - j + k]];
      const q = N[k] / (r1 + l1);
      N[k] = saved + r1 * q;
      saved = l1 * q;
    }
    N[j] = saved;
  }
  const d = N.map((_, k) => p * ((k > 0 ? low[k - 1] / (U[s + k] - U[s + k - p]) : 0) - (k < p ? low[k] / (U[s + k + 1] - U[s + k + 1 - p]) : 0)));
  return { i: s - p, n: N, d };
}

/**
 * Obrys v (u, v) z řídicích bodů: čelo kola s 200 zuby má 1 200 hran a každý bod obrysu stál šest volání jádra (polovina času
 * objemu). Kontrola proti jádru ve dvou místech; když nesedí, čte se dál z jádra.
 */
function flatSpline(oc: OC, ad: OC, xy: ((p: object) => Vec3) | null): { at: NonNullable<Side["flat"]>; t: number[]; sub: number; cubic: boolean } | null {
  if (ad.GetType() !== oc.GeomAbs_CurveType.GeomAbs_BSplineCurve) return null;
  // krátká křivka má málo bodů – načíst její řídicí body by trvalo déle než se zeptat jádra (roh řetězového kola)
  if ((ad.NbKnots() as number) < 6) return null;
  const g = ad.BSpline();
  const P = new oc.gp_Pnt2d(0, 0);
  const V = new oc.gp_Vec2d(0, 0);
  try {
    if (g.IsPeriodic()) return null;
    const [a, b] = [ad.FirstParameter() as number, ad.LastParameter() as number];
    const [n, deg, rational] = [g.NbPoles() as number, g.Degree() as number, g.IsRational() as boolean];
    const pole = new Float64Array(n * 3); // bod × váha, váha
    for (let i = 0; i < n; i++) {
      const p = g.Pole(i + 1);
      const h = rational ? (g.Weight(i + 1) as number) : 1;
      const [x, y] = xy ? xy(p) : [p.X() as number, p.Y() as number];
      pole[3 * i] = x * h;
      pole[3 * i + 1] = y * h;
      pole[3 * i + 2] = h;
      p.delete();
    }
    const K = Array.from({ length: g.NbKnots() as number }, (_, i) => new Array<number>(g.Multiplicity(i + 1)).fill(g.Knot(i + 1))).flat();
    const x = scratch(deg);
    const at = (t: number, q: Float64Array) => {
      basisInto(K, deg, n, t, x);
      let u = 0;
      let v = 0;
      let h = 0;
      let du = 0;
      let dv = 0;
      let dh = 0;
      for (let i = 0; i <= deg; i++) {
        const o = 3 * (x.i + i);
        u += x.n[i] * pole[o];
        v += x.n[i] * pole[o + 1];
        h += x.n[i] * pole[o + 2];
        du += x.d[i] * pole[o];
        dv += x.d[i] * pole[o + 1];
        dh += x.d[i] * pole[o + 2];
      }
      q[0] = u / h;
      q[1] = v / h;
      q[2] = (du - dh * q[0]) / h;
      q[3] = (dv - dh * q[1]) / h;
    };
    const q = new Float64Array(4);
    for (const f of [0.23, 0.81]) {
      const t = a + (b - a) * f;
      at(t, q);
      ad.D1(t, P, V);
      const w = [P.X(), P.Y(), V.X(), V.Y()];
      const size = 1 + Math.hypot(w[0], w[1]);
      const slope = 1 + Math.hypot(w[2], w[3]);
      if (!w.every((x, k) => Math.abs(x - q[k]) < (k < 2 ? 1e-11 * size : 1e-9 * slope))) return null;
    }
    // křivka je hladká mezi uzly
    const knots = K.filter((x, i) => x > a + 1e-12 && x < b - 1e-12 && x !== K[i - 1]);
    return { at, t: [a, ...knots, b], sub: split(deg, rational), cubic: deg <= 3 && !rational };
  } catch (bug0) {
    noteBug(bug0, "spline-mass.flatSpline");
    return null;
  } finally {
    for (const x of [g, P, V]) x.delete();
  }
}

/**
 * Vysunutý B-spline: bod a tečna křivky z řídicích bodů (VE28-13 – skříň s tvarovými žebry se jinak ptala jádra na statisíce
 * bodů). Výsledek se porovná s jádrem ve třech místech; když nesedí, počítá dál jádro.
 */
function extrudedSpline(ad: OC, read: (u: number, v: number) => Float64Array): ((u: number, q: Float64Array) => void) | null {
  const c = ad.BasisCurve();
  let g: OC = null;
  try {
    if (c.GetType() !== (r.getOC() as OC).GeomAbs_CurveType.GeomAbs_BSplineCurve) return null;
    const own = c.BSpline();
    const oc = r.getOC() as OC;
    g = new oc.Geom_BSplineCurve(own); // kopie – uzavřený profil se rozevře, křivka tělesa se nesmí změnit
    own.delete();
    const turn = g.IsPeriodic() ? ((g.SetNotPeriodic(), g.LastParameter() - g.FirstParameter()) as number) : 0;
    const [n, deg, rational] = [g.NbPoles() as number, g.Degree() as number, g.IsRational() as boolean];
    const xyz = xyzReader();
    const pole = new Float64Array(n * 4); // bod × váha, váha
    for (let i = 0; i < n; i++) {
      const p = g.Pole(i + 1);
      const h = rational ? (g.Weight(i + 1) as number) : 1;
      const [x, y, z] = xyz(p);
      pole.set([x * h, y * h, z * h, h], 4 * i);
      p.delete();
    }
    const K = Array.from({ length: g.NbKnots() as number }, (_, i) => new Array<number>(g.Multiplicity(i + 1)).fill(g.Knot(i + 1))).flat();
    const [a, b] = [ad.FirstUParameter() as number, ad.LastUParameter() as number];
    const dir = read(a, 0).slice(6, 9);
    const from = K[deg];
    const x = scratch(deg);
    const s = new Float64Array(4);
    const d = new Float64Array(4);
    const at = (u: number, q: Float64Array) => {
      basisInto(K, deg, n, turn ? u - Math.floor((u - from) / turn) * turn : u, x);
      s.fill(0);
      d.fill(0);
      for (let i = 0; i <= deg; i++) {
        const o = 4 * (x.i + i);
        for (let k = 0; k < 4; k++) {
          s[k] += x.n[i] * pole[o + k];
          d[k] += x.d[i] * pole[o + k];
        }
      }
      for (let k = 0; k < 3; k++) {
        q[k] = s[k] / s[3];
        q[3 + k] = (d[k] - d[3] * q[k]) / s[3];
        q[6 + k] = dir[k];
      }
    };
    const q = new Float64Array(12);
    for (const f of [0.07, 0.43, 0.88]) {
      const u = a + (b - a) * f;
      at(u, q);
      const w = read(u, 0);
      const size = 1 + Math.hypot(w[0], w[1], w[2]);
      const slope = 1 + Math.hypot(w[3], w[4], w[5]);
      if (![0, 1, 2].every((k) => Math.abs(w[k] - q[k]) < 1e-11 * size && Math.abs(w[3 + k] - q[3 + k]) < 1e-9 * slope)) return null;
    }
    return at;
  } catch (bug0) {
    noteBug(bug0, "spline-mass.extrudedSpline");
    return null;
  } finally {
    g?.delete();
    c.delete();
  }
}

/** B-spline plocha (i racionální, rozevřená) z řídicích bodů */
function bsplineNet(b: OC): Eval["at"] {
  const [nu, nv, p, q] = [b.NbUPoles(), b.NbVPoles(), b.UDegree(), b.VDegree()] as number[];
  const rational = b.IsURational() || b.IsVRational();
  const xyz = xyzReader();
  const poles = new Float64Array(nu * nv * 4); // body × váha, váha
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const g = b.Pole(i + 1, j + 1);
      const h = rational ? (b.Weight(i + 1, j + 1) as number) : 1;
      const [x, y, z] = xyz(g);
      poles.set([x * h, y * h, z * h, h], (i * nv + j) * 4);
      g.delete();
    }
  const seq = (n: number, knot: (i: number) => number, mult: (i: number) => number) => Array.from({ length: n }, (_, i) => new Array<number>(mult(i + 1)).fill(knot(i + 1))).flat();
  const U = seq(b.NbUKnots(), (i) => b.UKnot(i), (i) => b.UMultiplicity(i));
  const V = seq(b.NbVKnots(), (i) => b.VKnot(i), (i) => b.VMultiplicity(i));
  const memo = (K: number[], deg: number, n: number) => {
    const m = new Map<number, Basis>();
    return (t: number) => {
      let x = m.get(t);
      if (!x) m.set(t, (x = basisAt(K, deg, n, t)));
      return x;
    };
  };
  const [bu, bv] = [memo(U, p, nu), memo(V, q, nv)];
  // integruje se podél u při stálém v: řádky sítě se pro dané v sečtou jednou (hodnota a derivace podle v), bod je pak jen křivka v u
  const row = new Float64Array(nu * 8);
  const done = new Int32Array(nu);
  let turn = 0;
  let last = NaN;
  let y: Basis = { i: 0, n: [], d: [] };
  return (u, v, w) => {
    if (v !== last) {
      last = v;
      turn++;
      y = bv(v);
    }
    const x = bu(u);
    w.fill(0);
    let [h, hu, hv] = [0, 0, 0];
    for (let i = 0; i <= p; i++) {
      const at = x.i + i;
      const o = at * 8;
      if (done[at] !== turn) {
        done[at] = turn;
        row.fill(0, o, o + 8);
        for (let j = 0; j <= q; j++) {
          const from = (at * nv + y.i + j) * 4;
          for (let k = 0; k < 4; k++) {
            row[o + k] += y.n[j] * poles[from + k];
            row[o + 4 + k] += y.d[j] * poles[from + k];
          }
        }
      }
      const [n, d] = [x.n[i], x.d[i]];
      for (let k = 0; k < 3; k++) {
        w[k] += n * row[o + k];
        w[3 + k] += d * row[o + k];
        w[6 + k] += n * row[o + 4 + k];
      }
      h += n * row[o + 3];
      hu += d * row[o + 3];
      hv += n * row[o + 7];
    }
    if (rational)
      for (let k = 0; k < 3; k++) {
        w[k] /= h;
        w[3 + k] = (w[3 + k] - hu * w[k]) / h;
        w[6 + k] = (w[6 + k] - hv * w[k]) / h;
      }
  };
}

/** součty z `runningSums` pro rovinu od `u0` do `u`: A(u) = P + u·D, normála stálá */
function planeSums(line: (u: number) => Float64Array, flip: number, u0: number): (u: number, t: Float64Array) => void {
  const q = Float64Array.from(line(u0)); // bod v u0, směr u (3–5), směr v (6–8)
  const [dx, dy, dz] = [q[3], q[4], q[5]];
  const n = [dy * q[8] - dz * q[7], dz * q[6] - dx * q[8], dx * q[7] - dy * q[6]];
  const f = flip * (q[0] * n[0] + q[1] * n[1] + q[2] * n[2]);
  const size = Math.hypot(n[0], n[1], n[2]);
  const d = [dx, dy, dz];
  const pairs = [[0, 0], [1, 1], [2, 2], [0, 1], [0, 2], [1, 2]];
  return (u, t) => {
    const h = u - u0;
    t[0] = f * h;
    t[1] = size * h;
    for (let k = 0; k < 3; k++) t[2 + k] = f * h * (q[k] + (d[k] * h) / 2);
    for (let k = 0; k < 6; k++) {
      const [a, b] = pairs[k];
      t[5 + k] = f * h * (q[a] * q[b] + ((q[a] * d[b] + q[b] * d[a]) * h) / 2 + (d[a] * d[b] * h * h) / 3);
    }
  };
}

/**
 * VE28-13: vnitřní integrál od `cells[0]` do `u` u ploch S = A(u) + v·B se stálým B. Normála na v nezávisí a S·n také ne, takže
 * stačí součty f, |n|, f·A a f·A·A podél u; závislost na v se dopočítá. Skříň s řadou otvorů procházela pro každý bod obrysu
 * celý obvod znovu (těžiště a objem střední skříně 34 s).
 */
function runningSums(line: (u: number) => Float64Array, cells: number[], g: { x: number[]; w: number[] }, flip: number, plane = false): (u: number, v: number, w: number, sum: Float64Array) => void {
  const [bx, by, bz] = line(cells[0]).slice(6, 9);
  /** f, |n|, f·Ax, f·Ay, f·Az, f·Axx, f·Ayy, f·Azz, f·Axy, f·Axz, f·Ayz přes [a, b] přičtené do `o` */
  const add = (a: number, b: number, o: Float64Array) => {
    const [m, h] = [(a + b) / 2, (b - a) / 2];
    for (let i = 0; i < g.x.length; i++) {
      const q = line(m + h * g.x[i]);
      const [x, y, z] = q;
      const nx = q[4] * bz - q[5] * by;
      const ny = q[5] * bx - q[3] * bz;
      const nz = q[3] * by - q[4] * bx;
      const w = h * g.w[i];
      const f = w * flip * (x * nx + y * ny + z * nz);
      o[0] += f;
      o[1] += w * Math.sqrt(nx * nx + ny * ny + nz * nz);
      o[2] += f * x; o[3] += f * y; o[4] += f * z;
      o[5] += f * x * x; o[6] += f * y * y; o[7] += f * z * z;
      o[8] += f * x * y; o[9] += f * x * z; o[10] += f * y * z;
    }
  };
  const table = [new Float64Array(N)];
  for (let i = 1; i < cells.length; i++) {
    const t = Float64Array.from(table[i - 1]);
    add(cells[i - 1], cells[i], t);
    table.push(t);
  }
  // rovina: f je stálé a bod lineární v u – součet je mnohočlen
  const flat = plane ? planeSums(line, flip, cells[0]) : null;
  const t = new Float64Array(N);
  return (u, v, w, sum) => {
    if (flat) flat(u, t);
    else {
      let [lo, hi] = [0, cells.length - 1];
      while (hi - lo > 1) {
        const m = (lo + hi) >> 1;
        if (cells[m] <= u) lo = m;
        else hi = m;
      }
      t.set(table[lo]);
      if (u !== cells[lo]) add(cells[lo], u, t);
    }
    const [f, area, x, y, z] = t;
    const [X, Y, Z] = [v * bx, v * by, v * bz];
    sum[0] += (w * f) / 3;
    sum[1] += w * area;
    sum[2] += (w * (x + f * X)) / 4; sum[3] += (w * (y + f * Y)) / 4; sum[4] += (w * (z + f * Z)) / 4;
    sum[5] += (w * (t[5] + 2 * x * X + f * X * X)) / 5; sum[6] += (w * (t[6] + 2 * y * Y + f * Y * Y)) / 5; sum[7] += (w * (t[7] + 2 * z * Z + f * Z * Z)) / 5;
    sum[8] += (w * (t[8] + x * Y + y * X + f * X * Y)) / 5; sum[9] += (w * (t[9] + x * Z + z * X + f * X * Z)) / 5; sum[10] += (w * (t[10] + y * Z + z * Y + f * Y * Z)) / 5;
  };
}

/** integrály přes plochu přičtené do `sum` (11 čísel, první je příspěvek k objemu) */
export function addFace(oc: OC, face: OC, sum: Float64Array): void {
  const S = oc.GeomAbs_SurfaceType;
  const ad = new oc.BRepAdaptor_Surface(face, false);
  const type = ad.GetType();
  const plane = type === S.GeomAbs_Plane;
  // jemnější dělení úseků podle druhu a stupně základní křivky (vysunutí, rotace) nebo B-spline plochy
  const swept = type === S.GeomAbs_SurfaceOfExtrusion || type === S.GeomAbs_SurfaceOfRevolution;
  const basis = swept ? basisOf(oc, ad) : { trig: false, sub: 1 };
  const [subU, subV] = type === S.GeomAbs_BSplineSurface || type === S.GeomAbs_BezierSurface ? [split(ad.UDegree(), ad.IsURational()), split(ad.VDegree(), ad.IsVRational())] : type === S.GeomAbs_SurfaceOfRevolution ? [1, basis.sub] : [basis.sub, 1];
  const trigU = (type === S.GeomAbs_SurfaceOfExtrusion && basis.trig) || [S.GeomAbs_Cylinder, S.GeomAbs_Cone, S.GeomAbs_Sphere, S.GeomAbs_Torus, S.GeomAbs_SurfaceOfRevolution].includes(type);
  const trigV = (type === S.GeomAbs_SurfaceOfRevolution && basis.trig) || [S.GeomAbs_Sphere, S.GeomAbs_Torus].includes(type);
  const CN = oc.GeomAbs_Shape.GeomAbs_CN;
  const ks = (nb: () => number, read: (a: unknown) => void) => {
    const n = plane ? 1 : nb();
    return n > 1 ? intervals(oc, n, read) : [];
  };
  const uk = ks(() => ad.NbUIntervals(CN), (a) => ad.UIntervals(a, CN));
  const vk = ks(() => ad.NbVIntervals(CN), (a) => ad.VIntervals(a, CN));
  const list = sides(oc, face);
  const P2 = new oc.gp_Pnt2d(0, 0);
  const V2 = new oc.gp_Vec2d(0, 0);
  const flip = face.Orientation() === oc.TopAbs_Orientation.TopAbs_REVERSED ? -1 : 1;
  const d = new Float64Array(9);
  const ev = evaluator(oc, ad, type);
  const F = new Float64Array(4);
  /** souřadnice `k` (0 = u, 1 = v) bodu obrysu */
  const uvAt = (s: Side, t: number, k: 0 | 1): number => {
    if (s.line) return s.line[k] + t * s.line[2 + k];
    if (s.flat) {
      s.flat(t, F);
      return F[k];
    }
    s.ad.D0(t, P2);
    return k ? P2.Y() : P2.X();
  };
  const uv = (s: Side, t: number): [number, number] => {
    if (s.line) return [s.line[0] + t * s.line[2], s.line[1] + t * s.line[3]];
    if (s.flat) {
      s.flat(t, F);
      return [F[0], F[1]];
    }
    s.ad.D0(t, P2);
    return [P2.X(), P2.Y()];
  };
  const inG = plane ? G4 : type === S.GeomAbs_BSplineSurface || type === S.GeomAbs_SurfaceOfExtrusion ? G6 : G8;
  try {
    // začátek vnitřního integrálu: libovolné pevné u (uprostřed obrysu – kratší cesta)
    let [lo, hi] = [Infinity, -Infinity];
    for (const s of list) for (const t of s.t) {
      const u = uvAt(s, t, 0);
      lo = Math.min(lo, u);
      hi = Math.max(hi, u);
    }
    const u0 = lo;
    const refine = (raw: number[]) => (trigU ? cuts(raw, Math.PI / 3) : subU > 1 ? parts(raw, subU) : raw);
    // rovina, válec a vysunutá křivka: přímka plochy má všude stejný směr – vnitřní integrál se sečte jen jednou
    const straight = ev.line && type !== S.GeomAbs_Cone ? runningSums(ev.line, refine([u0, ...uk.filter((x) => x > u0 + 1e-12 && x < hi - 1e-12), Math.max(hi, u0 + 1e-12)]), inG, flip, plane) : null;
    const inner = (u: number, v: number, w: number) => {
      if (straight) return straight(u, v, w, sum);
      if (u === u0) return;
      const [a, b] = u > u0 ? [u0, u] : [u, u0];
      const sg = u > u0 ? 1 : -1;
      const raw = [a, ...uk.filter((x) => x > a + 1e-12 && x < b - 1e-12), b];
      const c = refine(raw);
      for (let i = 1; i < c.length; i++) {
        const [m, h] = [(c[i] + c[i - 1]) / 2, (c[i] - c[i - 1]) / 2];
        for (let g = 0; g < inG.x.length; g++) {
          ev.at(m + h * inG.x[g], v, d);
          const nx = d[4] * d[8] - d[5] * d[7];
          const ny = d[5] * d[6] - d[3] * d[8];
          const nz = d[3] * d[7] - d[4] * d[6];
          const q = w * sg * h * inG.w[g];
          const [x, y, z] = d;
          const f = q * flip * (x * nx + y * ny + z * nz);
          sum[0] += f / 3;
          sum[1] += q * Math.sqrt(nx * nx + ny * ny + nz * nz);
          sum[2] += (f * x) / 4; sum[3] += (f * y) / 4; sum[4] += (f * z) / 4;
          sum[5] += (f * x * x) / 5; sum[6] += (f * y * y) / 5; sum[7] += (f * z * z) / 5;
          sum[8] += (f * x * y) / 5; sum[9] += (f * x * z) / 5; sum[10] += (f * y * z) / 5;
        }
      }
    };
    for (const s of list) {
      if (s.line && Math.abs(s.line[3]) < 1e-14) continue; // dv = 0
      // rovina s obrysem do 3. stupně: integrand je mnohočlen nejvýš 11. stupně, šest bodů stačí přesně
      const outG = (s.line && inG !== G8) || (plane && s.cubic) ? G6 : G8;
      // úseky obrysu navíc dělené tam, kde přejde uzel plochy
      const t = [s.t[0]];
      for (let i = 1; i < s.t.length; i++) {
        const [a, b] = [s.t[i - 1], s.t[i]];
        const pa = uv(s, a);
        const pb = uv(s, b);
        const x: number[] = [];
        for (let j = 0; j < uk.length + vk.length; j++) {
          const k = j < uk.length ? 0 : 1;
          const q = k ? vk[j - uk.length] : uk[j];
          if ((pa[k] - q) * (pb[k] - q) >= 0) continue;
          let [l, h] = [a, b];
          for (let n = 0; n < 40; n++) {
            const m = (l + h) / 2;
            if ((uvAt(s, m, k) - q) * (pa[k] - q) > 0) l = m;
            else h = m;
          }
          x.push((l + h) / 2);
        }
        const seg = [a, ...x.sort((p, q) => p - q), b];
        const step = Math.max(...(trigU ? [Math.abs(pb[0] - pa[0]) / (Math.PI / 3)] : []), ...(trigV ? [Math.abs(pb[1] - pa[1]) / (Math.PI / 3)] : []), subU, subV, s.sub);
        t.push(...cuts(seg, (b - a) / Math.min(64, Math.ceil(step))).slice(1));
      }
      for (let i = 1; i < t.length; i++) {
        const [m, h] = [(t[i] + t[i - 1]) / 2, (t[i] - t[i - 1]) / 2];
        for (let g = 0; g < outG.x.length; g++) {
          const x = m + h * outG.x[g];
          const w = s.sign * h * outG.w[g];
          if (s.line) {
            const [u, v] = uv(s, x);
            inner(u, v, w * s.line[3]);
            continue;
          }
          if (s.flat) {
            s.flat(x, F);
            if (Math.abs(w * F[3]) > 1e-15) inner(F[0], F[1], w * F[3]);
            continue;
          }
          s.ad.D1(x, P2, V2);
          const dv = V2.Y();
          if (Math.abs(w * dv) > 1e-15) inner(P2.X(), P2.Y(), w * dv);
        }
      }
    }
  } finally {
    for (const x of [ev, ad, P2, V2, ...list.map((s) => s.ad)]) x.delete();
  }
}

/** plochy tělesa a jestli některá stojí na B-spline o více úsecích (tam jádro integruje nepřesně) */
function splineFaces(oc: OC, faces: OC[]): boolean {
  const S = oc.GeomAbs_SurfaceType;
  const basic = new Set([S.GeomAbs_Plane, S.GeomAbs_Cylinder, S.GeomAbs_Cone, S.GeomAbs_Sphere, S.GeomAbs_Torus]);
  const T = oc.TopAbs_ShapeEnum;
  const CN = oc.GeomAbs_Shape.GeomAbs_CN;
  for (const f of faces) {
    const ad = new oc.BRepAdaptor_Surface(f, false);
    try {
      const type = ad.GetType();
      if (!basic.has(type) && (ad.NbUIntervals(CN) > 1 || ad.NbVIntervals(CN) > 1)) return true;
      if (type !== S.GeomAbs_Plane) continue;
    } finally {
      ad.delete();
    }
    // rovinné čelo ohraničené hladkou křivkou
    const ex = new oc.TopExp_Explorer(f, T.TopAbs_EDGE, T.TopAbs_SHAPE);
    try {
      for (; ex.More(); ex.Next()) {
        const c = new oc.BRepAdaptor_Curve(oc.TopoDS.Edge(ex.Current()));
        try {
          if (c.GetType() === oc.GeomAbs_CurveType.GeomAbs_BSplineCurve && c.NbIntervals(CN) > 1) return true;
        } finally {
          c.delete();
        }
      }
    } finally {
      ex.delete();
    }
  }
  return false;
}

/** hladký válec nebo kužel má jeden obrys a nejvýš 4 hrany; víc = otvory nebo výřezy (jako `volume.ts`) */
const PLAIN_EDGES = 6;

/**
 * MO28-45: válec nebo kužel s otvory v tělese, které má i jiné plochy než roviny a válce (skříň s kuželem a řadou otvorů).
 * Výchozí integrace jádra dá podle polohy švu o 0,03 % jiný objem modelu a téhož souboru STEP, varianta se zadanou přesností
 * (`volume.ts`) zase selhává na kuželech – měří se tedy po hladkých úsecích. Tělesa jen z rovin a válců zůstávají jádru.
 */
function drilledMix(oc: OC, faces: OC[]): boolean {
  const S = oc.GeomAbs_SurfaceType;
  const T = oc.TopAbs_ShapeEnum;
  const over = (f: OC, kind: unknown, max: number): boolean => {
    const ex = new oc.TopExp_Explorer(f, kind, T.TopAbs_SHAPE);
    let n = 0;
    try {
      for (; ex.More() && n <= max; ex.Next()) n++;
    } finally {
      ex.delete();
    }
    return n > max;
  };
  let hit = false;
  let mixed = false;
  for (const f of faces) {
    const ad = new oc.BRepAdaptor_Surface(f, false);
    const type = ad.GetType();
    ad.delete();
    if (type !== S.GeomAbs_Plane && type !== S.GeomAbs_Cylinder) mixed = true;
    if (!hit && (type === S.GeomAbs_Cylinder || type === S.GeomAbs_Cone)) hit = over(f, T.TopAbs_WIRE, 1) || over(f, T.TopAbs_EDGE, PLAIN_EDGES);
    if (hit && mixed) return true;
  }
  return false;
}

type Wrapped = { wrapped: unknown };
const known = new WeakMap<object, MassProps | null>();
/**
 * VE28-13: totéž těleso přichází pokaždé v novém obalu (průchod těles tvaru), takže se velký díl integroval při stavbě, kontrole
 * i zápisu znovu. Posledních pár velkých těles se pozná podle jádra (`IsSame`: totéž těleso ve stejné poloze).
 */
const RECENT = 3;
const RECENT_FACES = 200;
let recent: { oc: OC; body: OC; props: MassProps }[] = [];

/** Přesné vlastnosti tělesa s plochami z hladkých křivek; null = takové plochy nemá (měří jádro). `force` = i jiná tělesa (testy) */
export function splineMass(shape: Wrapped, force = false): MassProps | null {
  const key = shape.wrapped as object;
  const old = force ? undefined : known.get(key);
  if (old !== undefined) return old;
  const oc = r.getOC() as OC;
  const T = oc.TopAbs_ShapeEnum;
  const faces: OC[] = [];
  const ex = new oc.TopExp_Explorer(shape.wrapped, T.TopAbs_FACE, T.TopAbs_SHAPE);
  for (; ex.More(); ex.Next()) faces.push(oc.TopoDS.Face(ex.Current()));
  ex.delete();
  if (!force && faces.length >= RECENT_FACES) {
    if (recent.length && recent[0].oc !== oc) recent = []; // nové jádro (po uvolnění paměti) – staré obaly neplatí
    const hit = recent.find((x) => x.body.IsSame(key));
    if (hit) {
      faces.forEach((f) => f.delete());
      known.set(key, hit.props);
      return hit.props;
    }
  }
  const out = force || splineFaces(oc, faces) || drilledMix(oc, faces) ? integrate(oc, faces) : null;
  faces.forEach((f) => f.delete());
  if (!force) known.set(key, out);
  if (!force && out && faces.length >= RECENT_FACES) {
    recent.push({ oc, body: (key as OC).Located((key as OC).Location(), false), props: out });
    while (recent.length > RECENT) recent.shift()?.body.delete();
  }
  return out;
}

/**
 * LT28-12: těleso se měří po každém prvku i po každém ověření operace (křídlo letadla 75 prvků), i když se změnilo jen pár ploch.
 * Jádro přitom plochy i jejich podklad zakládá znovu, poznají se proto podle čísel: stejné uzly, řídicí body i obrys = stejný
 * integrál (obrácená plocha má opačné znaménko). Drží se samá čísla bez odkazů do jádra, nejdéle nepoužité plochy se zapomenou.
 */
type Kept = { mark: Float64Array; sums: Float64Array; used: number };
/** nejvýš tolik čísel v mezipaměti (16 MB) */
const KEEP = 2_000_000;
let size = 0;
/** nejvýš tolik řídicích bodů plochy (čtení větší sítě by se nevyplatilo) */
const MARK_POLES = 20_000;
let turn = 0;
const kept = new Map<string, Kept[]>();
const alike = (a: Float64Array, b: Float64Array) => a.every((v, i) => v === b[i] || Math.abs(v - b[i]) <= 1e-14 * Math.max(1, Math.abs(v)));

/** zapomene polovinu ploch – ty, které se nejdéle neměřily */
function forget(): void {
  const old = [...kept.values()].flat().map((x) => x.used).sort((a, b) => a - b);
  const from = old[old.length >> 1];
  size = 0;
  for (const [k, l] of kept) {
    const live = l.filter((x) => x.used > from);
    live.forEach((x) => (size += x.mark.length));
    if (live.length) kept.set(k, live);
    else kept.delete(k);
  }
}

/** plocha s víc hranami se pamatuje i bez křivek (deska se stovkou děr: každý další prvek měřil všechny díry znovu) */
const MANY_EDGES = 8;

/** všechna čísla, na kterých integrál plochy závisí; null = plocha je levná nebo jiného druhu a počítá se rovnou */
export function markOf(oc: OC, fwd: OC): { key: string; mark: Float64Array } | null {
  const S = oc.GeomAbs_SurfaceType;
  const C = oc.GeomAbs_CurveType;
  const O = oc.TopAbs_Orientation;
  const T = oc.TopAbs_ShapeEnum;
  const m: number[] = [];
  const xyz = xyzReader();
  const xy = xyReader();
  let key = "";
  let curved = false;
  let edges = 0;
  const ad = new oc.BRepAdaptor_Surface(fwd, false);
  const ex = new oc.TopExp_Explorer(fwd, T.TopAbs_EDGE, T.TopAbs_SHAPE);
  try {
    const type = ad.GetType();
    if (type === S.GeomAbs_Plane) {
      const g = [new oc.gp_Pnt(0, 0, 0), new oc.gp_Vec(0, 0, 0), new oc.gp_Vec(0, 0, 0)];
      ad.D1(0, 0, ...g);
      for (const x of g) {
        m.push(...xyz(x));
        x.delete();
      }
      key = "p";
    } else if (type === S.GeomAbs_Cylinder || type === S.GeomAbs_Cone) {
      // válec i kužel určí poloha a směry ve dvou bodech
      const g = [new oc.gp_Pnt(0, 0, 0), new oc.gp_Vec(0, 0, 0), new oc.gp_Vec(0, 0, 0)];
      for (const at of [0, 1]) {
        ad.D1(at, at, ...g);
        for (const x of g) m.push(...xyz(x));
      }
      for (const x of g) x.delete();
      key = type === S.GeomAbs_Cylinder ? "c" : "k";
    } else if (type === S.GeomAbs_BSplineSurface) {
      const b = ad.BSpline();
      try {
        const [nu, nv, ku, kv] = [b.NbUPoles(), b.NbVPoles(), b.NbUKnots(), b.NbVKnots()] as number[];
        if (nu * nv > MARK_POLES) return null;
        const rational = b.IsURational() || b.IsVRational();
        for (let i = 1; i <= ku; i++) m.push(b.UKnot(i), b.UMultiplicity(i));
        for (let i = 1; i <= kv; i++) m.push(b.VKnot(i), b.VMultiplicity(i));
        for (let i = 1; i <= nu; i++)
          for (let j = 1; j <= nv; j++) {
            const p = b.Pole(i, j);
            m.push(...xyz(p));
            p.delete();
            if (rational) m.push(b.Weight(i, j));
          }
        key = `b${nu},${nv},${ku},${kv},${b.UDegree()},${b.VDegree()},${rational},${b.IsUPeriodic()},${b.IsVPeriodic()}`;
        curved = true;
      } finally {
        b.delete();
      }
    } else return null;
    for (; ex.More(); ex.Next()) {
      const e = oc.TopoDS.Edge(ex.Current());
      const o = e.Orientation();
      if (o !== O.TopAbs_FORWARD && o !== O.TopAbs_REVERSED) {
        e.delete();
        continue;
      }
      const c = new oc.BRepAdaptor_Curve2d(e, fwd);
      e.delete();
      try {
        key += o === O.TopAbs_FORWARD ? "+" : "-";
        const ends = [c.FirstParameter(), c.LastParameter()] as number[];
        m.push(...ends);
        edges++;
        const round = c.GetType() === C.GeomAbs_Circle || c.GetType() === C.GeomAbs_Ellipse;
        if (round) key += "o";
        // úsečku určí dva body, kružnici a elipsu tři
        if (c.GetType() === C.GeomAbs_Line || round)
          for (const t of round ? [ends[0], ends[0] + 1, ends[0] + 2] : ends) {
            const p = c.Value(t);
            m.push(p.X(), p.Y());
            p.delete();
          }
        else if (c.GetType() === C.GeomAbs_BSplineCurve) {
          const g = c.BSpline();
          const [n, k, rational] = [g.NbPoles() as number, g.NbKnots() as number, g.IsRational() as boolean];
          for (let i = 1; i <= k; i++) m.push(g.Knot(i), g.Multiplicity(i));
          for (let i = 1; i <= n; i++) {
            const p = g.Pole(i);
            if (xy) m.push(...xy(p).slice(0, 2));
            else m.push(p.X(), p.Y());
            p.delete();
            if (rational) m.push(g.Weight(i));
          }
          key += `${n},${k},${g.Degree()},${rational},${g.IsPeriodic()}`;
          g.delete();
          curved = true;
        } else return null;
      } finally {
        c.delete();
      }
    }
    return curved || edges > MANY_EDGES ? { key, mark: Float64Array.from(m) } : null;
  } finally {
    ex.delete();
    ad.delete();
  }
}

function faceSums(oc: OC, face: OC, sum: Float64Array): void {
  const O = oc.TopAbs_Orientation;
  const fwd = oc.TopoDS.Face(face.Oriented(O.TopAbs_FORWARD));
  const q = markOf(oc, fwd);
  if (!q) {
    fwd.delete();
    return addFace(oc, face, sum);
  }
  const list = kept.get(q.key);
  let hit = list?.find((x) => alike(x.mark, q.mark));
  if (!hit) {
    hit = { mark: q.mark, sums: new Float64Array(N), used: turn };
    addFace(oc, fwd, hit.sums);
    size += q.mark.length;
    if (list) list.push(hit);
    else kept.set(q.key, [hit]);
  }
  fwd.delete();
  hit.used = turn;
  const flip = face.Orientation() === O.TopAbs_REVERSED ? -1 : 1;
  hit.sums.forEach((v, i) => (sum[i] += i === 1 ? v : flip * v)); // velikost plochy na orientaci nezávisí
}

function integrate(oc: OC, faces: OC[]): MassProps {
  const s = new Float64Array(N);
  turn++;
  for (const f of faces) faceSums(oc, f, s);
  if (size > KEEP) forget();
  if (!s.every(Number.isFinite)) throw new Error("spline-mass");
  const V = s[0];
  const k = Math.abs(V) > 1e-12 ? 1 / V : 0;
  const com: Vec3 = [s[2] * k, s[3] * k, s[4] * k];
  const m = (i: number, a: number, b: number) => s[i] * k - com[a] * com[b]; // na jednotku objemu
  const [xx, yy, zz, xy, xz, yz] = [m(5, 0, 0), m(6, 1, 1), m(7, 2, 2), m(8, 0, 1), m(9, 0, 2), m(10, 1, 2)];
  return { volume: V, area: s[1], com, inertia: { com, I: [yy + zz, -xy, -xz, -xy, xx + zz, -yz, -xz, -yz, xx + yy] } };
}

/** objem tvaru (mm³, se znaménkem orientace) */
export const volumeOf = (s: r.AnyShape): number => splineMass(s)?.volume ?? r.measureVolume(s as r.Shape3D);
/** plocha povrchu (mm²) */
export const areaOf = (s: r.AnyShape): number => splineMass(s)?.area ?? r.measureArea(s as r.Shape3D);
/** těžiště */
export const centreOf = (s: r.AnyShape): Vec3 => splineMass(s)?.com ?? (r.measureShapeVolumeProperties(s as r.Shape3D).centerOfMass as Vec3);
