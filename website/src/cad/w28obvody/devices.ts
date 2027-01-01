/**
 * Vlna 28, LT28-05 – součástky s křivou charakteristikou: dioda (Shockley, průraz), bipolární tranzistor (Ebers–Moll s Earlyho
 * jevem), MOSFET (kvadratický model s vlastní diodou), zesilovač (konečný zisk, mez výstupu, jeden pól, rychlost přeběhu).
 * Každá přičte do soustavy f(x) a ∂f/∂x; napětí přechodu se mezi kroky Newtonovy metody mění jen po malých kusech.
 */
import type { Layout } from "./mna";
import { isCurved, type El, type Net } from "./net";

/** teplotní napětí kT/q při 27 °C [V] */
export const VT = 8.617333262e-5 * 300.15;
const top = 90;
const exp = (u: number) => (u > top ? Math.exp(top) * (1 + u - top) : Math.exp(u));
const dexp = (u: number) => Math.exp(Math.min(u, top));

export type AddF = (row: number, f: number) => void;
export type AddJ = (row: number, col: number, g: number) => void;
export type Device = {
  /** začátek nového řešení z odhadu x */
  begin: (x: Float64Array) => void;
  /** přičte f a derivace; true = napětí přechodu bylo omezeno, výsledek ještě neplatí */
  stamp: (x: Float64Array, F: AddF, J: AddJ, gmin: number, free?: boolean) => boolean;
};
/** omezení skoku napětí přechodu (jinak exponenciála přeteče) */
function limit(v: number, old: number, nvt: number, crit: number): number {
  if (v <= crit || Math.abs(v - old) <= 2 * nvt) return v;
  if (old > 0) {
    const a = 1 + (v - old) / nvt;
    return a > 0 ? old + nvt * Math.log(a) : crit;
  }
  return nvt * Math.log(Math.max(v / nvt, 1.0001));
}
const critical = (is: number, nvt: number) => nvt * Math.log(nvt / (Math.SQRT2 * is));
/** proud a vodivost přechodu se saturačním proudem */
const junction = (v: number, is: number, nvt: number): [number, number] => [is * (exp(v / nvt) - 1), (is / nvt) * dexp(v / nvt)];

type D = Extract<El, { k: "D" }>;
type Q = Extract<El, { k: "Q" }>;
type N = Extract<El, { k: "N" }>;
type O = Extract<El, { k: "O" }>;
/** proud diody a vodivost při napětí přechodu v */
export function diode(e: D, v: number): [number, number] {
  const [i, g] = junction(v, e.is, e.n * VT);
  if (!e.bv) return [i, g];
  const w = e.bv.i * e.bv.r; // strmost průrazu: dynamický odpor r při proudu i
  const z = e.bv.i * exp(-(v + e.bv.v) / w);
  return [i - z + e.bv.i * Math.exp(-e.bv.v / w), g + (e.bv.i / w) * dexp(-(v + e.bv.v) / w)];
}
/** Ic, Ib a derivace podle Ube, Ubc (pro NPN; PNP má všechna znaménka opačně) */
export function bipolar(e: Q, be: number, bc: number): { ic: number; ib: number; d: [number, number, number, number] } {
  const [f, gf] = junction(be, e.is, VT);
  const [r, gr] = junction(bc, e.is, VT);
  const k = Number.isFinite(e.va) ? 1 - bc / e.va : 1;
  const dk = Number.isFinite(e.va) ? -1 / e.va : 0;
  return { ic: (f - r) * k - r / e.br, ib: f / e.bf + r / e.br, d: [gf * k, -gr * k + (f - r) * dk - gr / e.br, gf / e.bf, gr / e.br] };
}
/** proud kanálu a derivace podle Ugs, Uds ≥ 0 */
export function channel(e: N, gs: number, ds: number): [number, number, number] {
  const o = gs - e.vth;
  if (o <= 0) return [0, 0, 0];
  const m = 1 + e.lam * ds;
  if (ds >= o) return [0.5 * e.kp * o * o * m, e.kp * o * m, 0.5 * e.kp * o * o * e.lam];
  const q = o * ds - 0.5 * ds * ds;
  return [e.kp * q * m, e.kp * ds * m, e.kp * ((o - ds) * m + q * e.lam)];
}
const BODY = 1e-14;
/** přesah přes mez výstupu, hladce do 1 mV */
const SOFT = 1e-3;
const hinge = (z: number): [number, number] => (z <= 0 ? [0, 0] : z < SOFT ? [(z * z) / (2 * SOFT), z / SOFT] : [z - SOFT / 2, 1]);
const WALL = 1e3;

