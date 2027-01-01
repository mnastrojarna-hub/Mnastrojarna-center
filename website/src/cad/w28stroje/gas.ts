/** Vlna 28, SI28-08 – plyn a vzduch pro točivé stroje: ideální plyn se stálým κ, izoentropické vztahy, standardní atmosféra ISO 2533. Jednotky SI, K. */
import { tr } from "../i18n";

export const RAD = Math.PI / 180;
export const SEA = { T: 288.15, p: 101_325 };

/** zadání nejde spočítat; věta jde rovnou uživateli */
export class TurboError extends Error {
  constructor(what: string, fix?: string) {
    super(tr("stroj: {0}", fix ? `${what} – ${fix}` : what));
  }
}
export type Gas = { name: string; R: number; k: number; cp: number; mu: (T: number) => number };
const gas = (name: string, R: number, k: number, mu: Gas["mu"]): Gas => ({ name, R, k, cp: (k * R) / (k - 1), mu });
/** Sutherland */
const suth = (mu0: number, S: number) => (T: number) => (mu0 * (T / 273.15) ** 1.5 * (273.15 + S)) / (T + S);
export const AIR = (): Gas => gas(tr("vzduch"), 287.05, 1.4, suth(1.716e-5, 110.4));
/** spaliny uhlovodíků s přebytkem vzduchu, střední hodnoty 900 až 1600 K */
export const BURNT = (): Gas => gas(tr("spaliny"), 287.05, 1.333, suth(1.716e-5, 110.4));
export const ARGON = (): Gas => gas(tr("argon"), 208.13, 1.667, suth(2.1e-5, 144));
export const ownGas = (k: number, R: number): Gas => gas(tr("vlastní plyn"), R, k, suth(1.716e-5, 110.4));

/** Machovo číslo z hustoty toku m·√(RT0/κ)/(A·p0); `null` = průřez takové množství nepropustí */
export function machOf(g: Gas, flux: number, T0: number, p0: number): number | null {
  const want = (flux * Math.sqrt((g.R * T0) / g.k)) / p0;
  const f = (M: number) => M * (1 + ((g.k - 1) / 2) * M * M) ** (-(g.k + 1) / (2 * (g.k - 1)));
  if (want > f(1)) return null;
  let [lo, hi] = [0, 1];
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2;
    if (f(m) < want) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}
export type Air = { T: number; p: number; rho: number; a: number };
/** standardní atmosféra do 20 km; výška geopotenciální v m, odchylka teploty v K */
export function isa(h: number, dT = 0): Air {
  if (!(h >= -1000 && h <= 20_000)) throw new TurboError(tr("výška {0} m je mimo standardní atmosféru", Math.round(h)), tr("zadej výšku od −1000 do 20 000 m"));
  const Tt = 216.65;
  const Ts = h < 11_000 ? SEA.T - 0.0065 * h : Tt;
  const p11 = SEA.p * (Tt / SEA.T) ** 5.25588;
  const p = h < 11_000 ? SEA.p * (Ts / SEA.T) ** 5.25588 : p11 * Math.exp((-9.80665 * (h - 11_000)) / (287.05287 * Tt));
  const T = Ts + dT;
  return { T, p, rho: p / (287.05287 * T), a: Math.sqrt(1.4 * 287.05287 * T) };
}
/** kořen na intervalu se změnou znaménka */
export function bisect(f: (x: number) => number, lo: number, hi: number, n = 70): number {
  const s = Math.sign(f(lo));
  for (let i = 0; i < n; i++) {
    const m = (lo + hi) / 2;
    if (Math.sign(f(m)) === s) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}
