/**
 * Vlna 25 kolo 14 (stab, bod 2): rozpočty výkonu kol jako POMĚR k naměřenému normovanému času, ne volné meze ze zadání.
 *
 * Nález ver13 (bod 10): normovaný čas kol (w25msg4/perf-ratio.ts – strojový čas ÷ souběžná kalibrace) byl jen 0,15–0,54
 * rozpočtu ze zadání (5 s, 10 s, 2,5 s …) – 2× zpomalení většiny kol by test nezachytil. Teď:
 *  - `GEAR_PERF_REF` = referenční normovaný čas každého případu (ms, medián z měření v klidu i pod zátěží všech jader,
 *    stejnou metodou jako test – S/w25/out14/perf-ref-*.json);
 *  - rozpočet = `PERF_FACTOR` × reference (nejvýš mez ze zadání): kód o polovinu pomalejší ještě projde (šum zátěže),
 *    2× pomalejší padne;
 *  - měření je medián 3 běhů (stavba OCCT) nebo medián dávek prokládaných kalibrací (krátký výpočet) – výpadky plánovače
 *    a GC medián neposunou;
 *  - test hlídá i opačný směr: 2× naměřený čas musí rozpočet překročit (`tight`) – jinak je rozpočet volný a 2× zpomalení
 *    by prošlo (pak sniž referenci podle výpisu testu);
 *  - `MNCAD_PERF_SLOWDOWN=2` = simulované zpomalení: každá měřená práce se provede 2× (mezipaměť kol se mezi opakováními
 *    vyprázdní) a test pak očekává, že KAŽDÝ případ rozpočet překročí – doklad, že rozpočty 2× zpomalení chytí.
 * Reference platí pro tento stroj (4 jádra) – na jiném procesoru se poměr OCCT : kalibrace může lišit; pak je přeměř
 * (`MNCAD_PERF_OUT=<soubor.json>` zapíše naměřené hodnoty).
 */
import fs from "node:fs";

/** rozpočet = faktor × reference: 1,5× projde, 2× ne (geometrický střed √2 ≈ 1,41, rezerva šumu nahoru i dolů) */
export const PERF_FACTOR = 1.5;

/** referenční normovaný čas [ms] podle klíče případu `perfKey` */
export const GEAR_PERF_REF: Record<string, number> = {
  'doc gear.spur {"z":200}': 1658,
  'doc gear.spur {"z":24}': 484,
  'doc gear.helical {"z":60,"beta":20}': 3533,
  'doc gear.helical {"z":200,"beta":20}': 3744,
  'doc gear.sprocket {"chain":"08B","z":60,"rows":3}': 2637,
  'doc gear.cyclodisc {"N":40,"pinCircle":120,"pinD":6,"e":1}': 340,
  "shape gear.wormwheel {}": 1600,
  "shape gear.helical {}": 490,
  "shape gear.herringbone {}": 551,
  "shape gear.bevel {}": 413,
  "shape gear.hypoid {}": 644,
  "shape gear.worm {}": 444,
  "pair {}": 72,
  'pair {"z1":25,"z2":40}': 100,
  'pair {"z1":30,"z2":140,"m":1}': 80,
  "math gear.spur": 0.0675,
  "math gear.helical": 0.067,
  "math gear.sprocket": 0.008,
  "math gear.cycloid": 0.04,
  "math gear.hypoid": 1.524,
};

export const perfKey = (kind: string, ext: string, data: unknown): string => [kind, ext, data === undefined ? "" : JSON.stringify(data)].filter(Boolean).join(" ");

/** rozpočet případu [ms normovaného času]: PERF_FACTOR × reference, nejvýš mez ze zadání; případ bez reference = chyba */
export function perfBudget(key: string, specMs: number): number {
  const ref = GEAR_PERF_REF[key];
  if (!(ref > 0)) throw new Error(`výkon: případ „${key}“ nemá referenci v GEAR_PERF_REF (w25stab/gear-perf-ref.ts)`);
  return Math.min(specMs, PERF_FACTOR * ref);
}

/** simulované zpomalení (MNCAD_PERF_SLOWDOWN, výchozí 1 = běžný běh) */
export const PERF_SLOWDOWN = Math.max(1, Math.round(Number(process.env.MNCAD_PERF_SLOWDOWN ?? 1)) || 1);

/** práce opakovaná `k`× (simulované zpomalení k×) – synchronní */
export const repeatSync =
  (k: number, fn: () => unknown) =>
  (): void => {
    for (let i = 0; i < k; i++) fn();
  };
/** práce opakovaná `k`× – asynchronní, před každým opakováním `reset` (vyprázdnění mezipaměti); vrací poslední výsledek */
export async function repeatAsync<T>(k: number, fn: () => Promise<T>, reset: () => void = () => undefined): Promise<T> {
  let v!: T;
  for (let i = 0; i < k; i++) {
    reset();
    v = await fn();
  }
  return v;
}

export type PerfVerdict = { key: string; norm: number; budget: number; ref: number; slowdown: number; ok: boolean; reason: string };

/**
 * Posouzení naměřeného normovaného času:
 *  - běžný běh: `norm < budget` a zároveň `2 × norm > budget` (rozpočet není volný – 2× zpomalení by padlo);
 *  - simulované zpomalení (k ≥ 2): `norm ≥ budget` (zpomalení musí padnout).
 */
export function judgePerf(key: string, norm: number, budget: number, slowdown = PERF_SLOWDOWN): PerfVerdict {
  const ref = GEAR_PERF_REF[key] ?? NaN;
  const base = { key, norm, budget, ref, slowdown };
  if (slowdown > 1) return { ...base, ok: norm >= budget, reason: norm >= budget ? `zpomalení ${slowdown}× zachyceno` : `zpomalení ${slowdown}× NEZACHYCENO: ${norm.toFixed(1)} < ${budget.toFixed(1)} ms` };
  if (!(norm < budget)) return { ...base, ok: false, reason: `pomalé: normovaný ${norm.toFixed(1)} ms ≥ rozpočet ${budget.toFixed(1)} ms (reference ${ref} ms)` };
  if (!(2 * norm > budget)) return { ...base, ok: false, reason: `rozpočet volný: 2 × ${norm.toFixed(1)} ms ≤ ${budget.toFixed(1)} ms – 2× zpomalení by prošlo; sniž referenci „${key}“ na ~${norm.toPrecision(3)} ms` };
  return { ...base, ok: true, reason: "ok" };
}

/** záznam výsledků (MNCAD_PERF_OUT=<soubor.json>) – podklad pro přeměření referencí a doklad zkoušky zpomalení */
export function recordPerf(v: PerfVerdict & { samples?: number[] }): void {
  const out = process.env.MNCAD_PERF_OUT;
  if (!out) return;
  let all: unknown[] = [];
  try {
    all = JSON.parse(fs.readFileSync(out, "utf8")) as unknown[];
  } catch {
    all = [];
  }
  all.push({ ...v, at: new Date().toISOString() });
  fs.writeFileSync(out, JSON.stringify(all, null, 1));
}
