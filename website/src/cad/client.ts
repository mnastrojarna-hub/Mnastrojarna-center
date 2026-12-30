"use client";
/**
 * Klient CAD jádra v prohlížeči: `makeKernelClient` (kernel-client.ts) nad transportem Web Worker – každá instance jádra je
 * nový `cad.worker.ts` (po pádu WASM nebo zrušení výpočtu se spouští nový). Engine a CLI tento modul nenačítají
 * (jen `import type`, CAD-HEADLESS-NAVRH.md kap. 2.2); ve vlákně běhu CLI je jádro in-process (kernel-inprocess.ts).
 */
import { watched } from "@/cad/w28hlaseni/quiet";
import { startWithRetry } from "@/cad/w28rychlost/worker-start";
import { sendCore } from "@/cad/w28start/page-core";
import { makeKernelClient, type KernelTransport } from "./kernel-client";

export { CadCancelled, isCancelled, type CadProgress, type TopologyResult } from "./kernel-client";

/** transport Web Worker: zprávy jádra přes `postMessage`, data importů jen poprvé na instanci, zrušení = ukončit worker */
const webWorker: KernelTransport = {
  cancellable: true,
  spawn(on) {
    return startWithRetry((o) => {
      const worker = watched(new Worker(new URL("./cad.worker.ts", import.meta.url), { type: "module" }), "kernel");
      worker.onmessage = (e) => o.message(e.data);
      worker.onerror = (e) => o.error(e.message);
      sendCore(worker);
      return { post: (m) => worker.postMessage(m), terminate: () => worker.terminate() };
    }, on);
  },
};

export const cad = makeKernelClient(webWorker);

/**
 * Pomocné jádro (další Web Worker) pro paralelní sítě dílů velké sestavy při otevírání (import-watch.ts `loadAsmParts`).
 * Po načtení se ukončí (`shutdown`) – paměť WASM se uvolní; tělesa dílů si hlavní jádro postaví samo až při potřebě.
 */
export const makeMeshHelper = () => makeKernelClient(webWorker);
