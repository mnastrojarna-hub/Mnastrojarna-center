/**
 * Vlna 25 kolo 14 (stab, bod 1): prokládané měření VÍCE prací ve stejném procesu, vlákně a čase.
 *
 * Nález ver13 (vitest2): `w25msg4/perf-ratio.test` „hypoid: 2× zpomalení zvýší normovaný čas 1,7–2,4×“ naměřil 1,69 –
 * normální a zpomalená práce se měřily po sobě (každá svým `measureRatio`), takže změna zátěže mezi oběma bloky (jiné
 * testy vitestu začnou / skončí) se promítla do jejich poměru. Teď se v každém kole změří dávka KAŽDÉ práce hned po sobě,
 * proložené kalibrací (`calibrationWork`); poměr dvou prací se počítá v rámci kola (stejná zátěž) a bere se medián kol.
 * Normovaný čas každé práce zůstává jako v perf-ratio.ts (medián poměru ke kalibraci × CALIB_REF_MS).
 */
import { batchSize, batchTime, CALIB_REF_MS, calibrationWork, median } from "../w25mcpx/perf-budget";

export type Interleaved = {
  /** normovaný čas každé práce [ms] (medián přes kola) */
  norm: number[];
  /** poměry práce / kalibrace po kolech, pro každou práci */
  ratios: number[][];
  /** medián kalibrace [ms] – zátěž = calib / CALIB_REF_MS */
  calib: number;
  /** medián poměru práce `i` ku práci 0 v témže kole (pro i = 0 vždy 1) */
  rel: number[];
};

/** `n` kol: v každém dávka každé práce + kalibrace mezi nimi (pořadí prací se střídá, ať žádná nemá stále stejné místo) */
export function measureInterleaved(fns: (() => unknown)[], o: { n?: number; warmup?: number } = {}): Interleaved {
  const n = o.n ?? 15;
  for (let k = 0; k < (o.warmup ?? 3); k++) {
    for (const f of fns) f();
    calibrationWork();
  }
  const kf = fns.map((f) => batchSize(f));
  const kc = batchSize(calibrationWork);
  const ratios: number[][] = fns.map(() => []);
  const cals: number[] = [];
  for (let r = 0; r < n; r++) {
    const order = fns.map((_, i) => i);
    if (r % 2) order.reverse();
    let before = batchTime(calibrationWork, kc);
    cals.push(before);
    for (const i of order) {
      const t = batchTime(fns[i], kf[i]);
      const after = batchTime(calibrationWork, kc);
      cals.push(after);
      ratios[i].push(t / ((before + after) / 2));
      before = after;
    }
  }
  return {
    norm: ratios.map((rs) => median(rs) * CALIB_REF_MS),
    ratios,
    calib: median(cals),
    rel: ratios.map((rs) => median(rs.map((x, r) => x / ratios[0][r]))),
  };
}

export const interleavedText = (names: string[], m: Interleaved): string =>
  names.map((name, i) => `${name}: ${m.norm[i].toFixed(3)} ms (×${m.rel[i].toFixed(2)})`).join(" | ") + ` · kalibrace ${m.calib.toFixed(3)} ms = zátěž ${(m.calib / CALIB_REF_MS).toFixed(2)}×`;
