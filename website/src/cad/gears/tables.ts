/**
 * Tabulky ozubení: moduly ISO 54 (řada I), řetězy ISO 606 (typ B evropský, ANSI) s příčnou roztečí p_t a výškou destičky h2,
 * pera DIN 6885-1 (z knihovny normálií), ozubené řemeny HTD (ISO 13050) a T (DIN 7721), závity stavěcích šroubů.
 */
import { CHAINS as LIB_CHAINS, HTD, KEYS, keyForShaft } from "../library/tables";
import { TIMING } from "../library/belt-timing-tables";

export { HTD, KEYS, keyForShaft };

/** moduly ISO 54, řada I (doporučená) */
export const MODULES = [0.5, 0.6, 0.8, 1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 16, 20];

export type Chain = { p: number; d1: number; b1: number; pt: number; h2: number };
/**
 * Válečkové řetězy ISO 606: rozteč p, průměr válečku d1, vnitřní šířka b1 (z knihovny normálií), příčná rozteč p_t
 * (víceřadé řetězy) a výška vnitřní destičky h2 (pro největší průměr náboje). ANSI: 35 = 06C (pouzdrový), 40 = 08A,
 * 50 = 10A, 60 = 12A, 80 = 16A. 05B a 35 nemají v normě u víceřadého provedení stejnou řadu jako ostatní – p_t je orientační.
 */
const EXTRA: Record<string, { pt: number; h2: number }> = {
  "05B": { pt: 5.64, h2: 7.11 },
  "06B": { pt: 10.24, h2: 8.26 },
  "08B": { pt: 13.92, h2: 11.81 },
  "10B": { pt: 16.59, h2: 14.73 },
  "12B": { pt: 19.46, h2: 16.13 },
  "16B": { pt: 31.88, h2: 21.08 },
  "20B": { pt: 36.45, h2: 26.42 },
  "24B": { pt: 48.36, h2: 33.4 },
  "35": { pt: 10.13, h2: 9.06 },
  "40": { pt: 14.38, h2: 12.07 },
  "50": { pt: 18.11, h2: 15.09 },
  "60": { pt: 22.78, h2: 18.08 },
  "80": { pt: 29.29, h2: 24.13 },
};
export const CHAINS: Record<string, Chain> = Object.fromEntries(Object.entries(LIB_CHAINS).map(([k, v]) => [k, { ...v, ...EXTRA[k] }]));
export const CHAIN_NAMES = Object.keys(CHAINS);

/**
 * Ozubené řemeny s lichoběžníkovým zubem T (DIN 7721-2, drážka tvaru SE): rozteč p, šířka drážky u dna b_r, hloubka drážky
 * h_g, úhel drážky 2φ (°), zaoblení dna a hlavy, rozdíl roztečného a hlavového průměru 2u (d_a = d_0 − 2u).
 * Za T10 následují profily podle tabulky ozubených řemenů knihovny (library/belt-timing-tables.ts): hlavový průměr je ověřený z tabulek
 * výrobců, drážka je přiblížená – zub řemene se do ní vejde s malou vůlí.
 */
export const TBELTS: Record<string, { p: number; br: number; hg: number; phi: number; rb: number; rt: number; u2: number }> = {
  T5: { p: 5, br: 2.65, hg: 1.25, phi: 40, rb: 0.4, rt: 0.6, u2: 0.85 },
  T10: { p: 10, br: 5.3, hg: 2.6, phi: 40, rb: 0.6, rt: 0.8, u2: 1.85 },
  "T2.5": trapGroove("T2.5", 40, { br: 1.5, hg: 0.75 }),
  T20: trapGroove("T20", 40, { br: 10.15, hg: 5.2 }),
  AT3: trapGroove("AT3", 50),
  AT5: trapGroove("AT5", 50),
  AT10: trapGroove("AT10", 50),
  AT20: trapGroove("AT20", 50),
  MXL: trapGroove("MXL", 40),
  XXL: trapGroove("XXL", 50),
  // palcové: šířka dna a hloubka drážky z tabulky výrobce řemenic (ISO 5294), dno o 2–3 % rozteče širší – jinak nabíhající zub drhne
  XL: trapGroove("XL", 50, { br: 1.37, hg: 1.4 }),
  L: trapGroove("L", 40, { br: 3.29, hg: 2.13 }),
  H: trapGroove("H", 40, { br: 4.49, hg: 2.59 }),
  XH: trapGroove("XH", 40, { br: 8.25, hg: 6.88 }),
  XXH: trapGroove("XXH", 40, { br: 12.23, hg: 10.29 }),
};
/** drážka z rozměrů zubu řemene: o 4 % hlubší, u hlavy zubu o 2 % rozteče širší */
function trapGroove(k: string, phi: number, known?: { br: number; hg: number }) {
  const t = TIMING[k];
  const hg = known?.hg ?? t.h * 1.04;
  const br = known?.br ?? t.tip! + 0.02 * t.p - 2 * (hg - t.h) * Math.tan((phi * Math.PI) / 360);
  return { p: t.p, br, hg, phi, rb: 0, rt: 0, u2: 2 * t.pld };
}
/** obloukové drážky jako HTD: výška h, poloměr r (otvor drážky o 4 % rozteče širší než pata zubu) */
export const ARC_BELTS: Record<string, { p: number; h: number; r: number; pld: number }> = Object.fromEntries(
  ["20M", "2M"].map((k) => {
    const t = TIMING[k];
    const h = t.h * 1.03;
    const w = t.root + 0.04 * t.p;
    return [k, { p: t.p, h, r: (h * h + (w * w) / 4) / (2 * h), pld: t.pld }];
  }),
);
/** drážky S a R: boky = oblouky o poloměru šířky zubu (střed v protější hraně) s vůlí 0,02 rozteče, dno na patní kružnici */
export const STD_BELTS: Record<string, { p: number; h: number; r: number; w: number; pld: number }> = Object.fromEntries(
  Object.entries(TIMING).filter(([, t]) => t.kind === "std").map(([k, t]) => [k, { p: t.p, h: t.h * 1.04, r: t.root + 0.02 * t.p, w: t.root, pld: t.pld }]),
);
export const BELT_NAMES = [...Object.keys(HTD), ...Object.keys(TBELTS), ...Object.keys(STD_BELTS), ...Object.keys(ARC_BELTS)];
/** rozteč, hloubka drážky a rozdíl roztečného a hlavového průměru kteréhokoli profilu */
export function beltInfo(k: string): { p: number; hg: number; u2: number } | undefined {
  const c = HTD[k] ?? ARC_BELTS[k] ?? STD_BELTS[k];
  if (c) return { p: c.p, hg: c.h, u2: 2 * c.pld };
  const t = TBELTS[k];
  return t && { p: t.p, hg: t.hg, u2: t.u2 };
}
/** název profilu: HTD 5M, T5, S8M… */
export const beltTitle = (k: string): string => (HTD[k] || k === "20M" ? `HTD ${k}` : k);

/** stavěcí šroub: závit → průměr vrtáku pro závit (ISO 2306) */
export const SET_SCREWS: Record<string, number> = { M3: 2.5, M4: 3.3, M5: 4.2, M6: 5, M8: 6.8, M10: 8.5, M12: 10.2 };
