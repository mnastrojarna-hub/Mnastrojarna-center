/**
 * Vlna 28, LT28-09 – vnější síly na letadlo: vzduch (součinitele), motory a podvozek. Osy letadla X dopředu, Y doprava, Z dolů, SI.
 * Tah a spotřeba dvouproudového motoru podle Mattinglyho (Aircraft Engine Design, 2. vyd., rov. 2.45 a 3.55); motor zadaný strojem
 * jde z vlastního oběhu (cycle.ts).
 */
import { RGAS, type Air } from "./atmos";
import { deckOf } from "./cycle";
import { COEFS, type Aero, type Coef, type Engine, type Leg } from "./plane";

const IX = Object.fromEntries(COEFS.map((k, i) => [k, i])) as Record<Coef, number>;
/** součinitele proložené podle Machova čísla; pole v pořadí COEFS, na konci meze α */
export class AeroTable {
  private sets: Float64Array[];
  /** součinitele závislé na úhlu náběhu: úhly, čísla součinitelů a hodnoty po sadách i proložené podle M (součinitel × úhel) */
  private bendA: readonly number[] = [];
  private bendK: number[] = [];
  private bends: Float64Array[] = [];
  private bendNow = new Float64Array(0);
  readonly c: Float64Array;
  /** vzdálenost od M nejbližší sady; příspěvek CLM, CDM, CmM */
  dM = 0;
  constructor(readonly a: Aero) {
    this.sets = a.sets.map((s) => Float64Array.from([...COEFS.map((k) => s.c[k] ?? 0), ...s.alpha]));
    this.c = Float64Array.from(this.sets[0]);
    const t0 = a.sets[0].tab;
    if (t0) {
      this.bendA = t0.a;
      this.bendK = COEFS.flatMap((k, i) => (a.sets.some((s) => s.tab?.c[k]) ? [i] : []));
      this.bends = a.sets.map((s) => Float64Array.from(this.bendK.flatMap((i) => s.tab?.c[COEFS[i]] ?? t0.a.map(() => s.c[COEFS[i]] ?? 0))));
      this.bendNow = Float64Array.from(this.bends[0]);
    }
  }
  at(M: number): void {
    const { sets } = this.a;
    const n = sets.length;
    let i = 0;
    while (i < n - 1 && M > sets[i + 1].M) i++;
    const s = this.sets[i];
    if (n === 1 || M <= sets[0].M || i === n - 1) {
      const k = i;
      this.dM = M - sets[k].M;
      this.c.set(this.sets[k]);
      if (this.bends.length) this.bendNow.set(this.bends[k]);
      return;
    }
    const t = (M - sets[i].M) / (sets[i + 1].M - sets[i].M);
    const r = this.sets[i + 1];
    for (let k = 0; k < s.length; k++) this.c[k] = s[k] + t * (r[k] - s[k]);
    this.dM = 0;
    if (!this.bends.length) return;
    const [p, q] = [this.bends[i], this.bends[i + 1]];
    for (let k = 0; k < p.length; k++) this.bendNow[k] = p[k] + t * (q[k] - p[k]);
  }
  /** po `at`: součinitele závislé na úhlu náběhu v úhlu `al`, za krajem tabulky krajní hodnota */
  bend(al: number): void {
    const { bendA: A, bendK: K, bendNow: v, c } = this;
    const n = A.length;
    if (!n) return;
    let i = 0;
    while (i < n - 2 && al > A[i + 1]) i++;
    const t = Math.max(0, Math.min(1, (al - A[i]) / (A[i + 1] - A[i])));
    for (let k = 0; k < K.length; k++) c[K[k]] = v[k * n + i] + t * (v[k * n + i + 1] - v[k * n + i]);
  }
  get(k: Coef): number {
    return this.c[IX[k]];
  }
  get amin(): number {
    return this.c[COEFS.length];
  }
  get amax(): number {
    return this.c[COEFS.length + 1];
  }
}
const I = IX;
export type Deflect = { e: number; a: number; r: number; f: number; s: number; gear: number };
/** síly a momenty ke vztažnému bodu; část úměrná α̇ zvlášť, protože α̇ závisí na zrychlení */
export class AeroForce {
  readonly F = new Float64Array(3);
  readonly M = new Float64Array(3);
  /** přírůstek vztlaku a klopivého momentu na 1 rad/s α̇ */
  Lad = 0;
  Mad = 0;
  CL = 0;
  CD = 0;
  alpha = 0;
  beta = 0;
  V = 0;
  /** o kolik je úhel náběhu za mezí platnosti (odtržení), rad */
  over = 0;
  constructor(readonly t: AeroTable) {}
  run(air: Air, u: number, v: number, w: number, p: number, q: number, r: number, d: Deflect): void {
    const { t, F, M } = this;
    const { S, b, c: mac, axes, beta: bmax } = t.a;
    const V = Math.sqrt(u * u + v * v + w * w);
    this.V = V;
    t.at(V / air.a);
    const c = t.c;
    const al = V > 1e-9 ? Math.atan2(w, u) : 0;
    const be = V > 1e-9 ? Math.asin(Math.max(-1, Math.min(1, v / V))) : 0;
    this.alpha = al;
    this.beta = be;
    const a = Math.max(t.amin, Math.min(t.amax, al));
    t.bend(a);
    const B = Math.max(-2 * bmax, Math.min(2 * bmax, be));
    this.over = al - a;
    const Q = 0.5 * air.rho * V * V * S;
    // tlumení je úměrné V, ne V², proto bez dělení rychlostí
    const Qc = 0.25 * air.rho * V * S * mac;
    const Qb = 0.25 * air.rho * V * S * b;
    const g = d.gear;
    const CL = c[I.CL0] + c[I.CLa] * a + c[I.CLM] * t.dM + c[I.CLde] * d.e + c[I.CLdf] * d.f + c[I.CLds] * d.s;
    const plate = this.over ? 1.5 * Math.sin(this.over) ** 2 : 0;
    const CD = c[I.CD0] + c[I.CDk] * CL * CL + c[I.CDk1] * CL + c[I.CDa] * a + c[I.CDM] * t.dM + c[I.CDbb] * B * B + c[I.CDde] * Math.abs(d.e) + c[I.CDdf] * Math.abs(d.f) + c[I.CDds] * Math.abs(d.s) + c[I.CDg] * g + plate;
    this.CL = CL;
    this.CD = CD;
    const L = Q * CL + Qc * c[I.CLq] * q;
    const D = Q * CD;
    const [ca, sa, cb, sb] = [Math.cos(al), Math.sin(al), Math.cos(be), Math.sin(be)];
    const [cx, sx] = [Math.cos(axes), Math.sin(axes)];
    const ps = p * cx + r * sx;
    const rs = r * cx - p * sx;
    const Y = Q * (c[I.CYb] * B + c[I.CYda] * d.a + c[I.CYdr] * d.r) + Qb * (c[I.CYp] * ps + c[I.CYr] * rs);
    F[0] = L * sa - D * ca * cb;
    F[1] = Y - D * sb;
    F[2] = -L * ca - D * sa * cb;
    const l = b * (Q * (c[I.Clb] * B + c[I.Clda] * d.a + c[I.Cldr] * d.r) + Qb * (c[I.Clp] * ps + c[I.Clr] * rs));
    const n = b * (Q * (c[I.Cnb] * B + c[I.Cnda] * d.a + c[I.Cndr] * d.r) + Qb * (c[I.Cnp] * ps + c[I.Cnr] * rs));
    M[0] = l * cx - n * sx;
    M[2] = l * sx + n * cx;
    // za odtržením klopivý moment dál roste s úhlem náběhu, aby letadlo samo klesalo přídí
    M[1] = mac * (Q * (c[I.Cm0] + c[I.Cma] * al + c[I.CmM] * t.dM + c[I.Cmde] * d.e + c[I.Cmdf] * d.f + c[I.Cmds] * d.s + c[I.Cmg] * g) + Qc * c[I.Cmq] * q);
    this.Lad = Qc * c[I.CLad];
    this.Mad = mac * Qc * c[I.Cmad];
  }
}

