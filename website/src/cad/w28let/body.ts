/**
 * Vlna 28, LT28-09 – pohyb tuhého letadla v prostoru, šest stupňů volnosti. Stav: poloha a rychlost těžiště v osách sever, východ, dolů
 * v místě startu (na kulaté zemi se s ní otáčejí), natočení kvaternionem, úhlové rychlosti v osách letadla, tah motorů, spálené palivo.
 */
import { CALM, G0, geopotential, gustAt, isa, calibrated, type Air, type Earth, type Wind } from "./atmos";
import { AeroForce, AeroTable, burn, legForce, thrustMax, type Deflect } from "./force";
import { loadAt, type Load, type Plane, type V3 } from "./plane";

export type Env = {
  wind: Wind;
  /** odchylka teploty od standardu K */
  dT: number;
  /** nadmořská výška země pod letadlem m */
  ground: number;
  earth?: Earth;
  /** výška počátku souřadnic m */
  h0: number;
  /** okamžik výpadku motoru s, podle pořadí motorů */
  fail?: readonly (number | undefined)[];
  /** rychlost, kterou se prolétá poryvem */
  Vgust: number;
  /** hodnoty bez tíže a vzduchu pro zkoušky volného tělesa */
  g?: number;
  vacuum?: boolean;
};
export const openAir = (h0: number): Env => ({ wind: CALM, dT: 0, ground: 0, h0, Vgust: 100 });
/** řízení: výchylky rad, plyn, brzdy a podvozek 0–1 */
export type Inputs = Deflect & { thr: number; brk: number };
export const INPUTS = ["e", "a", "r", "f", "s", "thr", "brk", "gear"] as const;
export const NEUTRAL: Inputs = { e: 0, a: 0, r: 0, f: 0, s: 0, thr: 0, brk: 0, gear: 0 };
/** pořadí stavů; za nimi podíly tahu motorů a spálené palivo */
export const AT = { x: 0, v: 3, q: 6, w: 10, n: 13 } as const;

/** kvaternion z Eulerových úhlů (klonění, podélný sklon, kurz) */
export function quat(phi: number, th: number, psi: number): [number, number, number, number] {
  const [a, b, c] = [phi / 2, th / 2, psi / 2];
  const [ca, sa, cb, sb, cc, sc] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)];
  return [ca * cb * cc + sa * sb * sc, sa * cb * cc - ca * sb * sc, ca * sb * cc + sa * cb * sc, ca * cb * sc - sa * sb * cc];
}
/** matice z os letadla do os země, po řádcích */
export function rot(q0: number, q1: number, q2: number, q3: number, R: Float64Array): void {
  const s = 2 / (q0 * q0 + q1 * q1 + q2 * q2 + q3 * q3);
  R[0] = 1 - s * (q2 * q2 + q3 * q3);
  R[1] = s * (q1 * q2 - q0 * q3);
  R[2] = s * (q1 * q3 + q0 * q2);
  R[3] = s * (q1 * q2 + q0 * q3);
  R[4] = 1 - s * (q1 * q1 + q3 * q3);
  R[5] = s * (q2 * q3 - q0 * q1);
  R[6] = s * (q1 * q3 - q0 * q2);
  R[7] = s * (q2 * q3 + q0 * q1);
  R[8] = 1 - s * (q1 * q1 + q2 * q2);
}
/** z os zadání (X dozadu, Z nahoru) do os letadla */
const flip = (a: V3, c: V3): V3 => [c[0] - a[0], a[1] - c[1], c[2] - a[2]];

/** letadlo a okolí v jednom okamžiku; `run` spočítá síly, zrychlení a údaje */
export class Body {
  readonly n: number;
  readonly table: AeroTable;
  readonly aero: AeroForce;
  readonly R = new Float64Array(9);
  /** místní osy sever, východ, dolů (řádky) v osách stavu */
  readonly L = new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  load: Load;
  /** hmotové konstanty pro poslední spálené palivo */
  private burned = NaN;
  private I: number[] = [];
  private inv: number[] = [];
  private arm: { ref: V3; eng: V3[]; leg: V3[] } = { ref: [0, 0, 0], eng: [], leg: [] };
  air: Air;
  h = 0;
  /** zrychlení těžiště v osách stavu a úhlové v osách letadla */
  readonly acc = new Float64Array(3);
  readonly wd = new Float64Array(3);
  /** výslednice nevlastních sil bez tíže v osách letadla (přetížení) */
  readonly F = new Float64Array(3);
  readonly vb = new Float64Array(3);
  readonly wr = new Float64Array(3);
  T = 0;
  /** tah jednotlivých motorů N */
  readonly each: Float64Array;
  flow = 0;
  /** výkony W: tah, vzduch, podvozek */
  readonly work = { thrust: 0, aero: 0, gear: 0 };
  readonly legs: Float64Array;
  /** tíže včetně odstředivé v osách stavu */
  readonly grav = new Float64Array(3);

