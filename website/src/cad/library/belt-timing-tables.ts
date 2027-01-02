/**
 * Ozubené řemeny: rozteč p, výška zubu h, celková tloušťka H, vzdálenost dna mezery od roztečné čáry `pld` (= polovina rozdílu roztečného
 * a vnějšího průměru řemenice) a tvar zubu. Rozměry v mm.
 *
 * Zdroje: ISO 5296 (palcové, úplná tabulka), DIN 7721 a katalogy výrobců (T, AT), ISO 13050 a katalogy (HTD, S, R). `pld` je ověřené
 * z tabulek vnějších průměrů řemenic. Jeden zdroj: výška 2M a S4.5M, `pld` AT3; z paměti normy: `pld` 20M, R a 2M, šířka zubu R a 2M.
 * Tvar křivkových zubů (HTD, S, R, 2M) je přiblížený oblouky; pata zubu HTD je užší než otvor drážky řemenice, aby se do ní
 * vešel i zub, který na řemenici teprve nabíhá (ve skutečnosti se pružně přizpůsobí).
 */
export type TimingProfile = {
  p: number; h: number; H: number; pld: number;
  /** trap = lichoběžník (root = šířka u paty, tip = na hlavě); arc = jeden oblouk; std = oblouky boků r = root s rovnou hlavou */
  kind: "trap" | "arc" | "std"; root: number; tip?: number;
  /** nejmenší doporučený počet zubů řemenice */ zmin: number;
  std: "T" | "AT" | "inch" | "HTD" | "S" | "R" | "2M";
  /** běžné délky: počty zubů */ teeth?: string; /** běžné šířky řemene */ w: number[];
};
const T = (p: number, h: number, H: number, pld: number, root: number, tip: number, zmin: number, w: number[], teeth?: string): TimingProfile => ({ p, h, H, pld, kind: "trap", root, tip, zmin, std: "T", w, teeth });
const A = (p: number, h: number, H: number, pld: number, root: number, tip: number, zmin: number, w: number[], teeth?: string): TimingProfile => ({ ...T(p, h, H, pld, root, tip, zmin, w, teeth), std: "AT" });
/** palcové: šířka hlavy zubu z úhlu boků 2β */
const I = (p: number, h: number, H: number, pld: number, root: number, beta2: number, zmin: number, w: number[], teeth?: string): TimingProfile => ({ p, h, H, pld, kind: "trap", root, tip: root - 2 * h * Math.tan((beta2 * Math.PI) / 360), zmin, std: "inch", w, teeth });
const C = (std: TimingProfile["std"], kind: "arc" | "std", p: number, h: number, H: number, pld: number, root: number, zmin: number, w: number[], teeth?: string): TimingProfile => ({ p, h, H, pld, kind, root, zmin, std, w, teeth });

