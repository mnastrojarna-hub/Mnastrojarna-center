/**
 * Vlna 28, LT28-11 – autopilot v kabině: číslicový, počítá 20× za sekundu ze stavu letadla. Stejné vazby a zesílení jako autopilot
 * příkazu `let` (w28let/pilot.ts); navíc se zesílení mění s dynamickým tlakem a zapíná i vypíná se bez cuknutí.
 */
import { gains, type Gains } from "../w28let/hold";
import { RAD } from "../w28let/plane";
import type { Trim } from "../w28let/trim";

const G = 9.80665;
export const BANK = 25 * RAD;
export const CLIMB = 10;
/** stav letadla, který autopilot měří */
export type Sense = Record<"h" | "V" | "vz" | "phi" | "theta" | "psi" | "p" | "q" | "qS", number>;
/** co drží: výška m, kurz rad, rychlost letu m/s */
export type Goal = { h: number; psi: number; V: number };
/** zesílení a údaje ze vztažného vyváženého letu */
export type Basis = { g: Gains; qS: number; /** vztlak ku jeho sklonu rad */ lift: number; /** plný tah N a hmotnost kg */ top: number; m: number };
export function basisOf(t: Trim): Basis {
  return { g: gains(t), qS: 0.5 * t.body.air.rho * t.V ** 2 * t.body.p.aero.S, lift: t.CL / Math.max(1, t.body.table.get("CLa")), top: t.tell.T / Math.max(0.05, t.u.thr), m: t.tell.m };
}
export const wrap = (a: number): number => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const toward = (now: number, to: number, step: number): number => now + clamp(to - now, -step, step);

export class Hold {
  /** výškovka a křidélka rad, které autopilot přidává; plyn 0–1 */
  e = 0;
  a = 0;
  thr = 0;
  private z: { vc: number; iv: number; ie: number; fc: number; ik: number; ia: number; th0: number; vz0: number; c0: number };
  private it = 0;
  constructor(readonly b: Basis, s: Sense) {
    this.z = { vc: s.vz, iv: 0, ie: 0, fc: s.phi, ik: 0, ia: 0, th0: s.theta, vz0: s.vz, c0: 1 / Math.cos(clamp(s.phi, -1.2, 1.2)) };
    // tlumení už teď dává výchylku, integrál ji vyrovná, aby kormidla necukla
    const k = this.scale(s);
    this.z.ie = -this.nose(s, 0, k) / k;
    this.z.ia = Math.abs(b.g.roll.D) * s.p;
  }
  /** rychlost se drží od plynu, který je právě nastavený */
  takeSpeed(thr: number): void {
    this.it = this.thr = thr;
  }
  private scale = (s: Sense): number => clamp(this.b.qS / Math.max(1, s.qS), 0.2, 4);
  private nose = (s: Sense, err: number, k: number): number => {
    const { pitch } = this.b.g;
    const steady = (G * Math.tan(clamp(s.phi, -1.2, 1.2)) * Math.sin(s.phi)) / Math.max(10, s.V);
    return k * (Math.abs(pitch.P) * err - Math.abs(pitch.D) * (s.q - steady));
  };
  fly(s: Sense, goal: Goal, dt: number, speed: boolean): void {
    const { z, b } = this;
    const k = this.scale(s);
    const V = Math.max(10, s.V);
    // výška → svislá rychlost → podélný sklon → výškovka
    // běžně 0,8 m/s²; kdo ho zapne v prudkém stoupání nebo klesání, toho srovná rychleji, nejvýš 3 m/s²
    const aim = clamp(0.15 * (goal.h - s.h), -CLIMB, CLIMB);
    z.vc = toward(z.vc, aim, clamp(0.3 * Math.abs(aim - z.vc), 0.8, 3) * dt);
    const ve = z.vc - s.vz;
    const kv = 0.9 / V;
    z.iv = clamp(z.iv + 0.2 * kv * ve * dt, -8 * RAD, 8 * RAD);
    const th = z.th0 + kv * ve + z.iv + (z.vc - z.vz0) / V + b.lift * (1 / Math.cos(clamp(s.phi, -1.2, 1.2)) - z.c0);
    const err = clamp(th - s.theta, -15 * RAD, 15 * RAD);
    z.ie = clamp(z.ie + Math.abs(b.g.pitch.I) * err * dt, -0.4, 0.4);
    this.e = -(this.nose(s, err, k) + k * z.ie);
    // kurz → náklon → křidélka; stálou odchylku (výpadek motoru) dorovná integrál
    const d = wrap(goal.psi - s.psi);
    if (Math.abs(d) < 6 * RAD) z.ik = clamp(z.ik + ((V / G / 8 / 12) * d) * dt, -BANK, BANK);
    z.fc = toward(z.fc, clamp((V / G / 8) * d + z.ik, -BANK, BANK), 4 * RAD * dt);
    const fe = clamp(wrap(z.fc - s.phi), -30 * RAD, 30 * RAD);
    const { roll } = b.g;
    z.ia = clamp(z.ia + 0.02 * Math.abs(roll.P) * fe * dt, -0.4, 0.4);
    this.a = k * (Math.abs(roll.D) * s.p - Math.abs(roll.P) * fe - z.ia);
    if (!speed) return;
    const kp = b.m / (b.top * 5);
    const dv = goal.V - s.V;
    const next = this.it + (kp / 15) * dv * dt;
    const want = kp * dv + next;
    // integrál se na dorazu plynu nenatahuje
    if ((want < 1 || dv < 0) && (want > 0 || dv > 0)) this.it = clamp(next, 0, 1);
    this.thr = clamp(kp * dv + this.it, 0, 1);
  }
}
