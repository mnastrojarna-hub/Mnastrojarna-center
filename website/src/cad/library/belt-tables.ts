/**
 * Průřezy a délky klínových, násobných, variátorových a drážkových (Poly-V) řemenů. Rozměry v mm.
 *
 * Zdroje: katalogy a převodní tabulky výrobců a prodejců řemenů podle DIN 2215 / ISO 4184 (klasické), DIN 7753-1 (úzké), DIN 7722 /
 * ISO 5289 (oboustranné), ISO 5291 (násobné), ISO 1604 (variátorové), ISO 9982 / DIN 7867 (Poly-V). Každý údaj má shodu aspoň dvou
 * tabulek, pokud u něj není „jeden zdroj“ nebo „orientačně“.
 */

/** Profil klínového řemene: horní šířka b, výška h, spodní šířka u, výpočtová šířka bd; převody délek Ld = Li + li, La = Ld + dl. */
export type VProfile = { b: number; h: number; u: number; /** 0 = palcový profil: výpočtová čára je vnější délka La */ bd: number; dl: number; li: number; /** nejmenší doporučená řemenice */ dmin: number; /** číselné označení šířkou (A = 13) */ alt?: string; /** katalogová řada délek (Ld, u palcových La) */ lens?: string; /** palcová označení (vnitřní délka v palcích) */ inch?: boolean };

const ISO_A = "630 700 790 890 990 1100 1250 1430 1550 1640 1750 1940 2050 2200 2300 2480 2700";
const ISO_B = "930 1000 1100 1210 1370 1560 1760 1950 2180 2300 2500 2700 2870 3200 3600 4060 4430 4820 5370 6070";
/** klasické DIN 2215 / ISO 4184 – průřez, spodní šířka, bd i převody délek mají shodu tří převodních tabulek; délky Ld podle ISO 4184 */
export const V_CLASSIC: Record<string, VProfile> = {
  "5": { b: 5, h: 3, u: 2.8, bd: 4.2, dl: 8, li: 11, dmin: 20 },
  "6": { b: 6, h: 4, u: 3.3, bd: 5.3, dl: 10, li: 15, dmin: 28, alt: "Y" },
  "8": { b: 8, h: 5, u: 4.5, bd: 6.7, dl: 12, li: 19, dmin: 40 },
  Z: { b: 10, h: 6, u: 5.9, bd: 8.5, dl: 16, li: 22, dmin: 50, alt: "10", inch: true, lens: "405 475 530 625 700 780 920 1080 1330 1420 1540" },
  A: { b: 13, h: 8, u: 7.5, bd: 11, dl: 20, li: 30, dmin: 71, alt: "13", inch: true, lens: ISO_A },
  B: { b: 17, h: 11, u: 9.4, bd: 14, dl: 29, li: 40, dmin: 112, alt: "17", inch: true, lens: ISO_B },
  "20": { b: 20, h: 12.5, u: 11.4, bd: 17, dl: 31, li: 48, dmin: 160 },
  C: { b: 22, h: 14, u: 12.3, bd: 19, dl: 30, li: 58, dmin: 180, alt: "22", inch: true, lens: "1565 1760 1950 2195 2420 2715 2880 3080 3520 4060 4600 5380 6100 6815 7600 9100 10700" },
  "25": { b: 25, h: 16, u: 14, bd: 21, dl: 39, li: 61, dmin: 250 },
  D: { b: 32, h: 20, u: 18.2, bd: 27, dl: 51, li: 75, dmin: 355, alt: "32", inch: true, lens: "2740 3100 3330 3730 4080 4620 5400 6100 6840 7620 9140 10700 12200 13700 15200" },
  E: { b: 40, h: 25, u: 22.8, bd: 32, dl: 77, li: 80, dmin: 500, alt: "40", inch: true, lens: "4660 5040 5420 6100 6850 7650 9150 12230 13750 15280 16800" },
};

