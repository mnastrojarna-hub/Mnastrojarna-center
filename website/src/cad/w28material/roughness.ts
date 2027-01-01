/**
 * NM28-02: třídy drsnosti N1 až N12 (ISO 1302, příloha) ↔ Ra v µm a µin. Zdroj tabulky: en.wikipedia.org/wiki/Surface_roughness
 * (čteno 1. 1. 2027), shoduje se s mechanical-engineering.com/surface-roughness-chart. Ra ↔ Rz jen jako rozsah: pevný poměr neexistuje.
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

/**
 * Ra → nejmenší a největší Rz třískově obráběných ploch [µm], odečteno z diagramu DIN 4768-1 (STRACK Normalien, Oberflächenbeschaffenheit).
 * Obě meze jsou v logaritmickém měřítku přímky; příklady zdroje (Ra 0,4 → Rz 1,6; Rz 25 → Ra 2) odečet reprodukuje. Diagram končí u Rz 250.
 */
const BAND: [number, number, number][] = [[0.025, 0.12, 0.85], [0.05, 0.22, 1.44], [0.1, 0.43, 2.44], [0.2, 0.84, 4.15], [0.4, 1.64, 7.05], [0.8, 3.18, 11.97], [1.6, 6.17, 20.32], [3.2, 11.97, 34.52], [6.3, 22.88, 57.92], [12.5, 44.06, 97.77], [25, 85.5, 166]];
function loglog(x: number, pts: [number, number][]): number | undefined {
  const i = pts.findIndex((p) => p[0] >= x * (1 - 1e-9));
  if (i < 0 || x < pts[0][0] * (1 - 1e-9)) return undefined;
  if (i === 0) return pts[0][1];
  const [a, b] = [pts[i - 1], pts[i]];
  return Math.exp(Math.log(a[1]) + (Math.log(x / a[0]) / Math.log(b[0] / a[0])) * Math.log(b[1] / a[1]));
}
export type Range = [number, number];
/** rozsah Rz pro Ra; mimo diagram null */
export function rzOfRa(ra: number): Range | null {
  const [a, b] = [1, 2].map((k) => loglog(ra, BAND.map((r) => [r[0], r[k]])));
  return a !== undefined && b !== undefined ? [a, b] : null;
}
/** rozsah Ra pro Rz (dolní mez Ra leží na horní přímce); mimo diagram null */
export function raOfRz(rz: number): Range | null {
  const [a, b] = [2, 1].map((k) => loglog(rz, BAND.map((r) => [r[k], r[0]])));
  return a !== undefined && b !== undefined ? [a, b] : null;
}

/** dřívější trojúhelníkové značky, přiřazení podle JIS (MISUMI): počet ∇ → Ra od–do, Rz od–do [µm]; ČSN a DIN 3141 měly vlastní, odlišné řady */
export const TRIANGLES: readonly { n: number; ra: Range; rz: Range }[] = [
  { n: 4, ra: [0.012, 0.2], rz: [0.05, 0.8] },
  { n: 3, ra: [0.4, 1.6], rz: [1.6, 6.3] },
  { n: 2, ra: [3.2, 6.3], rz: [12.5, 25] },
  { n: 1, ra: [12.5, 25], rz: [50, 100] },
];
/** trojúhelníky, do kterých Ra spadne; mezi pásmy JIS platí jemnější */
export const trianglesOfRa = (ra: number): number | undefined => (ra > 25 || ra < 0.012 ? undefined : TRIANGLES.find((t) => ra <= t.ra[1])?.n);

/** třídy ∇1 až ∇14 podle GOST 2789: veličina a rozsah [µm] */
export const GOST_CLASSES: readonly { n: number; by: "Ra" | "Rz"; r: Range }[] = (
  [["Rz", 160, 320], ["Rz", 80, 160], ["Rz", 40, 80], ["Rz", 20, 40], ["Rz", 10, 20], ["Ra", 1.25, 2.5], ["Ra", 0.63, 1.25], ["Ra", 0.32, 0.63], ["Ra", 0.16, 0.32], ["Ra", 0.08, 0.16], ["Ra", 0.04, 0.08], ["Ra", 0.02, 0.04], ["Rz", 0.05, 0.1], ["Rz", 0.025, 0.05]] as ["Ra" | "Rz", number, number][]
).map(([by, a, b], i) => ({ n: i + 1, by, r: [a, b] }));

/** dosažitelná drsnost Ra podle způsobu výroby [µm] – jeden zdroj (mechanical-engineering.com); `id` = klíč názvu v text.ts */
export const PROCESSES: readonly { id: string; ra: Range }[] = (
  [
    ["sandcast", 12.5, 25], ["hotroll", 12.5, 25], ["flame", 12.5, 25], ["forge", 3.2, 12.5], ["saw", 1.6, 25], ["plane", 1.6, 25], ["moldcast", 1.6, 25], ["investment", 1.6, 25], ["edm", 1.6, 25],
    ["mill", 0.8, 6.3], ["broach", 0.8, 6.3], ["ream", 0.8, 6.3], ["diecast", 0.8, 6.3], ["extrude", 0.8, 6.3], ["coldroll", 0.8, 6.3], ["laser", 0.8, 6.3], ["turn", 0.4, 6.3], ["bore", 0.4, 6.3],
    ["burnish", 0.2, 0.8], ["tumble", 0.2, 0.8], ["grind", 0.1, 1.6], ["polish", 0.1, 1.6], ["hone", 0.1, 1.6], ["lap", 0.05, 0.4], ["superfinish", 0.025, 0.2],
  ] as [string, number, number][]
).map(([id, a, b]) => ({ id, ra: [a, b] }));
/** Rq (dříve RMS) sinusového profilu: z definice π / (2√2) násobek Ra; u jiného tvaru se liší, vždy je Rq ≥ Ra */
export const RQ_SINE = Math.PI / (2 * Math.SQRT2);
