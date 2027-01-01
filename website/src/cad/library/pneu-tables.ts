/**
 * PN28 – rozměry z norem. Zdroj: bezplatné ukázky norem od vydavatele (standards.iteh.ai), porovnané 1. 1. 2027:
 * ISO 15552:2018 tab. 2, ISO 21287:2004 tab. 2, ISO 6432:2015 tab. 1 a ISO 6432:1985 tab. 3 a 4, ISO 8139:2009 tab. 1,
 * ISO 8140:2018 tab. 1, ISO 5599-1:1989 tab. 1, ISO 15407-1:2000 tab. 1. Písmena sloupců jsou písmena z norem.
 */
/** E = čtverec tělesa (norma udává jen největší přípustný), TG rozteč šroubů, RT závit, BG jeho hloubka, B středicí Ø d11, VA jeho výška */
export type Cyl15552 = { E: number; TG: number; RT: string; BG: number; B: number; VA: number; WH: number; L8: number; PL: number; KK: string; A: number; SW: number; MM: number; EE: string };
export const ISO15552: Record<number, Cyl15552> = {
  32: { E: 46.5, TG: 32.5, RT: "M6", BG: 16, B: 30, VA: 4, WH: 26, L8: 94, PL: 13, KK: "M10×1,25", A: 22, SW: 10, MM: 12, EE: "G1/8" },
  40: { E: 54, TG: 38, RT: "M6", BG: 16, B: 35, VA: 4, WH: 30, L8: 105, PL: 14, KK: "M12×1,25", A: 24, SW: 13, MM: 16, EE: "G1/4" },
  50: { E: 65, TG: 46.5, RT: "M8", BG: 16, B: 40, VA: 4, WH: 37, L8: 106, PL: 14, KK: "M16×1,5", A: 32, SW: 17, MM: 20, EE: "G1/4" },
  63: { E: 75, TG: 56.5, RT: "M8", BG: 16, B: 45, VA: 4, WH: 37, L8: 121, PL: 16, KK: "M16×1,5", A: 32, SW: 17, MM: 20, EE: "G3/8" },
  80: { E: 93, TG: 72, RT: "M10", BG: 17, B: 45, VA: 4, WH: 46, L8: 128, PL: 16, KK: "M20×1,5", A: 40, SW: 22, MM: 25, EE: "G3/8" },
  100: { E: 110, TG: 89, RT: "M10", BG: 17, B: 55, VA: 4, WH: 51, L8: 138, PL: 18, KK: "M20×1,5", A: 40, SW: 22, MM: 25, EE: "G1/2" },
  125: { E: 140, TG: 110, RT: "M12", BG: 20, B: 60, VA: 6, WH: 65, L8: 160, PL: 18, KK: "M27×2", A: 54, SW: 27, MM: 32, EE: "G1/2" },
  160: { E: 180, TG: 140, RT: "M16", BG: 24, B: 65, VA: 6, WH: 80, L8: 180, PL: 25, KK: "M36×2", A: 72, SW: 36, MM: 40, EE: "G3/4" },
  200: { E: 220, TG: 175, RT: "M16", BG: 24, B: 75, VA: 6, WH: 95, L8: 180, PL: 25, KK: "M36×2", A: 72, SW: 36, MM: 40, EE: "G3/4" },
};
/** ZA délka tělesa, WH výška pístnice nad čelem, KF vnitřní a KK vnější závit pístnice, AF hloubka KF, A délka KK */
export type Cyl21287 = { E: number; TG: number; RT: string; BG: number; RR: number; WH: number; ZA: number; PL: number; KF: string; AF: number; KK: string; A: number; MM: number; EE: string };
export const ISO21287: Record<number, Cyl21287> = {
  20: { E: 36, TG: 22, RT: "M5", BG: 15, RR: 4.1, WH: 6, ZA: 37, PL: 5, KF: "M6", AF: 10, KK: "M8×1,25", A: 16, MM: 10, EE: "M5" },
  25: { E: 40, TG: 26, RT: "M5", BG: 15, RR: 4.1, WH: 6, ZA: 39, PL: 5, KF: "M6", AF: 10, KK: "M8×1,25", A: 16, MM: 10, EE: "M5" },
  32: { E: 48, TG: 32.5, RT: "M6", BG: 16, RR: 5.1, WH: 7, ZA: 44, PL: 7.5, KF: "M8", AF: 12, KK: "M10×1,25", A: 19, MM: 12, EE: "G1/8" },
  40: { E: 55, TG: 38, RT: "M6", BG: 16, RR: 5.1, WH: 7, ZA: 45, PL: 7.5, KF: "M8", AF: 12, KK: "M10×1,25", A: 19, MM: 12, EE: "G1/8" },
  50: { E: 66, TG: 46.5, RT: "M8", BG: 16, RR: 6.4, WH: 8, ZA: 45, PL: 7.5, KF: "M10", AF: 16, KK: "M12×1,25", A: 22, MM: 16, EE: "G1/8" },
  63: { E: 77, TG: 56.5, RT: "M8", BG: 16, RR: 6.4, WH: 8, ZA: 49, PL: 7.5, KF: "M10", AF: 16, KK: "M12×1,25", A: 22, MM: 16, EE: "G1/8" },
  80: { E: 95, TG: 72, RT: "M10", BG: 17, RR: 8.4, WH: 10, ZA: 54, PL: 7.5, KF: "M12", AF: 20, KK: "M16×1,5", A: 28, MM: 20, EE: "G1/8" },
  100: { E: 114, TG: 89, RT: "M10", BG: 17, RR: 8.4, WH: 10, ZA: 67, PL: 7.5, KF: "M12", AF: 20, KK: "M16×1,5", A: 28, MM: 20, EE: "G1/8" },
};
/** OD trubka (obvyklá, norma ji neurčuje), BE závit na krku, WF čelo → osazení pístnice, XC čep oka → osazení pístnice, EW šířka oka, CD čep, L volno za čepem */
export type Cyl6432 = { OD: number; MM: number; KK: string; A: number; EE: string; BE: string; WF: number; XC: number; EW: number; CD: number; L: number };
export const ISO6432: Record<number, Cyl6432> = {
  8: { OD: 14, MM: 4, KK: "M4", A: 12, EE: "M5", BE: "M12×1,25", WF: 16, XC: 64, EW: 8, CD: 4, L: 6 },
  10: { OD: 16, MM: 4, KK: "M4", A: 12, EE: "M5", BE: "M12×1,25", WF: 16, XC: 64, EW: 8, CD: 4, L: 6 },
  12: { OD: 18, MM: 6, KK: "M6", A: 16, EE: "M5", BE: "M16×1,5", WF: 22, XC: 75, EW: 12, CD: 6, L: 9 },
  16: { OD: 22, MM: 6, KK: "M6", A: 16, EE: "M5", BE: "M16×1,5", WF: 22, XC: 82, EW: 12, CD: 6, L: 9 },
  20: { OD: 27, MM: 8, KK: "M8", A: 20, EE: "G1/8", BE: "M22×1,5", WF: 24, XC: 95, EW: 16, CD: 8, L: 12 },
  25: { OD: 32, MM: 10, KK: "M10×1,25", A: 22, EE: "G1/8", BE: "M22×1,5", WF: 28, XC: 104, EW: 16, CD: 8, L: 12 },
};
/** ISO 8140 vidlice pístnice AP2: CK čep, CL vnější šířka, CM drážka, CE čep → čelo se závitem, LE hloubka drážky, ER kolem čepu, AV závit */
export const ISO8140: Record<string, { AV: number; CK: number; CE: number; CL: number; CM: number; LE: number; ER: number }> = {
  M4: { AV: 8, CK: 4, CE: 16, CL: 8, CM: 4, LE: 8, ER: 6.5 },
  M6: { AV: 12, CK: 6, CE: 24, CL: 12, CM: 6, LE: 12, ER: 9.5 },
  M8: { AV: 16, CK: 8, CE: 32, CL: 16, CM: 8, LE: 16, ER: 13 },
  "M10×1,25": { AV: 20, CK: 10, CE: 40, CL: 20, CM: 10, LE: 20, ER: 16 },
  "M12×1,25": { AV: 22, CK: 12, CE: 48, CL: 24, CM: 12, LE: 24, ER: 19 },
  "M16×1,5": { AV: 28, CK: 16, CE: 64, CL: 32, CM: 16, LE: 32, ER: 25 },
  "M20×1,5": { AV: 33, CK: 20, CE: 80, CL: 40, CM: 20, LE: 40, ER: 32 },
  "M27×2": { AV: 51, CK: 30, CE: 110, CL: 55, CM: 30, LE: 54, ER: 45 },
  "M36×2": { AV: 56, CK: 35, CE: 144, CL: 70, CM: 35, LE: 72, ER: 57 },
};
/** ISO 8139 kloubová hlavice pístnice AP6: CN díra, EN šířka kroužku, CH čep → čelo se závitem, EF poloměr oka, LF volno, AV závit */
export const ISO8139: Record<string, { CN: number; EN: number; CH: number; LF: number; EF: number; AV: number }> = {
  M4: { CN: 5, EN: 8, CH: 27, LF: 10, EF: 9, AV: 10 },
  M6: { CN: 6, EN: 9, CH: 30, LF: 11, EF: 10, AV: 12 },
  M8: { CN: 8, EN: 12, CH: 36, LF: 13, EF: 12, AV: 16 },
  "M10×1,25": { CN: 10, EN: 14, CH: 43, LF: 15, EF: 14, AV: 20 },
  "M12×1,25": { CN: 12, EN: 16, CH: 50, LF: 17, EF: 16, AV: 22 },
  "M16×1,5": { CN: 16, EN: 21, CH: 64, LF: 22, EF: 21, AV: 28 },
  "M20×1,5": { CN: 20, EN: 25, CH: 77, LF: 26, EF: 25, AV: 33 },
  "M27×2": { CN: 30, EN: 37, CH: 110, LF: 36, EF: 35, AV: 51 },
  "M36×2": { CN: 35, EN: 43, CH: 125, LF: 41, EF: 40, AV: 56 },
};
/**
 * Styčná plocha rozvodičů. Kanály 5-4-1-2-3 mají rozteč B, 5, 1, 3 sahají od −lo do −lo + X, kanály 4 a 2 zrcadlově; `bolt` šrouby [x, y],
 * u ISO 5599-1 je lo = X − C a výška ovládacích kanálů (G1, G2) není v tabulce, je odečtená z obrázku. LT × W nejmenší plocha, Y nejmenší rozteč míst na liště.
 */