const L_SPZ = "587 612 630 657 670 687 710 722 725 737 750 762 772 787 800 812 837 850 862 875 887 900 912 925 937 950 962 975 987 1000 1012 1020 1030 1037 1060 1090 1112 1120 1137 1150 1162 1180 1220 1237 1250 1262 1280 1287 1312 1320 1332 1337 1360 1387 1400 1420 1437 1450 1462 1487 1500 1512 1537 1550 1562 1587 1600 1650 1700 1732 1737 1750 1800 1850 1900 1950 2000 2030 2060 2120 2137 2180 2240 2280 2300 2360 2430 2500 2580 2650 2720 2800 2900 3000 3070 3150 3250 3350 3450 3550 3650 3850";
const L_SPA = "732 782 800 832 850 875 900 925 932 950 975 982 1000 1030 1060 1082 1090 1107 1120 1132 1150 1157 1180 1207 1220 1232 1250 1280 1307 1320 1332 1360 1382 1400 1425 1450 1482 1500 1550 1582 1600 1632 1650 1657 1682 1700 1732 1750 1782 1800 1832 1850 1882 1900 1932 1950 1982 2000 2032 2060 2120 2180 2240 2300 2360 2430 2450 2475 2500 2532 2580 2650 2720 2732 2800 2832 2882 2900 2932 3000 3070 3150 3250 3350 3450 3550 3650 3750 3870 4000 4250 4500 4870";
const L_SPB = "1250 1280 1320 1360 1400 1450 1500 1520 1550 1580 1600 1650 1700 1750 1800 1850 1900 1950 2000 2020 2060 2120 2150 2180 2240 2300 2360 2430 2500 2530 2580 2650 2720 2800 2840 2900 3000 3070 3150 3170 3250 3350 3450 3550 3650 3750 3840 3870 4000 4100 4120 4250 4370 4500 4560 4620 4650 4750 4870 5000 5300 5600 6000 6300 6700 7100 7500 8000 10000";
const L_SPC = "2000 2120 2240 2360 2500 2650 2800 3000 3080 3150 3350 3550 3650 3750 3810 3912 4000 4100 4250 4500 4750 5000 5300 5600 6000 6300 6500 6700 7100 7500 8000 8500 9000 9500 10000 10600 11200 11800 12500 14000 20000";
const W = {
  Z: { b: 9.7, h: 8, u: 4.2, bd: 8.5, dl: 13, li: 38 },
  A: { b: 12.7, h: 10, u: 5.8, bd: 11, dl: 18, li: 45 },
  B: { b: 16.3, h: 13, u: 7.3, bd: 14, dl: 22, li: 60 },
  C: { b: 22, h: 18, u: 9.6, bd: 19, dl: 30, li: 83 },
  /** palcové: označení = vnější délka v desetinách palce (3V 500 = 50″ = 1270 mm); spodní šířka z úhlu 38° */
  V3: { b: 9.7, h: 8, u: 4.2, bd: 0, dl: 0, li: 50 },
  V5: { b: 15.8, h: 13, u: 6.85, bd: 0, dl: 0, li: 82 },
  V8: { b: 25.4, h: 23, u: 9.56, bd: 0, dl: 0, li: 145 },
};
const L_3V = "635 673 711 762 800 851 902 952 1016 1080 1143 1206 1270 1346 1422 1524 1600 1702 1803 1905 2032 2159 2286 2413 2540 2692 2845 2997 3175 3353 3556";
/** úzké DIN 7753-1 / ISO 4184 a palcové 3V / 5V / 8V */
export const V_NARROW: Record<string, VProfile> = {
  SPZ: { ...W.Z, dmin: 63, lens: L_SPZ },
  SPA: { ...W.A, dmin: 90, lens: L_SPA },
  SPB: { ...W.B, dmin: 140, lens: L_SPB },
  SPC: { ...W.C, dmin: 224, lens: L_SPC },
  "3V": { ...W.V3, dmin: 67, alt: "9N", lens: L_3V },
  "5V": { ...W.V5, dmin: 180, alt: "15N" },
  "8V": { ...W.V8, dmin: 315, alt: "25N" },
};
/** otevřený bok s vroubkováním: průřez a převody jako hladké; nejmenší řemenice ZX–CX orientačně */
export const V_COGGED: Record<string, VProfile> = {
  XPZ: { ...W.Z, dmin: 56, lens: L_SPZ },
  XPA: { ...W.A, dmin: 71, lens: L_SPA },
  XPB: { ...W.B, dmin: 112, lens: L_SPB },
  XPC: { ...W.C, dmin: 180, lens: L_SPC },
  ZX: { ...V_CLASSIC.Z, alt: "X10", dmin: 40 },
  AX: { ...V_CLASSIC.A, alt: "X13", dmin: 63 },
  BX: { ...V_CLASSIC.B, alt: "X17", dmin: 90 },
  CX: { ...V_CLASSIC.C, alt: "X22", dmin: 140 },
  "3VX": { ...W.V3, dmin: 56, alt: "9NX", lens: L_3V },
  "5VX": { ...W.V5, dmin: 112, alt: "15NX" },
};

/** oboustranné šestihranné DIN 7722 / ISO 5289: šířka uprostřed b, celková výška h (výška BB 13–14 podle výrobce); označení v palcích */
export const V_HEX: Record<string, { b: number; h: number; dmin: number; codes: string }> = {
  AA: { b: 13, h: 10, dmin: 80, codes: "50 53 56 60 63 67 71 75 80 85 90 95 100 106 112 118 125 132 140" },
  BB: { b: 17, h: 13, dmin: 125, codes: "60 63 67 71 75 80 85 90 95 100 106 112 118 125 132 140 150 160 170 180 190 200 212 224 236 250" },
  CC: { b: 22, h: 17, dmin: 224, codes: "132 140 150 160 170 180 190 200 212 224 236 250 265 280 300" },
  DD: { b: 32, h: 25, dmin: 355, codes: "" },
};

