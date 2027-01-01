/**
 * Vlna 28, LT28-04 – vodič z fyziky: odpor podle materiálu a teploty, trvalý proud volně ve vzduchu z tepelné rovnováhy
 * a ohřátí zkratem bez odvodu tepla (adiabaticky). Normové tabulky uložení se neopisují – dovolený proud z nich zadá uživatel (Iz).
 */
export const METAL = {
  /** měrný odpor při 20 °C [Ω·mm²/m], teplotní součinitel [1/K], hustota [kg/m³], měrné teplo [J/(kg·K)] */
  Cu: { rho: 1 / 58, alpha: 0.00393, d: 8900, c: 385 },
  Al: { rho: 0.02826, alpha: 0.00403, d: 2700, c: 900 },
} as const;
export type Metal = keyof typeof METAL;
/** odpor 1 m vodiče průřezu S [mm²] při teplotě T [°C] */
export const perMetre = (S: number, mat: Metal, T: number): number => (METAL[mat].rho * (1 + METAL[mat].alpha * (T - 20))) / S;

/** tloušťka izolace [m], se kterou se počítá ohřátí ve vzduchu */
export const SHEATH = 0.0008;
export const T_MAX = 70;
export const T_SHORT = 160;
/** teplo odvedené z 1 m vodorovného válce průměru D do klidného vzduchu [W/m]: volné proudění (Churchill a Chu) a sálání */
export function lossPerMetre(D: number, Ts: number, Ta: number): number {
  const Tf = (Ts + Ta) / 2 + 273.15;
  const nu = 1.327e-5 * (Tf / 273.15) ** 1.75;
  const lam = 0.0241 * (Tf / 273.15) ** 0.82;
  const Pr = 0.71;
  const Ra = ((9.81 * Math.abs(Ts - Ta) * D ** 3) / (Tf * nu * nu)) * Pr;
  const Nu = (0.6 + (0.387 * Ra ** (1 / 6)) / (1 + (0.559 / Pr) ** (9 / 16)) ** (8 / 27)) ** 2;
  const rad = 0.9 * 5.670374e-8 * ((Ts + 273.15) ** 4 - (Ta + 273.15) ** 4);
  return Math.PI * D * ((Nu * lam) / D * (Ts - Ta) + rad);
}
/** trvalý proud, při kterém se jádro jediného vodiče volně ve vzduchu ohřeje na Tmax [A] */
export function freeAir(S: number, mat: Metal, Ta: number, Tmax = T_MAX): number {
  const d = Math.sqrt((4 * S) / Math.PI) * 1e-3;
  const D = d + 2 * SHEATH;
  const R = perMetre(S, mat, Tmax);
  // izolace PVC, 0,17 W/(m·K): povrch je chladnější než jádro
  let Ts = Tmax;
  for (let i = 0; i < 60; i++) Ts = (Ts + (Tmax - (lossPerMetre(D, Ts, Ta) * Math.log(D / d)) / (2 * Math.PI * 0.17))) / 2;
  return Tmax > Ta ? Math.sqrt(lossPerMetre(D, Ts, Ta) / R) : 0;
}
/** součinitel k [A·√s/mm²] pro ohřátí z T1 na T2 bez odvodu tepla: I²t = k²·S² */
export function adiabaticK(mat: Metal, T1: number, T2 = T_SHORT): number {
  const m = METAL[mat];
  const a = m.alpha;
  return Math.sqrt(((m.c * m.d * 1e-9) / (m.rho * 1e-3 * a)) * Math.log((1 + a * (T2 - 20)) / (1 + a * (T1 - 20))));
}
