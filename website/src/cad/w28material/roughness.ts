/**
 * NM28-02: třídy drsnosti N1 až N12 (ISO 1302, příloha) ↔ Ra v µm a µin. Zdroj tabulky: en.wikipedia.org/wiki/Surface_roughness
 * (čteno 1. 1. 2027). Ra ↔ Rz tu schválně není: pevný poměr neexistuje a rozsahy čekají na ověřený zdroj.
 */
export const ROUGHNESS_GRADES: readonly { n: number; ra: number; uin: number }[] = [
  [1, 0.025, 1], [2, 0.05, 2], [3, 0.1, 4], [4, 0.2, 8], [5, 0.4, 16], [6, 0.8, 32], [7, 1.6, 63], [8, 3.2, 125], [9, 6.3, 250], [10, 12.5, 500], [11, 25, 1000], [12, 50, 2000],
].map(([n, ra, uin]) => ({ n, ra, uin }));

/** jmenovité Ra [µm] třídy N */
export const raOfGrade = (n: number): number | undefined => ROUGHNESS_GRADES.find((g) => g.n === n)?.ra;
/** nejhrubší třída, která předepsané Ra ještě splní (Ra 2 → N7); `exact` = Ra je přímo jmenovitá hodnota třídy */
export function gradeOfRa(ra: number): { n: number; exact: boolean } | undefined {
  const g = ROUGHNESS_GRADES.filter((x) => x.ra <= ra + 1e-9).pop();
  return g && ra <= 50 ? { n: g.n, exact: Math.abs(g.ra - ra) < 1e-9 } : undefined;
}
/** přesný přepočet jednotek (1 µin = 0,0254 µm) */
export const uinToUm = (u: number) => u * 0.0254;
export const umToUin = (u: number) => u / 0.0254;