export function devices(net: Net, q: Layout): Device[] {
  const V = (x: Float64Array, i: number) => (i < 0 ? 0 : x[i]);
  return net.els.filter(isCurved).map((e): Device => {
    const [a, b] = [q.at.get(e.a)!, q.at.get(e.b)!];
    const i = q.cur.get(e.name)!;
    if (e.k === "D") {
      const nvt = e.n * VT;
      const crit = critical(e.is, nvt);
      const w = e.bv ? e.bv.i * e.bv.r : 0;
      let old = 0;
      const at = (x: Float64Array) => V(x, a) - V(x, b) - e.rs * x[i];
      return {
        begin: (x) => void (old = Math.min(at(x), crit + 20 * nvt)),
        stamp: (x, F, J, gmin, free) => {
          const v = at(x);
          let u = free ? v : limit(v, old, nvt, crit);
          if (!free && e.bv && u < -e.bv.v) u = -(limit(-(u + e.bv.v), -(old + e.bv.v), w, 2 * w) + e.bv.v);
          old = u;
          const [f, g0] = diode(e, u);
          const g = g0 + gmin;
          const y = f + gmin * u + g * (v - u);
          F(i, -y), J(i, a, -g), J(i, b, g), J(i, i, g * e.rs);
          return Math.abs(u - v) > 1e-6;
        },
      };
    }
    const c = q.at.get(e.c)!;
    if (e.k === "Q") {
      const ib = q.aux.get(e.name)!;
      const p = e.pol;
      const crit = critical(e.is, VT);
      let [o1, o2] = [0, 0];
      return {
        begin: (x) => ((o1 = Math.min(p * (V(x, b) - V(x, c)), 1.2)), (o2 = Math.min(p * (V(x, b) - V(x, a)), 1.2))),
        stamp: (x, F, J, gmin, free) => {
          const [be, bc] = [p * (V(x, b) - V(x, c)), p * (V(x, b) - V(x, a))];
          const [u1, u2] = free ? [be, bc] : [limit(be, o1, VT, crit), limit(bc, o2, VT, crit)];
          (o1 = u1), (o2 = u2);
          const m = bipolar(e, u1, u2);
          const [c1, c2, b1, b2] = [m.d[0], m.d[1] - gmin, m.d[2] + gmin, m.d[3] + gmin];
          const ic = m.ic - gmin * u2 + c1 * (be - u1) + c2 * (bc - u2);
          const iB = m.ib + gmin * (u1 + u2) + b1 * (be - u1) + b2 * (bc - u2);
          F(i, -p * ic), F(ib, -p * iB);
          J(i, b, -(c1 + c2)), J(i, c, c1), J(i, a, c2);
          J(ib, b, -(b1 + b2)), J(ib, c, b1), J(ib, a, b2);
          return Math.abs(u1 - be) > 1e-6 || Math.abs(u2 - bc) > 1e-6;
        },
      };
    }
    if (e.k === "N") {
      const p = e.pol;
      const crit = critical(BODY, VT);
      let old = 0;
      return {
        begin: (x) => void (old = Math.min(p * (V(x, c) - V(x, a)), 1.2)),
        stamp: (x, F, J, gmin, free) => {
          const ds = p * (V(x, a) - V(x, c));
          const gs = p * (V(x, b) - V(x, c));
          // záporné Uds: kanál vede opačně, D a S si vymění role
          const [f, gm, gd] = ds >= 0 ? channel(e, gs, ds) : channel(e, gs - ds, -ds);
          const s = free ? -ds : limit(-ds, old, VT, crit);
          old = s;
          const [bi, bg0] = junction(s, BODY, VT);
          const bg = bg0 + gmin;
          const body = bi + gmin * s + bg * (-ds - s);
          const id = (ds >= 0 ? f : -f) - body;
          // derivace podle Ugs, Uds
          const [g1, g2] = ds >= 0 ? [gm, gd + bg] : [-gm, gm + gd + bg];
          F(i, -p * id), J(i, b, -g1), J(i, a, -g2), J(i, c, g1 + g2);
          return Math.abs(s + ds) > 1e-6;
        },
      };
    }
    const y = q.aux.get(e.name)!;
    const sig = e.sr / (2 * Math.PI * e.gbw);
    return {
      begin: () => undefined,
      stamp: (x, F, J) => {
        const d = V(x, a) - V(x, b) - x[y] / e.gain;
        const t = Math.tanh(d / sig);
        // derivace nikdy nulová, jinak by se z velkého rozdílu nedalo vrátit
        const g = Math.max(1 - t * t, 1e-9);
        const [hu, du] = hinge(x[y] - e.hi);
        const [hl, dl] = hinge(e.lo - x[y]);
        F(y, sig * t - WALL * (hu - hl));
        J(y, a, g), J(y, b, -g), J(y, y, -g / e.gain - WALL * (du + dl));
        return false;
      },
    };
  });
}

export type Region = "on" | "off" | "zener" | "active" | "sat" | "linear" | "high" | "low";
export type Point = { region: Region; /** napětí řídicího přechodu (Ud, Ube, Ugs, u+ − u−) */ uc: number; ib?: number; /** ztráta součástky [W] */ p: number; u: number; i: number };
/** pracovní stav součástky ve stavu x */
export function pointOf(e: Extract<El, { k: "D" | "Q" | "N" | "O" }>, q: Layout, x: ArrayLike<number>): Point {
  const v = (n: string) => (q.at.get(n)! < 0 ? 0 : x[q.at.get(n)!]);
  const i = x[q.cur.get(e.name)!];
  if (e.k === "D") {
    const u = v(e.a) - v(e.b);
    return { region: i > 1e-6 ? "on" : e.bv && i < -1e-6 ? "zener" : "off", uc: u, u, i, p: u * i };
  }
  if (e.k === "O") {
    const y = x[q.aux.get(e.name)!];
    return { region: y > e.hi - 5e-4 ? "high" : y < e.lo + 5e-4 ? "low" : "active", uc: v(e.a) - v(e.b), u: v(e.c), i, p: v(e.c) * i };
  }
  const u = v(e.a) - v(e.c);
  const uc = v(e.b) - v(e.c);
  if (e.k === "Q") {
    const ib = x[q.aux.get(e.name)!];
    const [be, bc] = [e.pol * uc, e.pol * (v(e.b) - v(e.a))];
    const live = Math.abs(i) > 1e-7 || Math.abs(ib) > 1e-7;
    return { region: !live ? "off" : be > 0.3 && bc > 0.35 ? "sat" : "active", uc, ib, u, i, p: u * i + uc * ib };
  }
  const o = e.pol * uc - e.vth;
  return { region: o <= 0 && Math.abs(i) < 1e-7 ? "off" : o > 0 && e.pol * u < o ? "linear" : "active", uc, u, i, p: u * i };
}
