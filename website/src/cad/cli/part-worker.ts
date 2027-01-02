/**
 * Pomocná CAD jádra v CLI (vlna 26, A8 / B5): další vlákna téhož svazku `mcad.mjs`, každé s vlastní instancí OCCT. Totéž, co
 * dělá prohlížeč dalšími Web Workery – díly velké sestavy se počítají souběžně a paměť jádra se vrací s koncem vlákna.
 */
import { availableParallelism } from "node:os";
import { parentPort, Worker, workerData } from "node:worker_threads";
import { splitStepAssembly } from "../formats/step-assembly";
import { setLang, type CadLang } from "../i18n";
import { makeKernelClient, type KernelClient, type KernelTransport } from "../kernel-client";
import type { KernelEnvelope } from "../kernel-protocol";
import { gcFunction } from "../w25gui18/mem-relief";
import type { AsmWorkers } from "../w26vykon/asm-jobs";
import { freeMemoryMB } from "../w26pohyb/mem-start";
import { onKernelFail } from "../w28hlaseni/kernel-fails";

export const PART_TAG = "mcad-part";
/** co pomocné vlákno potřebuje z `workerData` vlákna běhu */
export type PartInit = { lang: CadLang; version: string; origin?: string; fontsDir: string | null; wasm?: string };

/** co zbývá vláknu běhu, z limitu `--max-mem` [MB] */
const MAIN_MB = 700;
/** paměť pomocného jádra: prázdné OCCT a na 1 MB dat dílů zhruba 15 MB */
const EMPTY_MB = 220;
const PER_MB = 15;
/** paměť jádra, které staví díly z postupu [MB] */
const BUILD_MB = 450;

/** do kolika různých modelovaných dílů je počítá hlavní jádro, které je má postavené */
const OWN_PARTS = 40;
/** paměť běhu, od které malá úloha dostane jen jedno pomocné jádro [MB] */
const BUSY_MB = 1200;
/** po kolika bajtech dílů se pak pomocné jádro mění */
const BUSY_RECYCLE = 16 * 1048576;

/** kolik pomocných jader a po kolika MB dat je měnit, aby se úloha vešla do `--max-mem` (0 = bez limitu) */
export function partBudget(maxMemMB: number, cores = availableParallelism()): { count: number; recycle: number } {
  const free = maxMemMB > 0 ? Math.max(0, maxMemMB - MAIN_MB) : Infinity;
  const count = Math.max(1, Math.min(3, cores - 1, Math.floor(free / 500)));
  const mb = Math.min(120, Math.max(4, (free / count - EMPTY_MB) / PER_MB));
  return { count, recycle: Math.round(mb * 1048576) };
}

export function cliWorkers(entry: string, init: PartInit, maxMemMB: number, stats?: AsmWorkers["stats"], parts?: AsmWorkers["parts"]): AsmWorkers {
  const b = partBudget(maxMemMB);
  /** konec posledních vyměněných jader: nové začne počítat, až staré vrátí paměť – jinak stojí v paměti obě */
  let gone: Promise<unknown> = Promise.resolve();
  const transport: KernelTransport = {
    cancellable: true,
    spawn(on) {
      const w = new Worker(new URL(entry), { workerData: { mcad: PART_TAG, init: { lang: init.lang, version: init.version, origin: init.origin, fontsDir: init.fontsDir, wasm: init.wasm } } });
      const before = gone;
      let alive = true;
      w.on("message", (m) => alive && on.message(m));
      w.on("error", (e: Error) => alive && on.message({ fatal: true, error: `${e.name}: ${e.message}` }));
      // konec vlákna bez chyby i bez odpovědi: bez toho by běh čekal navždy a nic by se nenahlásilo
      w.on("exit", (code) => alive && on.message({ fatal: true, error: `kernel worker exited (${code})` }));
      return {
        post: (m) => void before.then(() => alive && w.postMessage(m)).catch((e: Error) => alive && on.message({ fatal: true, error: `${e.name}: ${e.message}` })),
        terminate: () => {
          alive = false;
          gone = Promise.allSettled([gone, w.terminate()]);
        },
      };
    },
  };
  // malá úloha vedle plného hlavního jádra (výkresy velké sestavy): jedno pomocné jádro místo tří – špička paměti běhu
  const busy = () => process.memoryUsage().rss > BUSY_MB * 1048576;
  // texty dílů z exportu (stovky MB) jsou hotové – uvolnit dřív, než naroste pomocné jádro nebo kontrola
  const tidy = () => {
    if (busy()) gcFunction()?.();
  };
  const make = (): KernelClient => {
    tidy();
    return makeKernelClient(transport);
  };
  // stavba z postupu: každé další jádro potřebuje volnou paměť počítače i místo pod limitem běhu
  const builders = (n: number) => Math.min(b.count, n, Math.floor((freeMemoryMB() - MAIN_MB) / BUILD_MB), maxMemMB > 0 ? Math.floor((maxMemMB - process.memoryUsage().rss / 1048576) / BUILD_MB) : Infinity);
  return { own: OWN_PARTS, builders, ...(parts ? { parts } : {}), count: (parts) => (parts <= OWN_PARTS && busy() ? 1 : b.count), get recycle() { return busy() ? Math.min(b.recycle, BUSY_RECYCLE) : b.recycle; }, make, tidy, split: async (d) => splitStepAssembly(d), open: true, ...(stats ? { stats } : {}) };
}

/** vstup pomocného vlákna (main.ts) */
export async function partMain(): Promise<void> {
  const { init } = workerData as { init: PartInit };
  setLang(init.lang);
  const [{ installNodeShims }, { installHostAssets, wasmLocator }, { configureKernel, handleKernel }] = await Promise.all([import("./node-shims"), import("./job"), import("../kernel-ops")]);
  installHostAssets(installNodeShims({ origin: init.origin, fontsDir: init.fontsDir, version: init.version }));
  if (init.wasm) configureKernel({ locateFile: wasmLocator(init.wasm) });
  onKernelFail((f) => parentPort!.postMessage({ note: f }));
  parentPort!.on("message", (m: KernelEnvelope) => void handleKernel(m, (r, t) => parentPort!.postMessage(r, (t ?? []) as never)));
}
