/**
 * Vlna 28, SI28-10 – přestup tepla mezi tekutinou a povrchem dílu. Kritériální rovnice z veřejné literatury; platí pro střední
 * hodnotu po povrchu, rozptyl proti měření je v H_ERR, se s ním počítá v závěru.
 *
 * Obtékané těleso: Krischer a Kast / Gnielinski 1975 (VDI Wärmeatlas, kap. G): Nu = 0,3 + √(Nu_lam² + Nu_turb²) na délce
 * povrch / obvod průmětu, 10 < Re < 10⁷. Kanál: Gnielinski 1976 pro Re 3 000 až 5·10⁶, pod 2 300 laminárně Hausen; mezi nimi přechod.
 */
import { tr } from "../i18n";
import type { FluidSpec } from "../w28potrubi/fluid";

/** vodivost W/(m·K), měrné teplo J/(kg·K) */
export type Carry = { k: number; cp: number };
/** nejistota součinitele přestupu: kolem tělesa počítá rovnice s neklidným proudem, v hladkém vychází proti válci o 30 až 50 % víc */
export const H_ERR = { outside: 0.4, inside: 0.25 };
const K0 = 273.15;

/** tepelné vlastnosti tekutiny při teplotě t [°C]; null = program je nezná (vlastní kapalina) */
export function carryOf(s: Pick<FluidSpec, "kind">, t: number): Carry | null {
  const T = t + K0;
  if (s.kind === "air") return { k: (2.64638e-3 * T ** 1.5) / (T + 245.4 * 10 ** (-12 / T)), cp: 1006 }; // US Standard Atmosphere 1976
  if (s.kind === "water") {
    const x = T / 300; // IAPWS 2008, kapalná voda při 0,1 MPa
    return { k: 1.663 * x ** -1.15 - 1.7781 * x ** -3.4 + 1.1567 * x ** -6 - 0.432115 * x ** -7.6, cp: 4180 };
  }
  if (s.kind === "oil") return { k: 0.134 - 7e-5 * t, cp: 1800 + 4.2 * t }; // minerální olej, typické hodnoty
  return null;
}

/** rovnoběžně a napříč obtékaný povrch na délce `L` [m]; h ve W/(m²·K) */
export function outside(v: number, L: number, rho: number, mu: number, c: Carry): { h: number; re: number; ok: boolean } {
  const re = (rho * v * L) / mu;
  const pr = (mu * c.cp) / c.k;
  const lam = 0.664 * Math.sqrt(re) * Math.cbrt(pr);
  const turb = (0.037 * re ** 0.8 * pr) / (1 + 2.443 * re ** -0.1 * (pr ** (2 / 3) - 1));
  return { h: ((0.3 + Math.hypot(lam, turb)) * c.k) / L, re, ok: re > 10 && re < 1e7 && pr > 0.6 && pr < 2000 };
}

/** kanál o průměru `d` a délce `L` [m], střední rychlost `v` */
export function inside(v: number, d: number, L: number, rho: number, mu: number, c: Carry): { h: number; re: number; ok: boolean } {
  const re = (rho * v * d) / mu;
  const pr = (mu * c.cp) / c.k;
  const lam = (x: number) => {
    const gz = (x * pr * d) / L;
    return 3.66 + (0.0668 * gz) / (1 + 0.04 * gz ** (2 / 3));
  };
  const turb = (x: number) => {
    const f = (0.79 * Math.log(x) - 1.64) ** -2 / 8;
    return ((f * (x - 1000) * pr) / (1 + 12.7 * Math.sqrt(f) * (pr ** (2 / 3) - 1))) * (1 + (d / L) ** (2 / 3));
  };
  const g = Math.max(0, Math.min(1, (re - 2300) / 1700));
  const nu = g === 0 ? lam(re) : g === 1 ? turb(re) : (1 - g) * lam(2300) + g * turb(4000);
  return { h: (nu * c.k) / d, re, ok: pr > 0.5 && pr < 2000 && re < 5e6 && (g === 0 || g === 1) };
}
/** teplota stěny bez výměny tepla v rychlém vzduchu [°C] (součinitel obnovy pro turbulentní vrstvu) */
export const recovery = (t: number, v: number, c: Carry, pr = 0.71): number => t + (Math.cbrt(pr) * v * v) / 2 / c.cp;
export const noCarry = (): string => tr("souběh: u vlastní tekutiny program nezná vodivost a měrné teplo, teplo s ní nespočítá – zvolte vodu, olej nebo vzduch, nebo nechte teplo stranou");
