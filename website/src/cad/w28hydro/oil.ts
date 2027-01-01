/**
 * Vlna 28, LT28-02 – olej jako stlačitelná kapalina s pohlceným vzduchem a odpory průtoku. Jednotky SI, tlaky absolutní.
 *
 * Objem r(p) = V(p)/V(p0) směsi: olej se stálým modulem pružnosti K a bubliny vzduchu podle p·Vⁿ = konst. (Merritt, Hydraulic Control
 * Systems, 1967, kap. 2). Modul směsi je −V·dp/dV, při nízkém tlaku ho určuje vzduch. Všechny průtoky v síti se vedou v objemu při
 * okolním tlaku, takže bilance hmoty je součet.
 */
import { PATM } from "../w28pneu/air";
import { colebrook, RE_LAM, RE_TURB } from "../w28potrubi/flow";

/** modul pružnosti oleje Pa, podíl vzduchu při okolním tlaku, hustota a dynamická viskozita */
export type Oil = { K: number; air: number; rho: number; mu: number };
/** běžné hodnoty, když nejsou zadané */
export const K_OIL = 1.4e9;
export const AIR0 = 0.01;
/** polytropa bublin: rychlý děj bez výměny tepla */
const N = 1.4;
/** bez vzduchu by tlak klesl pod nulu; stopa odpovídá parám v dutině */
const TRACE = 1e-5;

const alpha = (o: Oil): number => Math.max(TRACE, o.air);
/** poměrný objem směsi a jeho derivace podle tlaku */
export function ratio(o: Oil, p: number): [number, number] {
  const a = alpha(o);
  const e = (1 - a) * Math.exp(-(p - PATM) / o.K);
  const g = a * (PATM / p) ** (1 / N);
  return [e + g, -e / o.K - g / (N * p)];
}
/** modul pružnosti směsi Pa */
export const modulus = (o: Oil, p: number): number => {
  const [r, d] = ratio(o, p);
  return -r / d;
};
/** ∫ r dp od okolního tlaku: energie Pa na jednotku objemu při okolním tlaku (entalpie) */
export function enthalpy(o: Oil, p: number): number {
  const a = alpha(o);
  const q = 1 - 1 / N;
  return (1 - a) * o.K * -Math.expm1(-(p - PATM) / o.K) + (a * PATM * ((p / PATM) ** q - 1)) / q;
}

/** dusík v akumulátoru: objem m³, plnicí tlak a tlak, při kterém byl nabitý a vychladlý (absolutně), exponent polytropy */
export type Gas = { V: number; p0: number; full: number; n: number };
/** objem plynu po vyrovnání teploty při nabitém tlaku */
const packed = (g: Gas): number => (g.full > g.p0 ? (g.V * g.p0) / g.full : g.V);
/** tlak, při kterém plyn zaplní celý akumulátor a olej dojde */
export const emptyAt = (g: Gas): number => Math.max(g.full, g.p0) * (packed(g) / g.V) ** g.n;
/** olej v akumulátoru m³ a jeho derivace podle tlaku */
export function stored(g: Gas, p: number): [number, number] {
  const v = packed(g) * (Math.max(g.full, g.p0) / p) ** (1 / g.n);
  return v >= g.V ? [0, 0] : [g.V - v, v / (g.n * p)];
}
/** práce přijatá plynem od prázdného stavu J */
export function gasWork(g: Gas, p: number): number {
  const pe = emptyAt(g);
  if (p <= pe) return 0;
  const P = Math.max(g.full, g.p0);
  const v = packed(g);
  if (g.n === 1) return v * P * Math.log(p / pe);
  const k = (g.n - 1) / g.n;
  return ((v * P ** (1 / g.n)) / (g.n - 1)) * (p ** k - pe ** k);
}

/** pod tímto rozdílem tlaků přechází odmocnina plynule do přímky (Pa) */
const SOFT = 2e3;
/** zpětný ventil je celý otevřený při rozdílu Pa */
const CRACK = 5e4;
/** průtok clonou nebo hranou rozvodiče m³/s: Q = k·√Δp, lichý a hladký v nule */
export const orifice = (k: number, dp: number): number => (k * dp) / Math.sqrt(Math.sqrt(dp * dp + SOFT * SOFT));
/** dva odpory za sebou */
export const inRow = (a: number, b: number): number => 1 / Math.sqrt(1 / a ** 2 + 1 / b ** 2);
/** odpor s jiným průtokem v každém směru (škrticí ventil se zpětným) */
export function oneWay(ab: number, ba: number, dp: number): number {
  const s = Math.min(1, Math.max(0, (dp / CRACK + 1) / 2));
  return orifice(ba + (ab - ba) * s * s * (3 - 2 * s), dp);
}
/** konstanta z katalogu: průtok m³/s při ztrátě Pa */
export const kOf = (q: number, dp: number): number => q / Math.sqrt(dp);
/** clona průměru d, součinitel cd */
export const hole = (d: number, cd: number, rho: number): number => (cd * (Math.PI * d * d) / 4) * Math.sqrt(2 / rho);

export type Tube = { d: number; l: number; /** tloušťka ocelové stěny m */ wall?: number; hose?: boolean };
const E_STEEL = 2.1e11;
/** hadice: objem naroste asi o 3 % na 200 bar (řád z katalogů vysokotlakých hadic s ocelovým opletem) */
export const HOSE = 0.03 / 2e7;
/** poddajnost stěny: poměrný růst objemu na Pa */
export const giveOf = (t: Tube): number => (t.hose ? HOSE : t.wall ? t.d / (E_STEEL * t.wall) : 0);
/** rychlost tlakové vlny m/s (Korteweg) */
export const waveSpeed = (o: Oil, t: Tube, p: number): number => 1 / Math.sqrt(o.rho * (1 / modulus(o, p) + giveOf(t)));
/** ztráta třením Pa, lichá a spojitá (viskozita 0 = bez tření): laminárně 64/Re, nad Re 4000 Colebrook, mezi nimi plynule */
export function drag(o: Oil, t: Tube, q: number): number {
  const A = (Math.PI * t.d ** 2) / 4;
  const lam = (32 * o.mu * t.l * q) / (A * t.d ** 2);
  if (!o.mu) return 0;
  const re = (o.rho * Math.abs(q) * t.d) / (A * o.mu);
  if (re <= RE_LAM) return lam;
  const turb = (f: number) => (f * t.l * o.rho * q * Math.abs(q)) / (2 * t.d * A * A);
  const rel = (t.hose ? 5e-6 : 1.5e-6) / t.d;
  if (re >= RE_TURB) return turb(colebrook(re, rel));
  const s = (re - RE_LAM) / (RE_TURB - RE_LAM);
  return turb((1 - s) * (64 / re) + s * colebrook(RE_TURB, rel));
}
