/**
 * Vlna 28, LT28-03 – vzduch a průtok odporem podle ISO 6358: vodivost C [m³/(s·Pa)], kritický poměr tlaků b. Normální stav
 * ISO 8778: 20 °C, 1 bar, 65 % vlhkosti (ρ₀ 1,185 kg/m³, R 288 J/(kg·K)). Všechny tlaky jsou absolutní, jednotky SI.
 */
export const KAPPA = 1.4;
export const R_AIR = 288;
export const T0 = 293.15;
export const RHO0 = 1.185;
/** okolní tlak Pa */
export const PATM = 101_325;
/** cv, cp J/(kg·K) */
export const CV = R_AIR / (KAPPA - 1);
export const CP = CV + R_AIR;
/** dm³/(s·bar) → m³/(s·Pa) */
export const DM3SBAR = 1e-8;
/** poměr tlaků, nad kterým průtok přechází hladce v lineární (laminární) – křivka nemá v nule svislou tečnu */
const LAM = 0.995;

export type Orifice = { C: number; b: number };
/** poměrný průtok ψ podle ISO 6358 (1 = kritické proudění) */
export function psi(r: number, b: number): number {
  if (r <= b) return 1;
  if (r >= 1) return 0;
  const f = (x: number) => Math.sqrt(1 - ((x - b) / (1 - b)) ** 2);
  if (r <= LAM) return f(r);
  const s = (1 - r) / (1 - LAM);
  return f(LAM) * s * (1.25 - 0.25 * s * s);
}
/** teplota protékajícího vzduchu: teplota odkud teče; těsně u vyrovnaného tlaku hladký přechod, aby se směr nepřepínal skokem */
export function flowTemp(p1: number, t1: number, p2: number, t2: number): number {
  const s = Math.max(-1, Math.min(1, (p1 - p2) / (Math.max(p1, p2) * (1 - LAM))));
  return (t1 * (1 + s) + t2 * (1 - s)) / 2;
}
/** hmotnostní průtok z `p1` do `p2` kg/s (záporný = opačně) */
export function massFlow(o: Orifice, p1: number, t1: number, p2: number, t2: number, open = 1): number {
  if (!open || p1 === p2) return 0;
  const k = open * o.C * RHO0 * Math.sqrt(T0 / flowTemp(p1, t1, p2, t2));
  return p1 > p2 ? k * p1 * psi(p2 / p1, o.b) : -k * p2 * psi(p1 / p2, o.b);
}
/** vodivost ostré nebo zaoblené trysky z plochy m² a výtokového součinitele: kritický průtok ideálního plynu */
export function nozzle(area: number, cd: number): Orifice {
  const g = (2 / (KAPPA + 1)) ** ((KAPPA + 1) / (2 * (KAPPA - 1)));
  return { C: (cd * area * Math.sqrt(KAPPA / (R_AIR * T0)) * g) / RHO0, b: (2 / (KAPPA + 1)) ** (KAPPA / (KAPPA - 1)) };
}
/** hadice nebo trubka podle ISO 6358-3, příloha: vnitřní průměr a délka v m */
export function hose(d: number, l: number): Orifice {
  const C = (0.029 * d * d) / Math.sqrt(l / d ** 1.25 + 510);
  return { C, b: Math.min(0.528, (474 * C) / (d * d)) };
}
/** katalogový průtok Qn (z 6 na 5 bar přetlaku, m³/s při 20 °C a 1 bar) → C */
export const fromQn = (q: number, b: number): number => q / (7e5 * psi(6 / 7, b));
export const toQn = (o: Orifice): number => o.C * 7e5 * psi(6 / 7, o.b);
/** odpory za sebou: 1/C³ = Σ 1/C³ (ISO 6358-3), b podle nejužšího místa */
export function series(...o: readonly Orifice[]): Orifice {
  const C = o.reduce((a, x) => a + x.C ** -3, 0) ** (-1 / 3);
  return { C, b: 1 - C * C * o.reduce((a, x) => a + (1 - x.b) / (x.C * x.C), 0) };
}