const P0 = 101325;
const T00 = 288.15;
/** největší tah v dané výšce a rychlosti, N */
export function thrustMax(e: Engine, air: Air, V: number): number {
  if (e.kind === "plain") return e.T0;
  if (e.cycle) return deckOf(e.cycle).thrust(air, V);
  const sigma = air.p / (RGAS * air.T) / 1.225;
  if (e.kind === "prop") {
    // na místě omezuje tah vrtule, v letu výkon; přechod je hladký
    const x = (e.T0 * sigma ** (1 / 3)) ** 4;
    const y = (V / ((e.eta ?? 0.8) * (e.P ?? 0) * sigma)) ** 4;
    return (1 / x + y) ** -0.25;
  }
  const M = V / air.a;
  const q = 1 + 0.2 * M * M;
  const th = (air.T / T00) * q;
  const TR = 1.05;
  const f = 1 - 0.49 * (M * M + 1e-6) ** 0.25 - (th > TR ? (3 * (th - TR)) / (1.5 + M) : 0);
  return e.T0 * (air.p / P0) * q ** 3.5 * Math.max(0.05, f);
}
/** spotřeba kg/s při tahu T, který je `share` největšího */
export function burn(e: Engine, air: Air, V: number, T: number, share = T / thrustMax(e, air, V)): number {
  if (e.cycle) return deckOf(e.cycle).burn(air, V, share);
  if (e.kind === "plain") return e.sfc * T;
  if (e.kind === "prop") return (e.sfc * T * Math.max(V, 1)) / (e.eta ?? 0.8);
  return e.sfc * (1 + 1.2 * (V / air.a)) * Math.sqrt(air.T / T00) * T;
}
/** otáčky dmychadla a jádra proti návrhovému bodu; u motoru zadaného jen tahem nejsou známé */
export const spin = (e: Engine, air: Air, V: number, share: number): [number, number] | null => (e.cycle ? deckOf(e.cycle).spin(air, V, share) : null);

/** pneumatika na dráze: valivý odpor, brzda, boční přilnavost */
const ROLL = 0.02;
const GRIP = 0.45;
const SIDE = 0.6;
/** noha na zemi: `x` stlačení, `vx` jeho rychlost; `vf`, `vs` rychlost stopy ve směru kola a do strany. Vrací [svislá, podélná, boční] */
export function legForce(l: Leg, x: number, xd: number, vf: number, vs: number, brake: number): [number, number, number] {
  if (!(x > 0)) return [0, 0, 0];
  const stop = x > l.stroke ? 25 * l.k * (x - l.stroke) : 0;
  const N = Math.max(0, l.k * x + stop + l.c * xd);
  const f = -N * (ROLL + (l.brake ? GRIP * brake : 0)) * Math.tanh(vf / 0.2);
  const slip = vs / (Math.abs(vf) + 0.5);
  return [N, f, -N * SIDE * Math.tanh(slip / 0.18)];
}