export const TIMING: Record<string, TimingProfile> = {
  "T2.5": T(2.5, 0.7, 1.3, 0.26, 1.5, 0.99, 10, [4, 6, 10, 12], "48 58 64 71 80 92 98 106 114 122 127 132 152 168 192 200 240 248 260 312 366 380"),
  T5: T(5, 1.2, 2.2, 0.425, 2.65, 1.78, 10, [6, 8, 10, 12, 16, 20, 25, 32, 50], "30 33 36 37 40 43 44 45 49 50 51 52 54 55 56 59 61 63 66 68 70 71 73 78 80 82 84 89 90 91 95 96 100 102 105 109 110 112 115 118 120 122 124 126 128 130 132 135 138 140 144 145 150 156 160 163 168 170 180 188 198 215 220 243 263 276"),
  T10: T(10, 2.5, 4.5, 0.925, 5.3, 3.48, 12, [10, 12, 16, 20, 25, 32, 50, 75, 100], "26 37 40 41 44 45 50 53 56 60 61 63 66 69 70 72 73 75 78 80 81 84 85 88 89 90 91 92 95 96 97 98 100 101 108 110 111 114 115 121 124 125 130 132 135 139 140 142 145 146 150 156 160 161 170 175 178 188 196 225"),
  T20: T(20, 5, 8, 1.415, 10.15, 6.51, 15, [25, 32, 50, 75, 100]),
  AT3: A(3, 1.1, 1.9, 0.205, 2.2, 1.17, 15, [6, 10, 16]),
  AT5: A(5, 1.2, 2.7, 0.615, 3.62, 2.5, 12, [6, 10, 12, 16, 20, 25, 32, 50], "45 51 55 56 60 68 75 78 84 91 100 109 120 122 124 126 132 144 150 156 165 195 210 225 300"),
  AT10: A(10, 2.5, 4.5, 0.925, 7.33, 5, 15, [16, 20, 25, 32, 50, 75, 100], "50 56 61 66 70 73 78 80 81 84 89 92 96 98 101 105 108 115 121 125 132 140 150 160 170 180"),
  AT20: A(20, 5, 8, 1.415, 14.66, 10, 18, [25, 32, 50, 75, 100]),
  MXL: I(2.032, 0.51, 1.14, 0.254, 1.14, 40, 12, [3.2, 4.8, 6.4]),
  XXL: I(3.175, 0.76, 1.52, 0.254, 1.73, 50, 12, [3.2, 4.8, 6.4]),
  XL: I(5.08, 1.27, 2.3, 0.254, 2.57, 50, 10, [6.4, 7.9, 9.5], "30 35 40 45 50 55 60 65 70 75 80 85 90 95 100 105 110 115 120 125 130"),
  L: I(9.525, 1.91, 3.6, 0.381, 4.65, 40, 12, [12.7, 19.1, 25.4], "33 40 50 56 60 64 68 72 76 80 86 92 98 104 112 120 128 136 144 160"),
  H: I(12.7, 2.29, 4.3, 0.686, 6.12, 40, 14, [19.1, 25.4, 38.1, 50.8, 76.2], "48 54 60 66 72 78 84 90 96 102 108 114 120 126 132 140 150 160 170 180 200 220 250 280 340"),
  XH: I(22.225, 6.35, 11.2, 1.397, 12.57, 40, 18, [50.8, 76.2, 101.6], "58 64 72 80 88 96 112 128 144 160 176 200"),
  XXH: I(31.75, 9.53, 15.8, 1.524, 19.05, 40, 18, [50.8, 76.2, 101.6, 127], "56 64 72 80 96 112 128 144"),
  "3M": C("HTD", "arc", 3, 1.17, 2.4, 0.381, 1.25, 10, [6, 9, 15]),
  "5M": C("HTD", "arc", 5, 2.06, 3.6, 0.5715, 2.1, 14, [9, 15, 25], "45 53 55 59 60 65 66 67 70 75 80 82 85 90 92 95 100 105 107 110 113 115 120 123 124 126 127 133 134 140 142 148 150 151 160 167 168 170 172 180 185 188 190 200 210 225 240 248 254 270 284 300 319 338 360 400"),
  "8M": C("HTD", "arc", 8, 3.38, 5.6, 0.686, 3.7, 22, [20, 30, 50, 85], "50 52 53 59 60 64 65 67 70 72 75 78 79 80 82 85 86 90 95 97 98 100 105 110 114 115 120 130 133 135 140 145 150 152 153 157 160 163 166 170 220 225 250 280 281 300 325 350 376 410 426 450 476 550"),
  "14M": C("HTD", "arc", 14, 6, 10, 1.397, 6.6, 28, [40, 55, 85, 115, 170], "69 75 85 100 115 127 135 150 165 175 185 200 225 240 250 262 275 309 327"),
  "20M": C("HTD", "arc", 20, 8.4, 13.2, 2.159, 9.8, 34, [115, 170, 230, 290, 340]),
  S2M: C("S", "std", 2, 0.76, 1.4, 0.254, 1.3, 14, [4, 6, 10]),
  S3M: C("S", "std", 3, 1.14, 2, 0.381, 1.95, 14, [6, 10, 15]),
  "S4.5M": C("S", "std", 4.5, 1.71, 2.7, 0.381, 2.93, 14, [6, 10, 15]),
  S5M: C("S", "std", 5, 1.91, 3.4, 0.48, 3.25, 14, [10, 15, 25]),
  S8M: C("S", "std", 8, 3.05, 5.2, 0.686, 5.2, 22, [15, 25, 40, 60]),
  S14M: C("S", "std", 14, 5.3, 10.2, 1.397, 9.1, 28, [40, 60, 80, 100, 120]),
  R5M: C("R", "std", 5, 1.9, 3.8, 0.5715, 3.1, 14, [9, 15, 25]),
  R8M: C("R", "std", 8, 3.2, 5.4, 0.686, 5, 22, [20, 30, 50, 85]),
  R14M: C("R", "std", 14, 6, 10.9, 1.397, 9, 28, [40, 55, 85, 115, 170]),
  "2M": C("2M", "arc", 2, 0.76, 1.52, 0.254, 1.3, 16, [6, 9, 10]),
};
/** kód palcové šířky: 037 = 0,37″ = 9,5 mm */
export const INCH_WIDTH: Record<string, number> = { "012": 3.2, "019": 4.8, "025": 6.4, "031": 7.9, "037": 9.5, "050": 12.7, "075": 19.1, "100": 25.4, "150": 38.1, "200": 50.8, "300": 76.2, "400": 101.6, "500": 127 };
/** popis řady pro tabulku a nápovědu */
export const timingLabel = (k: string): string => (TIMING[k].std === "HTD" ? `HTD ${k}` : TIMING[k].std === "2M" ? "2M (2 mm)" : k);