export type Interface = { A: number; B: number; X: number; lo: number; P: number; G: number; G1: number; G2: number; bolt: [number, number][]; T: string; LT: number; W: number; Y: number; area: number; G0: string };
export const INTERFACES: Record<string, Interface> = {
  "15407-18": { A: 3.5, B: 7, X: 6.5, lo: 5.25, P: 6, G: 2, G1: 8, G2: 6, bolt: [[0, 6.25], [0, -6.25]], T: "M3", LT: 50, W: 18, Y: 19, area: 20, G0: "G1/8" },
  "15407-26": { A: 5.5, B: 9.5, X: 9, lo: 8.5, P: 8.5, G: 3, G1: 13, G2: 9, bolt: [[0, 9.5], [0, -9.5]], T: "M4", LT: 66, W: 26, Y: 27, area: 43, G0: "G1/4" },
  "5599-1": { A: 4.5, B: 9, X: 16.5, lo: 7.5, P: 8.5, G: 3, G1: 11, G2: 3, bolt: [[-18, 14], [18, 14], [-9, -14], [9, -14]], T: "M5", LT: 65, W: 38, Y: 43, area: 79, G0: "G1/4" },
  "5599-2": { A: 7, B: 12, X: 22, lo: 12, P: 10, G: 3, G1: 14, G2: 4, bolt: [[-24, 19], [24, 19], [-12, -19], [12, -19]], T: "M6", LT: 81, W: 50, Y: 56, area: 143, G0: "G3/8" },
  "5599-3": { A: 10, B: 16, X: 29, lo: 17.5, P: 13, G: 4, G1: 18, G2: 5, bolt: [[-32, 24], [32, 24], [-16, -24], [16, -24]], T: "M8", LT: 106, W: 64, Y: 71, area: 269, G0: "G1/2" },
};
/**
 * Příslušenství válců ISO 15552 (tabulky upevnění nejsou ve veřejné ukázce normy): hodnoty obvyklé řady, kontrolované součty
 * SA = L8 + 2·AU a XD = WH + L8 + FL. Díl je proto označený „rozměry ověřit v normě“.
 */
