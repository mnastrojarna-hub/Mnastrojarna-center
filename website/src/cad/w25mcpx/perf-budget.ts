/**
 * Vlna 25 kolo 12 (mcpx): výkonové testy odolné vůči zátěži stroje, které přesto chytí skutečné zpomalení.
 *
 * Dřív: průměr 20 opakování proti absolutní mezi (např. < 5 ms). Pod zátěží celého vitestu (4 jádra, další procesy)
 * jeden výpadek plánovače nebo GC posune průměr přes mez (5,08–5,39 ms), samostatně test projde.
 *
 * Teď:
 *  - **strojový čas hlavního vlákna** místo nástěnného (čekání ve frontě plánovače ani vlákna V8 na pozadí se nepočítají),
 *    krátká práce v dávkách ~40 ms (zrnitost hodin vlákna);
 *  - **medián** z opakování (výpadky plánovače / GC medián neposunou, trvalé zpomalení kódu ano);
 *  - **kalibrace**: táž CPU práce (`calibrationWork`) změřená prokládaně se zkoumaným kódem – poměr `kalibrace / CALIB_REF_MS`
 *    je zátěž stroje teď proti klidnému stavu; mez = rozpočet × max(1, zátěž), nejvýš `MAX_LOAD`× (strop: rozbitá
 *    kalibrace nesmí mez rozpustit). Na klidném nebo rychlejším stroji platí rozpočet beze změny.
 *  - skutečné zpomalení zkoumaného kódu kalibraci nezmění → poměr roste → test padne (dokládá `perf-budget.test.ts`
 *    umělým zpomalením).
 */

/** medián kalibrační práce na klidném stroji (4 jádra), ms – změřeno `calibrationWork` bez zátěže: medián 0,84–0,89 ms */
export const CALIB_REF_MS = 0.85;
/** strop přepočtu zátěží – víc než 4× zpomalený stroj už není „zátěž“, ale porucha prostředí */
export const MAX_LOAD = 4;

let sink = 0;
/** pevná CPU práce (plovoucí čárka + pole – jako výpočet profilu ozubení), ~CALIB_REF_MS na klidném stroji */
export function calibrationWork(): number {
  const a = new Float64Array(2048);
  let s = 0;
  for (let k = 0; k < 24; k++) {
    for (let i = 0; i < a.length; i++) {
      a[i] = Math.sin(i * 0.001 + k) * Math.cos(i * 0.002) + Math.sqrt(i + k);
      s += a[i];
    }
  }
  sink += s;
  return s;
}

export const median = (xs: readonly number[]): number => {
  const v = [...xs].sort((a, b) => a - b);
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};

type CpuClock = (prev?: NodeJS.CpuUsage) => NodeJS.CpuUsage;
const proc = process as unknown as { threadCpuUsage?: CpuClock; cpuUsage: CpuClock };
/**
 * Strojový čas HLAVNÍHO vlákna (`process.threadCpuUsage`): bez čekání ve frontě plánovače (při zátěži stroje roste nástěnný
 * čas – ověřeno: pod 8 cizími procesy medián nástěnného času výpočtu ozubení 6,6–8,8 ms při kalibraci 1,02×) a bez práce
 * vláken V8 na pozadí (GC, překlad WASM – `process.cpuUsage` celého procesu je u stavby OCCT o desítky % vyšší než nástěnný
 * čas). Zrnitost na Linuxu = tik plánovače (~4 ms) → krátká práce se měří v dávkách `BATCH_MS`.
 */
const threadClock: CpuClock = typeof proc.threadCpuUsage === "function" ? proc.threadCpuUsage.bind(process) : proc.cpuUsage.bind(process);
const ms = (d: NodeJS.CpuUsage) => (d.user + d.system) / 1000;
/** délka jedné dávky měření krátké práce (nástěnně) – ≥ 10 tiků plánovače, chyba zrnitosti ≤ ~10 % */
export const BATCH_MS = 40;

