/**
 * Vlna 28, SI28-08 – odstředivé čerpadlo: Eulerova výška se skluzem podle Wiesnera, hydraulická účinnost v nejlepším bodě, netěsnost těsnicí
 * spáry a mechanické ztráty podle korelací J. F. Gülicha (Centrifugal Pumps, kap. 3), tření kotoučů podle Dailyho a Neceho, náraz mimo
 * bezrázový průtok. Kavitace: NPSH potřebné = λc·c1²/2g + λw·w1²/2g na vnější proudnici.
 */
import { tr } from "../i18n";
import { G } from "../w28potrubi/fluid";
import { RAD, TurboError } from "./gas";
import { wiesner } from "./radial";

/** úhly lopatek od obvodu, rad; průměry m */
export type PumpIn = { rho: number; mu: number; pv: number; om: number; q: number; hub: number; eye: number; D2: number; b2: number; n: number; b1: number; out: number; t: number; stages: number; /** absolutní tlak na hladině sání Pa, hladina nad čerpadlem m, ztráta sání Pa */ ps?: number; level: number; lossS: number };
export type PumpPoint = { q: number; H: number; eta: number; P: number; npshr: number; etaH: number };
export type PumpOut = PumpPoint & {
  /** bezrázový průtok */ q0: number; etaV: number; etaM: number; euler: number; shock: number; disc: number; nq: number; slip: number; npshRange: [number, number]; npsha?: number;
  in: { U: number; cm: number; w: number; beta: number; i: number }; out: { U: number; cm: number; cu: number; wu: number }; curve: PumpPoint[]; limits: string[]; /** pokles výšky ke zavřenému výtlaku */ sag: boolean;
};
const lg = Math.log10;