export const MOUNT15552: Record<number, { TF: number; R: number; FB: number; MF: number; UF: number; TR: number; AH: number; AT: number; AU: number; AO: number; AB: number; CB: number; UB: number; CD: number; FL: number; EW: number }> = {
  32: { TF: 64, R: 32, FB: 7, MF: 10, UF: 80, TR: 32, AH: 32, AT: 4, AU: 24, AO: 11, AB: 7, CB: 26, UB: 45, CD: 10, FL: 22, EW: 26 },
  40: { TF: 72, R: 36, FB: 9, MF: 10, UF: 90, TR: 36, AH: 36, AT: 4, AU: 28, AO: 8, AB: 10, CB: 28, UB: 52, CD: 12, FL: 25, EW: 28 },
  50: { TF: 90, R: 45, FB: 9, MF: 12, UF: 110, TR: 45, AH: 45, AT: 5, AU: 32, AO: 13, AB: 10, CB: 32, UB: 60, CD: 12, FL: 27, EW: 32 },
  63: { TF: 100, R: 50, FB: 9, MF: 12, UF: 120, TR: 50, AH: 50, AT: 5, AU: 32, AO: 13, AB: 10, CB: 40, UB: 70, CD: 16, FL: 32, EW: 40 },
  80: { TF: 126, R: 63, FB: 12, MF: 16, UF: 150, TR: 63, AH: 63, AT: 6, AU: 41, AO: 14, AB: 12, CB: 50, UB: 90, CD: 16, FL: 36, EW: 50 },
  100: { TF: 150, R: 75, FB: 14, MF: 16, UF: 175, TR: 75, AH: 71, AT: 6, AU: 41, AO: 16, AB: 14.5, CB: 60, UB: 110, CD: 20, FL: 41, EW: 60 },
  125: { TF: 180, R: 90, FB: 16, MF: 20, UF: 210, TR: 90, AH: 90, AT: 8, AU: 45, AO: 25, AB: 16.5, CB: 70, UB: 130, CD: 25, FL: 50, EW: 70 },
};
/** nejmenší poloměr ohybu polyuretanové hadice [mm] – obvyklé hodnoty, údaj výrobce má přednost; ID vnitřní průměr */
export const HOSES: Record<number, { ID: number; R: number }> = { 4: { ID: 2.5, R: 10 }, 6: { ID: 4, R: 15 }, 8: { ID: 5, R: 20 }, 10: { ID: 6.5, R: 27 }, 12: { ID: 8, R: 32 }, 16: { ID: 11, R: 45 } };
/** jádro metrického závitu pro vrtání [mm] */
export const CORE: Record<string, number> = { M3: 2.5, M4: 3.3, M5: 4.2, M6: 5, M8: 6.8, M10: 8.5, M12: 10.2, M16: 14, "M10×1,25": 8.8, "M12×1,25": 10.8, "M16×1,5": 14.5, "M20×1,5": 18.5, "M27×2": 25, "M36×2": 34, "M8×1,25": 6.8 };
export const major = (t: string): number => Number(/^M([\d.,]+)/.exec(t)?.[1].replace(",", ".") ?? 0);
/** jak hluboko se hadice zasune do nástrčného šroubení [mm] – obvyklá hodnota */
export const hoseIn = (d: number): number => Math.min(12, 1.3 * d);
