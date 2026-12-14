/**
 * Vlna 25 kolo 13 (msg4, bod 10): výkonová mez NEZÁVISLÁ na zátěži stroje – poměr ke kalibraci, ne přepočet mezí.
 *
 * Kolo 12 (perf-budget.ts) měřilo strojový čas a mez násobilo zátěží stroje `max(1, zátěž)` až do 4× – na zatíženém
 * stroji tak prošel i kód 2–4× pomalejší než rozpočet (mez se „rozpustila“). Teď:
 *  - zkoumaná práce a kalibrační práce (`calibrationWork`, pevná CPU práce) se měří **prokládaně ve stejném procesu
 *    a vlákně** (strojový čas vlákna, dávky ~40 ms): k-tý vzorek práce se dělí průměrem kalibrace těsně před a po něm;
 *  - výsledek je **medián poměrů** × `CALIB_REF_MS` = čas práce převedený na klidný referenční stroj („normovaný čas“);
 *  - mez = rozpočet ze zadání BEZ násobení zátěží a bez stropu. Zátěž (sdílené jádro, frekvence, mezipaměť) zpomalí
 *    práci i kalibraci stejně → poměr se nemění; zpomalení kódu kalibraci nezmění → poměr roste lineárně (2× kód = 2× poměr).
 * Dlouhá asynchronní práce (stavba OCCT, sekundy) se měří jednou mezi dvěma bloky kalibrace (medián 2 × 5 dávek).
 */
import { batchSize, batchTime, CALIB_REF_MS, calibrationWork, cpuTimeAsync, median, timeOnce } from "../w25mcpx/perf-budget";

export type RatioResult = {
  /** medián poměru práce / kalibrace */
  ratio: number;
  /** normovaný čas v ms (ratio × CALIB_REF_MS) – srovnává se s rozpočtem */
  norm: number;
  /** strojový čas v ms (medián) – jen pro výpis */
  cpu: number;
  /** medián kalibrace v ms – jen pro výpis (zátěž = calib / CALIB_REF_MS) */
  calib: number;
  budget: number;
  ok: boolean;
  ratios: number[];
};

const res = (ratios: number[], cpu: number, calib: number, budget: number): RatioResult => {
  const ratio = median(ratios);
  const norm = ratio * CALIB_REF_MS;
  return { ratio, norm, cpu, calib, budget, ok: norm < budget, ratios };
};

/** krátká synchronní práce: `n` vzorků prokládaných kalibrací, medián poměrů (výchozí n = 15) */
export function measureRatio(fn: () => unknown, budgetMs: number, o: { n?: number; warmup?: number } = {}): RatioResult {
  const n = o.n ?? 15;
  for (let k = 0; k < (o.warmup ?? 3); k++) {
    fn();
    calibrationWork();
  }
  const kf = batchSize(fn);
  const kc = batchSize(calibrationWork);
  const cal = [batchTime(calibrationWork, kc)];
  const cpu: number[] = [];
  const ratios: number[] = [];
  for (let k = 0; k < n; k++) {
    const f = batchTime(fn, kf);
    cal.push(batchTime(calibrationWork, kc));
    cpu.push(f);
    ratios.push(f / ((cal[k] + cal[k + 1]) / 2));
  }
  return res(ratios, median(cpu), median(cal), budgetMs);
}

const calibBlock = (n = 5): number[] => {
  calibrationWork();
  const kc = batchSize(calibrationWork);
  return Array.from({ length: n }, () => batchTime(calibrationWork, kc));
};

/** dlouhá asynchronní práce (≥ 0,5 s strojového času): jedno měření mezi dvěma bloky kalibrace */
export async function measureRatioAsync<T>(fn: () => Promise<T>, budgetMs: number): Promise<RatioResult & { value: T }> {
  const before = calibBlock();
  const { ms, value } = await cpuTimeAsync(fn);
  const calib = median([...before, ...calibBlock()]);
  return { ...res([ms / calib], ms, calib, budgetMs), value };
}

/** jednorázová synchronní práce (stovky ms, např. řešení soukolí): jedno měření mezi dvěma bloky kalibrace */
export function normOnce(fn: () => unknown, budgetMs: number): RatioResult {
  const before = calibBlock();
  const ms = timeOnce(fn);
  const calib = median([...before, ...calibBlock()]);
  return res([ms / calib], ms, calib, budgetMs);
}

export const ratioText = (name: string, r: RatioResult): string =>
  `${name}: normovaný čas ${r.norm.toFixed(2)} ms (rozpočet ${r.budget} ms; strojový ${r.cpu.toFixed(2)} ms, kalibrace ${r.calib.toFixed(3)} ms = zátěž ${(r.calib / CALIB_REF_MS).toFixed(2)}×)`;