/** strojový čas jednoho volání v ms – jen pro práci delší než ~0,5 s (zrnitost tiku) */
export function timeOnce(fn: () => unknown): number {
  const t = threadClock();
  fn();
  return ms(threadClock(t));
}

/** počet opakování `fn` na jednu dávku ~BATCH_MS (odhad z nástěnného času zahřátého volání) */
export function batchSize(fn: () => unknown): number {
  const t = performance.now();
  fn();
  const one = Math.max(0.005, performance.now() - t);
  return Math.max(1, Math.min(100_000, Math.round(BATCH_MS / one)));
}

/**
 * strojový čas na jedno volání v ms – opakuje po `k` voláních, dokud strojový čas vlákna nedosáhne `BATCH_MS`. Velikost dávky
 * z nástěnného času pod zátěží podhodnotí (přerušené volání trvá nástěnně déle) – dřív pak dávka měla méně než jeden tik
 * a medián vyšel 0 (zkouška pod 8 cizími procesy, běh 3).
 */
export function batchTime(fn: () => unknown, k: number): number {
  const t = threadClock();
  let n = 0;
  let used = 0;
  do {
    for (let i = 0; i < k; i++) fn();
    n += k;
    used = ms(threadClock(t));
  } while (used < BATCH_MS && n < 1_000_000);
  return used / n;
}

/** strojový čas hlavního vlákna pro asynchronní práci v ms (stavba OCCT běží ve vlákně testu; jen dlouhá práce ≥ 0,5 s) */
export async function cpuTimeAsync<T>(fn: () => Promise<T>): Promise<{ ms: number; value: T }> {
  const t = threadClock();
  const value = await fn();
  return { ms: ms(threadClock(t)), value };
}

/** nástěnný čas v ms (pro výpis) */
export function wallOnce(fn: () => unknown): number {
  const t = performance.now();
  fn();
  return performance.now() - t;
}

export type PerfResult = { median: number; calib: number; load: number; limit: number; ok: boolean; samples: number[] };

/**
 * Změří `fn` v `n` dávkách prokládaně s dávkami kalibrační práce (zátěž se mění v čase – měří se ve stejných chvílích), vrátí medián,
 * zátěž stroje a mez `budgetMs × min(MAX_LOAD, max(1, zátěž))`. `warmup` opakování před měřením (JIT, mezipaměti).
 */
export function measureAgainstBudget(fn: () => unknown, budgetMs: number, o: { n?: number; warmup?: number; calibRefMs?: number } = {}): PerfResult {
  const n = o.n ?? 9;
  for (let k = 0; k < (o.warmup ?? 3); k++) {
    fn();
    calibrationWork();
  }
  const kf = batchSize(fn);
  const kc = batchSize(calibrationWork);
  const samples: number[] = [];
  const cal: number[] = [];
  for (let k = 0; k < n; k++) {
    cal.push(batchTime(calibrationWork, kc));
    samples.push(batchTime(fn, kf));
  }
  const med = median(samples);
  const calib = median(cal);
  const load = calib / (o.calibRefMs ?? CALIB_REF_MS);
  const limit = budgetMs * Math.min(MAX_LOAD, Math.max(1, load));
  return { median: med, calib, load, limit, ok: med < limit, samples };
}

/** zátěž stroje teď (medián kalibrace / klidný stav, ≥ 1, ≤ MAX_LOAD) – pro meze jednorázových dlouhých měření */
export function machineLoad(n = 5): number {
  calibrationWork();
  const kc = batchSize(calibrationWork);
  const cal: number[] = [];
  for (let k = 0; k < n; k++) cal.push(batchTime(calibrationWork, kc));
  return Math.min(MAX_LOAD, Math.max(1, median(cal) / CALIB_REF_MS));
}
export const perfText = (name: string, r: PerfResult): string =>
  `${name}: medián ${r.median.toFixed(2)} ms (mez ${r.limit.toFixed(2)} ms při zátěži ${r.load.toFixed(2)}×, kalibrace ${r.calib.toFixed(3)} ms)`;

/** jen aby optimalizátor práci nezahodil */
export const calibrationSink = () => sink;