  constructor(readonly p: Plane, public env: Env) {
    this.n = AT.n + p.engines.length + 1;
    this.table = new AeroTable(p.aero);
    this.aero = new AeroForce(this.table);
    this.legs = new Float64Array(p.gear.length);
    this.each = new Float64Array(p.engines.length);
    this.load = loadAt(p, 0);
    this.air = isa(env.h0);
  }
  /** moment setrvačnosti a ramena v osách letadla */
  mass(burned: number): void {
    if (burned === this.burned) return;
    this.burned = burned;
    const q = (this.load = loadAt(this.p, burned));
    const [a, b, c, xy, xz, yz] = q.I;
    // X a Z se obracejí: xz zůstává, xy a yz mění znaménko; v tenzoru jsou deviační členy záporné
    const I = [a, xy, -xz, xy, b, yz, -xz, yz, c];
    this.I = I;
    const det = I[0] * (I[4] * I[8] - I[5] * I[7]) - I[1] * (I[3] * I[8] - I[5] * I[6]) + I[2] * (I[3] * I[7] - I[4] * I[6]);
    this.inv = [
      I[4] * I[8] - I[5] * I[7], I[2] * I[7] - I[1] * I[8], I[1] * I[5] - I[2] * I[4],
      I[5] * I[6] - I[3] * I[8], I[0] * I[8] - I[2] * I[6], I[2] * I[3] - I[0] * I[5],
      I[3] * I[7] - I[4] * I[6], I[1] * I[6] - I[0] * I[7], I[0] * I[4] - I[1] * I[3],
    ].map((v) => v / det);
    this.arm = { ref: flip(this.p.aero.ref, q.cog), eng: this.p.engines.map((e) => flip(e.at, q.cog)), leg: this.p.gear.map((l) => flip(l.at, q.cog)) };
  }
  /** poloha vůči středu země, místní osy, výška a tíže */
  private place(y: ArrayLike<number>): void {
    const { env, L, grav } = this;
    const E = env.earth;
    if (!E) {
      this.h = env.h0 - y[2];
      grav[0] = grav[1] = 0;
      grav[2] = env.g ?? G0;
      return;
    }
    const z0 = -(E.R + env.h0);
    const r = [y[0], y[1], z0 + y[2]];
    const r2 = r[0] ** 2 + r[1] ** 2 + r[2] ** 2;
    const rr = Math.sqrt(r2);
    this.h = (y[0] ** 2 + y[1] ** 2 + y[2] ** 2 + 2 * z0 * y[2]) / (rr - z0) + env.h0;
    const W = [E.spin * Math.cos(E.lat), 0, -E.spin * Math.sin(E.lat)];
    const k = -E.GM / (r2 * rr);
    const wr = W[0] * r[0] + W[2] * r[2];
    const w2 = E.spin * E.spin;
    for (let i = 0; i < 3; i++) grav[i] = k * r[i] + w2 * r[i] - W[i] * wr;
    // dolů ke středu země, východ kolmo na osu rotace
    const d = r.map((v) => -v / rr);
    const ax = [Math.cos(E.lat), 0, -Math.sin(E.lat)];
    const e = [d[1] * ax[2] - d[2] * ax[1], d[2] * ax[0] - d[0] * ax[2], d[0] * ax[1] - d[1] * ax[0]];
    const m = Math.hypot(...e) || 1;
    for (let i = 0; i < 3; i++) (L[3 + i] = e[i] / m), (L[6 + i] = d[i]);
    L[0] = L[4] * L[8] - L[5] * L[7];
    L[1] = L[5] * L[6] - L[3] * L[8];
    L[2] = L[3] * L[7] - L[4] * L[6];
  }
  run(t: number, y: ArrayLike<number>, u: Inputs): void {
    const { R, L, env, p, aero, F, vb, wr, acc, wd, grav } = this;
    this.place(y);
    this.mass(y[AT.n + p.engines.length]);
    rot(y[6], y[7], y[8], y[9], R);
    const round = env.earth;
    this.air = isa(round ? geopotential(this.h) : this.h, env.dT);
    if (env.vacuum) this.air = { ...this.air, rho: 0 };
    const air = this.air;
    // vítr v místních osách, poryv v osách počátečního letu (kolmo nahoru, doprava, proti letu)
    let [wn, we, wd0] = [env.wind.n, env.wind.e, 0];
    for (const g of env.wind.gusts) {
      const v = gustAt(g, t, env.Vgust);
      if (!v) continue;
      if (g.dir === "up") wd0 -= v;
      else {
        const psi = Math.atan2(R[3], R[0]);
        const [cn, ce] = g.dir === "head" ? [-Math.cos(psi), -Math.sin(psi)] : [-Math.sin(psi), Math.cos(psi)];
        wn += v * cn;
        we += v * ce;
      }
    }
    const [vx, vy, vz] = [y[3], y[4], y[5]];
    const ax = vx - (L[0] * wn + L[3] * we + L[6] * wd0);
    const ay = vy - (L[1] * wn + L[4] * we + L[7] * wd0);
    const az = vz - (L[2] * wn + L[5] * we + L[8] * wd0);
    const ub = R[0] * ax + R[3] * ay + R[6] * az;
    const vbb = R[1] * ax + R[4] * ay + R[7] * az;
    const wb = R[2] * ax + R[5] * ay + R[8] * az;
    vb[0] = ub;
    vb[1] = vbb;
    vb[2] = wb;
    const [P, Q, S] = [y[10], y[11], y[12]];
    // otáčení vůči zemi (vzduch se otáčí se zemí)
    wr[0] = P;
    wr[1] = Q;
    wr[2] = S;
    if (round) {
      const a = round.spin * Math.cos(round.lat);
      const c = -round.spin * Math.sin(round.lat);
      for (let i = 0; i < 3; i++) wr[i] -= R[i] * a + R[6 + i] * c;
    }
    aero.run(air, ub, vbb, wb, wr[0], wr[1], wr[2], u);
    const { ref, eng, leg } = this.arm;
    F.set(aero.F);
    const M = [aero.M[0], aero.M[1], aero.M[2]];
    const push = (r: V3, fx: number, fy: number, fz: number) => {
      M[0] += r[1] * fz - r[2] * fy;
      M[1] += r[2] * fx - r[0] * fz;
      M[2] += r[0] * fy - r[1] * fx;
    };
    push(ref, F[0], F[1], F[2]);
    const gx = R[0] * vx + R[3] * vy + R[6] * vz;
    const gy = R[1] * vx + R[4] * vy + R[7] * vz;
    const gz = R[2] * vx + R[5] * vy + R[8] * vz;
    this.work.aero = F[0] * gx + F[1] * gy + F[2] * gz + M[0] * P + M[1] * Q + M[2] * S;
    this.T = this.flow = this.work.thrust = 0;
    const V = aero.V;
    const dry = this.load.fuel <= 0 && p.tanks.length > 0;
    p.engines.forEach((e, i) => {
      const T = y[AT.n + i] * thrustMax(e, air, V);
      this.T += T;
      this.each[i] = T;
      if (!dry) this.flow += burn(e, air, V, T, y[AT.n + i]);
      F[0] += T;
      push(eng[i], T, 0, 0);
      this.work.thrust += T * (gx + Q * eng[i][2] - S * eng[i][1]);
    });
    this.work.gear = 0;
    if (u.gear > 0.5 && p.gear.length) this.roll(leg, M, push, gx, gy, gz, P, Q, S, u);
    // α̇ závisí na zrychlení a zrychlení na α̇: soustava o jedné neznámé
    const m = this.load.m;
    const gb = [0, 1, 2].map((i) => R[i] * grav[0] + R[3 + i] * grav[1] + R[6 + i] * grav[2]);
    const du = F[0] / m + gb[0] - (wr[1] * wb - wr[2] * vbb);
    const dw = F[2] / m + gb[2] - (wr[0] * vbb - wr[1] * ub);
    const v2 = Math.max(ub * ub + wb * wb, 1);
    const ad0 = (ub * dw - wb * du) / v2;
    const { Lad, Mad, alpha } = aero;
    const [ca, sa] = [Math.cos(alpha), Math.sin(alpha)];
    const k = (-Lad / m) * (ub * ca + wb * sa) / v2;
    const ad = Lad || Mad ? ad0 / (1 - k) : 0;
    const l = Lad * ad;
    F[0] += l * sa;
    F[2] -= l * ca;
    push(ref, l * sa, 0, -l * ca);
    M[1] += Mad * ad;
    this.work.aero += l * (sa * gx - ca * gz) + Q * (Mad * ad + ref[2] * l * sa + ref[0] * l * ca);
    for (let i = 0; i < 3; i++) acc[i] = (R[3 * i] * F[0] + R[3 * i + 1] * F[1] + R[3 * i + 2] * F[2]) / m + grav[i];
    if (round) {
      // Coriolis: −2 Ω × v
      const a = round.spin * Math.cos(round.lat);
      const c = -round.spin * Math.sin(round.lat);
      acc[0] += 2 * c * vy;
      acc[1] += 2 * (a * vz - c * vx);
      acc[2] -= 2 * a * vy;
    }
    const { I, inv } = this;
    const H = [I[0] * P + I[1] * Q + I[2] * S, I[3] * P + I[4] * Q + I[5] * S, I[6] * P + I[7] * Q + I[8] * S];
    const N = [M[0] - (Q * H[2] - S * H[1]), M[1] - (S * H[0] - P * H[2]), M[2] - (P * H[1] - Q * H[0])];
    for (let i = 0; i < 3; i++) wd[i] = inv[3 * i] * N[0] + inv[3 * i + 1] * N[1] + inv[3 * i + 2] * N[2];
  }
  private roll(leg: V3[], M: number[], push: (r: V3, a: number, b: number, c: number) => void, gx: number, gy: number, gz: number, P: number, Q: number, S: number, u: Inputs): void {
    const { R, L, F, env } = this;
    // místní svislice v osách letadla
    const down = [0, 1, 2].map((i) => R[i] * L[6] + R[3 + i] * L[7] + R[6 + i] * L[8]);
    leg.forEach((r, i) => {
      const l = this.p.gear[i];
      const x = r[0] * down[0] + r[1] * down[1] + r[2] * down[2] - (this.h - env.ground);
      this.legs[i] = Math.max(0, x);
      if (!(x > 0)) return;
      const v = [gx + Q * r[2] - S * r[1], gy + S * r[0] - P * r[2], gz + P * r[1] - Q * r[0]];
      const xd = v[0] * down[0] + v[1] * down[1] + v[2] * down[2];
      // rovina kola: podélná osa letadla (u řízeného kola natočená směrovkou) promítnutá na zem
      const s = l.steer ? -u.r : 0;
      let f = [Math.cos(s), Math.sin(s), 0];
      const fd = f[0] * down[0] + f[1] * down[1];
      f = f.map((c, j) => c - fd * down[j]);
      const len = Math.hypot(...f) || 1;
      f = f.map((c) => c / len);
      const side = [down[1] * f[2] - down[2] * f[1], down[2] * f[0] - down[0] * f[2], down[0] * f[1] - down[1] * f[0]];
      const vf = v[0] * f[0] + v[1] * f[1] + v[2] * f[2];
      const vs = v[0] * side[0] + v[1] * side[1] + v[2] * side[2];
      const [N, a, b] = legForce(l, x, xd, vf, vs, u.brk);
      const q = [0, 1, 2].map((j) => -N * down[j] + a * f[j] + b * side[j]) as V3;
      for (let j = 0; j < 3; j++) F[j] += q[j];
      push(r, q[0], q[1], q[2]);
      this.work.gear += q[0] * v[0] + q[1] * v[1] + q[2] * v[2];
    });
  }
  rate(t: number, y: ArrayLike<number>, u: Inputs, dy: Float64Array): void {
    this.run(t, y, u);
    const { acc, wd, wr, p, env } = this;
    for (let i = 0; i < 3; i++) (dy[i] = y[3 + i]), (dy[3 + i] = acc[i]), (dy[10 + i] = wd[i]);
    const [a, b, c, d] = [y[6], y[7], y[8], y[9]];
    const [P, Q, S] = wr;
    // délka kvaternionu se drží na jedné
    const k = 1 - (a * a + b * b + c * c + d * d);
    dy[6] = 0.5 * (-b * P - c * Q - d * S) + k * a;
    dy[7] = 0.5 * (a * P + c * S - d * Q) + k * b;
    dy[8] = 0.5 * (a * Q + d * P - b * S) + k * c;
    dy[9] = 0.5 * (a * S + b * Q - c * P) + k * d;
    const dry = this.load.fuel <= 0 && p.tanks.length > 0;
    p.engines.forEach((e, i) => {
      const off = dry || t >= (env.fail?.[i] ?? Infinity);
      const to = off ? 0 : e.idle + (1 - e.idle) * Math.max(0, Math.min(1, u.thr));
      dy[AT.n + i] = Math.max(-e.rate, Math.min(e.rate, (to - y[AT.n + i]) / e.tau));
    });
    dy[AT.n + p.engines.length] = p.tanks.length ? this.flow : 0;
  }
  /** pohybová a polohová energie J; rotace země patří do polohové */
  energy(y: ArrayLike<number>): number {
    this.place(y);
    this.mass(y[AT.n + this.p.engines.length]);
    const { m } = this.load;
    const { I, env } = this;
    const [P, Q, S] = [y[10], y[11], y[12]];
    const spin = 0.5 * (P * (I[0] * P + 2 * I[1] * Q + 2 * I[2] * S) + Q * (I[4] * Q + 2 * I[5] * S) + I[8] * S * S);
    const go = 0.5 * m * (y[3] ** 2 + y[4] ** 2 + y[5] ** 2);
    return go + spin + m * this.high(env, y);
  }
  /** polohová energie na kg proti počátku */
  private high(env: Env, y: ArrayLike<number>): number {
    const E = env.earth;
    if (!E) return -y[2] * (env.g ?? G0);
    const a = E.R + env.h0;
    const r = E.R + this.h;
    const W = [E.spin * Math.cos(E.lat), 0, -E.spin * Math.sin(E.lat)];
    const off = (x: number, yy: number, z: number) => E.spin ** 2 * (x * x + yy * yy + z * z) - (W[0] * x + W[2] * z) ** 2;
    return (E.GM * (this.h - env.h0)) / (a * r) - 0.5 * (off(y[0], y[1], y[2] - a) - off(0, 0, -a));
  }
  /** údaje po `run`: úhly v místních osách a další */
  tell(y: ArrayLike<number>): Tell {
    const { R, L, aero, air, load } = this;
    const q = (i: number, j: number) => L[3 * i] * R[j] + L[3 * i + 1] * R[3 + j] + L[3 * i + 2] * R[6 + j];
    const v = (i: number) => L[3 * i] * y[3] + L[3 * i + 1] * y[4] + L[3 * i + 2] * y[5];
    const [vn, ve, vd] = [v(0), v(1), v(2)];
    const M = aero.V / air.a;
    const E = this.env.earth;
    let [lat, lon] = [0, 0];
    if (E) {
      const a = E.R + this.env.h0;
      const r = [y[0], y[1], y[2] - a];
      const rr = Math.hypot(...r);
      lat = Math.asin((r[0] * Math.cos(E.lat) - r[2] * Math.sin(E.lat)) / rr);
      lon = E.lon + Math.atan2(r[1], -r[2] * Math.cos(E.lat) - r[0] * Math.sin(E.lat));
    }
    return {
      h: this.h, V: aero.V, M, cas: calibrated(M, air.p), alpha: aero.alpha, beta: aero.beta,
      phi: Math.atan2(q(2, 1), q(2, 2)), th: Math.asin(Math.max(-1, Math.min(1, -q(2, 0)))), psi: Math.atan2(q(1, 0), q(0, 0)),
      vn, ve, climb: -vd, gs: Math.hypot(vn, ve), nz: -this.F[2] / (load.m * G0), ny: this.F[1] / (load.m * G0), nx: this.F[0] / (load.m * G0),
      m: load.m, fuel: load.fuel, T: this.T, flow: this.flow, over: aero.over, lat, lon,
    };
  }
}
export type Tell = Record<"h" | "V" | "M" | "cas" | "alpha" | "beta" | "phi" | "th" | "psi" | "vn" | "ve" | "climb" | "gs" | "nz" | "ny" | "nx" | "m" | "fuel" | "T" | "flow" | "over" | "lat" | "lon", number>;
