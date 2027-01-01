/**
 * Vlna 28, LT28-09 – ukázkové letadlo: vlastní návrh ve velikosti dvoumotorového dopravního stroje, rozměry jako ukázka draku (LT28-07).
 * Součinitele jsou ručně zvolené v obvyklých mezích takových letadel, ne převzaté ani změřené; nahradí je výstup LT28-08.
 */
import { tr } from "../i18n";
import type { AeroPoint, Engine, Leg, Plane } from "./plane";
import { G0 } from "./atmos";
import { RAD } from "./plane";

const low: AeroPoint["c"] = {
  CL0: 0.25, CLa: 5, CLad: 1.6, CLq: 6.5, CLde: 0.4, CLdf: 1.6, CLds: -0.6,
  CD0: 0.0175, CDk: 0.047, CDbb: 0.3, CDdf: 0.08, CDds: 0.09, CDg: 0.018,
  Cm0: 0.03, Cma: -1.2, Cmad: -5.5, Cmq: -20, Cmde: -1.35, Cmdf: -0.12,
  CYb: -0.75, CYr: 0.25, CYdr: 0.18, Clb: -0.17, Clp: -0.42, Clr: 0.16, Clda: -0.1, Cldr: 0.018, Cnb: 0.13, Cnp: -0.035, Cnr: -0.2, Cnda: 0.005, Cndr: -0.095,
};
const high: AeroPoint["c"] = {
  ...low, CL0: 0.28, CLa: 6.2, CLad: 2.2, CLq: 7.5, CLde: 0.38, CD0: 0.0185, CDk: 0.048, Cma: -1.5, Cmad: -7, Cmq: -23, Cmde: -1.25,
  CYb: -0.85, Clb: -0.19, Clp: -0.47, Clr: 0.18, Clda: -0.075, Cldr: 0.015, Cnb: 0.15, Cnr: -0.22, Cndr: -0.08,
};
export const fan = (at: Engine["at"], T0: number): Engine => ({ at, kind: "fan", T0, idle: 0.05, tau: 1.5, rate: 0.2, sfc: 1.27e-5 });
/** tuhost a tlumení nohy: při stání s hmotností `kg` se stlačí na půl zdvihu, kmit má poměrný útlum 0,35 */
export function leg(at: Leg["at"], stroke: number, kg: number, o: { brake?: boolean; steer?: boolean } = {}): Leg {
  const k = (kg * G0) / (0.5 * stroke);
  return { at, stroke, k, c: 0.7 * Math.sqrt(k * kg), brake: !!o.brake, steer: !!o.steer };
}
export const sample = (): Plane => ({
  name: tr("ukázkové dopravní letadlo"),
  mass: { m: 150_000, cog: [27.5, 0, -0.5], I: [1.0e7, 2.4e7, 3.2e7, 0, -1.0e6, 0] },
  tanks: [{ at: [25.5, 0, -1.2], kg: 10_000 }, { at: [28, 8, -0.8], kg: 20_000, pair: 1 }, { at: [28, -8, -0.8], kg: 20_000, pair: 1 }],
  aero: {
    S: 360, b: 57, c: 7.3, ref: [27.6, 0, -0.5], axes: 0, beta: 15 * RAD,
    sets: [{ M: 0.3, alpha: [-6 * RAD, 12 * RAD], c: low }, { M: 0.8, alpha: [-4 * RAD, 7 * RAD], c: high }],
  },
  ctrls: {
    e: { min: -25 * RAD, max: 20 * RAD, rate: 40 * RAD }, a: { min: -25 * RAD, max: 25 * RAD, rate: 40 * RAD }, r: { min: -25 * RAD, max: 25 * RAD, rate: 30 * RAD },
    f: { min: 0, max: 35 * RAD, rate: 2 * RAD }, s: { min: 0, max: 50 * RAD, rate: 30 * RAD },
  },
  engines: [fan([20.3, -9.6, -3.3], 360_000), fan([20.3, 9.6, -3.3], 360_000)],
  gear: [leg([5.5, 0, -5.925], 0.45, 16_000, { steer: true }), leg([29.3, -5, -5.925], 0.55, 92_000, { brake: true }), leg([29.3, 5, -5.925], 0.55, 92_000, { brake: true })],
});
