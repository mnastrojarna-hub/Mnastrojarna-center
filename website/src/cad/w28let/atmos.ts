/**
 * Vlna 28, LT28-09 – standardní atmosféra ISA (ISO 2533, do 47 km), země rovná i kulatá, vítr a jednorázový poryv.
 * Výška v rovné zemi je geopotenciální (tíže je stálá), v kulaté geometrická a na geopotenciální se převádí.
 */
export const G0 = 9.80665;
export const RGAS = 287.05287;
const R_ISA = 6_356_766;
export type Air = { T: number; p: number; rho: number; a: number };
/** spodní hranice vrstvy m, teplota K, tlak Pa, spád K/m */
const LAYER: [number, number, number, number][] = [[0, 288.15, 101325, -0.0065]];
for (const [h, l] of [[11_000, 0], [20_000, 0.001], [32_000, 0.0028], [47_000, 0]]) {
  const [h0, T0, p0, l0] = LAYER[LAYER.length - 1];
  const T = T0 + l0 * (h - h0);
  LAYER.push([h, T, p0 * (l0 ? (T / T0) ** (-G0 / (RGAS * l0)) : Math.exp((-G0 * (h - h0)) / (RGAS * T0))), l]);
}
export const H_MAX = 47_000;
/** vzduch v geopotenciální výšce H; `dT` = odchylka teploty od standardu, tlak zůstává */
export function isa(H: number, dT = 0): Air {
  let i = 0;
  while (i < LAYER.length - 1 && H > LAYER[i + 1][0]) i++;
  const [h0, T0, p0, l] = LAYER[i];
  const Ts = T0 + l * (H - h0);
  const p = p0 * (l ? (Ts / T0) ** (-G0 / (RGAS * l)) : Math.exp((-G0 * (H - h0)) / (RGAS * T0)));
  const T = Ts + dT;
  return { T, p, rho: p / (RGAS * T), a: Math.sqrt(1.4 * RGAS * T) };
}
export const geopotential = (h: number): number => (R_ISA * h) / (R_ISA + h);
const P0 = 101325;
const A0 = isa(0).a;
/** kalibrovaná rychlost (údaj rychloměru bez chyb) z Machova čísla a tlaku */
export const calibrated = (M: number, p: number): number => A0 * Math.sqrt(5 * (((p / P0) * ((1 + 0.2 * M * M) ** 3.5 - 1) + 1) ** (2 / 7) - 1));
/** Machovo číslo z kalibrované rychlosti */
export const machOf = (cas: number, p: number): number => Math.sqrt(5 * (((P0 / p) * ((1 + 0.2 * (cas / A0) ** 2) ** 3.5 - 1) + 1) ** (2 / 7) - 1));

/** kulatá rotující země: koule o poloměru R, gravitace GM/r² a odstředivá i Coriolisova síla z rotace */
export type Earth = { R: number; GM: number; spin: number; /** zeměpisná šířka a délka počátku, rad */ lat: number; lon: number };
export const EARTH: Omit<Earth, "lat" | "lon"> = { R: 6_371_007.181, GM: 3.986004418e14, spin: 7.292115e-5 };

/** poryv tvaru 1 − cos: rychlost U, délka náběhu L (na celou šířku 2 L), okamžik vletu, směr v osách letadla na začátku */
export type Gust = { dir: "up" | "side" | "head"; U: number; L: number; t: number };
export type Wind = { /** rychlost vzduchu vůči zemi na sever a východ m/s */ n: number; e: number; gusts: readonly Gust[] };
export const CALM: Wind = { n: 0, e: 0, gusts: [] };
/** okamžitá velikost poryvu; `V` = rychlost letu, kterou letadlo poryvem prolétá */
export function gustAt(g: Gust, t: number, V: number): number {
  const s = (t - g.t) * V;
  return s <= 0 || s >= 2 * g.L ? 0 : (g.U / 2) * (1 - Math.cos((Math.PI * s) / g.L));
}