/** násobné se společným hřbetem: základní profil, rozteč e a celková výška H (rozteče ISO 5291 / DIN 2211) */
export const V_BANDED: Record<string, { base: string; e: number; H: number; alt?: string }> = {
  SPZ: { base: "SPZ", e: 12, H: 10.5 },
  SPA: { base: "SPA", e: 15, H: 12.5 },
  SPB: { base: "SPB", e: 19, H: 15.6 },
  SPC: { base: "SPC", e: 25.5, H: 22.6 },
  "3V": { base: "3V", e: 10.3, H: 9.9, alt: "9J" },
  "5V": { base: "5V", e: 17.5, H: 15.1, alt: "15J" },
  "8V": { base: "8V", e: 28.6, H: 25.5, alt: "25J" },
  HA: { base: "A", e: 15.88, H: 9.9 },
  HB: { base: "B", e: 19.05, H: 13 },
  HC: { base: "C", e: 25.4, H: 16.2 },
  HD: { base: "D", e: 36.53, H: 22.4 },
};

/** široké variátorové ISO 1604: výpočtová šířka w, horní šířka b, výška h, úhel boků (výpočtová čára asi ¼ výšky pod hřbetem) */
export const V_VARIO: Record<string, { w: number; b: number; h: number; a: number; dmin: number; lens: string }> = {
  W16: { w: 16, b: 17, h: 5, a: 24, dmin: 40, lens: "450 500 560 630 800" },
  W20: { w: 20, b: 21, h: 6.5, a: 27, dmin: 50, lens: "560 630 710 800 900 1000 1120 1250" },
  W25: { w: 25, b: 26, h: 8, a: 27, dmin: 63, lens: "710 800 900 1000 1120 1250 1400 1600" },
  "W31.5": { w: 31.5, b: 33, h: 10, a: 27, dmin: 80, lens: "900 1000 1120 1250 1400 1600 1800" },
  W40: { w: 40, b: 42, h: 13, a: 27, dmin: 100, lens: "1000 1120 1250 1400 1500 1600 1700 1800 2000 2240 2500" },
  W50: { w: 50, b: 52, h: 16, a: 30, dmin: 125, lens: "1120 1150 1250 1400 1600 1700 1800 2000 2240 2500 2800 3150" },
  W63: { w: 63, b: 65, h: 20, a: 30, dmin: 160, lens: "1600 1800 2000 2240 2500 2800 3150 3550 4000" },
  W80: { w: 80, b: 83, h: 26, a: 30, dmin: 200, lens: "1800 2240 2500 2800 3150 3550 4000" },
};

/**
 * Poly-V ISO 9982 / DIN 7867: rozteč žeber e, celková výška H, výška žebra hr, zaoblení vrcholu drážky rt; řemenice: nejmenší
 * okraj f a nejmenší účinný průměr. Výška žebra PH a PM má jen jeden zdroj.
 */
export const POLYV: Record<string, { e: number; H: number; hr: number; rt: number; f: number; dmin: number; lens?: string }> = {
  PH: { e: 1.6, H: 2.5, hr: 1.5, rt: 0.15, f: 1.3, dmin: 13 },
  PJ: { e: 2.34, H: 3.5, hr: 1.3, rt: 0.2, f: 1.8, dmin: 20, lens: "273 294 332 353 401 454 480 502 530 556 567 594 607 619 634 657 704 708 759 777 797 817 835 852 861 887 911 937 962 988 1013 1089 1140 1165 1191 1201 1242 1318 1343" },
  PK: { e: 3.56, H: 4.3, hr: 2, rt: 0.25, f: 2.5, dmin: 45 },
  PL: { e: 4.7, H: 6.2, hr: 3.3, rt: 0.4, f: 3.3, dmin: 75 },
  PM: { e: 9.4, H: 13, hr: 10, rt: 0.75, f: 6.4, dmin: 180 },
};

/** běžné průměry kruhových (a strany čtvercových) PU řemenů a nejmenší řemenice (dvě tabulky výrobců se liší o 10–20 %, vzata větší) */
export const ROUND_SIZES: Record<string, number> = { "2": 20, "3": 30, "4": 40, "5": 50, "6": 60, "7": 70, "8": 80, "10": 100, "12": 140, "15": 180, "18": 220, "20": 280 };
/** vypouklost ploché řemenice do šířky 250 mm (ISO 22): do průměru → výška h */
export const CROWN: [number, number][] = [[112, 0.3], [140, 0.4], [180, 0.5], [224, 0.6], [280, 0.8], [500, 1], [710, 1.2], [1000, 1.2], [1400, 1.5], [2000, 1.8]];

const sets = new Map<string, Set<number>>();
/** je délka v katalogové řadě? null = řadu nemáme */
export function inSeries(lens: string | undefined, L: number): boolean | null {
  if (!lens) return null;
  let s = sets.get(lens);
  if (!s) sets.set(lens, (s = new Set(lens.split(" ").map(Number))));
  return s.has(Math.round(L));
}