export function pump(p: PumpIn): PumpOut {
  if (!(p.eye > p.hub && p.hub >= 0)) throw new TurboError(tr("průměr sání kola musí být větší než průměr náboje"));
  if (!(p.D2 > p.eye)) throw new TurboError(tr("výstupní průměr kola musí být větší než vstupní"));
  for (const b of [p.b1, p.out]) if (!(b > 3 * RAD && b <= 90 * RAD)) throw new TurboError(tr("úhly lopatek čerpadla se píšou od obvodu, od 3 do 90°"));
  if (!(p.n >= 3 && p.n <= 40)) throw new TurboError(tr("čerpadlo má mít 3 až 40 lopatek"));
  const A1 = (Math.PI * (p.eye ** 2 - p.hub ** 2)) / 4;
  const [u1, u2] = [(p.om * p.eye) / 2, (p.om * p.D2) / 2];
  const slip = wiesner(Math.PI / 2 - p.out, p.n);
  const block = 1 - (p.n * p.t) / (Math.PI * p.D2 * Math.sin(p.out));
  if (!(block > 0.4)) throw new TurboError(tr("lopatky na výstupu zaplní většinu obvodu"), tr("zmenši tloušťku nebo počet lopatek"));
  const A2 = Math.PI * p.D2 * p.b2 * block;
  const n = (p.om * 30) / Math.PI;
  // bezrázový průtok: proud na střední vstupní hraně sedí na lopatku
  const block1 = Math.max(0.5, 1 - (p.n * p.t) / (Math.PI * p.eye * Math.sin(p.b1)));
  const q0 = u1 * Math.tan(p.b1) * A1 * block1;
  const cu2 = (q: number) => slip * u2 - q / A2 / Math.tan(p.out);
  const eul = (q: number) => (u2 * cu2(q)) / G;
  if (!(eul(q0) > 0)) throw new TurboError(tr("v bezrázovém průtoku kolo nedává žádnou výšku"), tr("zvětši šířku nebo úhel lopatky na výstupu"));
  const m0 = 0.1;
  /** hydraulická účinnost v nejlepším bodě */
  let etaH = 0.85;
  let nq = 30;
  for (let i = 0; i < 30; i++) {
    nq = (n * Math.sqrt(q0)) / (etaH * eul(q0)) ** 0.75;
    const m = m0 * Math.min(1, (45 / nq) ** 0.06);
    etaH = Math.max(0.3, 1 - 0.055 * (1 / q0) ** m - 0.2 * (0.26 - lg(nq / 25)) ** 2);
  }
  const leak = nq < 27 ? 4.1 / nq ** 1.6 : 0.15 / nq ** 0.6;
  const re = (p.rho * u2 * p.D2) / 2 / p.mu;
  const disc = 0.5 * 0.0756 * re ** -0.2 * p.rho * p.om ** 3 * (p.D2 / 2) ** 5;
  const H0 = etaH * eul(q0);
  const kf = ((1 - etaH) * eul(q0)) / (q0 * (1 + leak)) ** 2;
  const mech = 0.0045 * q0 ** -0.4 * (1500 / n) ** 0.3 * ((p.rho * G * q0 * H0) / 0.8);
  /** náraz: rozdíl obvodové rychlosti na vstupu a proti spirále na výstupu */
  const shock = (q: number) => (0.5 * (u1 * (1 - q / q0)) ** 2 + 0.5 * (cu2(q) - (cu2(q0) * q) / q0) ** 2 * 0.35) / (2 * G);
  const npsh = (q: number, lw: number) => {
    const c = q / A1;
    const w = Math.hypot(c / block1, u1);
    const i = p.b1 - Math.atan(c / block1 / u1);
    return (1.1 * c * c + (lw + 0.25 * Math.max(0, Math.abs(Math.sin(i)) - 0.03) * 4) * w * w) / (2 * G);
  };
  const at = (q: number): PumpPoint => {
    const Q = q + leak * q0;
    const one = eul(Q) - kf * Q * Q - shock(Q);
    const P = p.stages * (p.rho * G * Q * eul(Q) + disc) + mech;
    const H = p.stages * one;
    return { q, H, P, eta: Math.max(0, (p.rho * G * q * H) / P), npshr: npsh(q, 0.2), etaH: one / eul(Q) };
  };
  const now = at(p.q);
  const curve = Array.from({ length: 31 }, (_, i) => at((i * 1.5 * q0) / 30)).filter((c) => c.H > 0);
  const limits: string[] = [];
  const x = p.q / q0;
  if (!(now.H > 0)) throw new TurboError(tr("při průtoku {0} l/min už kolo nedává žádnou výšku", Math.round(p.q * 60_000)), tr("zmenši průtok nebo zvětši kolo"));
  if (x < 0.5 || x > 1.25) limits.push(tr("průtok je {0} % bezrázového průtoku kola, výpočet platí od 50 do 125 %", Math.round(100 * x)));
  if (nq < 10 || nq > 100) limits.push(tr("rychloběžnost nq {0} je mimo rozsah 10 až 100", nq.toFixed(0)));
  if (q0 < 0.005) limits.push(tr("čerpadlo menší než 5 l/s, účinnost se odhaduje mimo rozsah podkladů"));
  const cm1 = p.q / A1 / block1;
  const Q = p.q + leak * q0;
  const psuc = p.ps === undefined ? undefined : (p.ps - p.pv - p.lossS) / (p.rho * G) + p.level;
  return {
    ...now, q0, etaV: p.q / Q, etaM: 1 - (mech + p.stages * disc) / now.P, euler: p.stages * eul(Q), shock: p.stages * shock(Q), disc: p.stages * disc, nq, slip, npshRange: [npsh(p.q, 0.1), npsh(p.q, 0.3)], npsha: psuc,
    in: { U: u1, cm: cm1, w: Math.hypot(cm1, u1), beta: Math.atan(cm1 / u1), i: p.b1 - Math.atan(cm1 / u1) }, out: { U: u2, cm: Q / A2, cu: cu2(Q), wu: u2 - cu2(Q) }, curve, limits, sag: curve.length > 3 && Math.max(...curve.map((c) => c.H)) > curve[0].H * 1.001,
  };
}
/** přibližná celková účinnost jednostupňového čerpadla se spirálou podle Gülicha (kap. 3, statistika) – na srovnání */
export const gulich = (q: number, nq: number): number => 1 - 0.095 * (1 / q) ** (0.1 * (45 / nq) ** 0.06) - 0.35 * (0.35 - lg(nq / 23)) ** 2;
