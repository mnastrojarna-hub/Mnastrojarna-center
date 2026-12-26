"use client";
/**
 * Prohlížeč: velké sestavy (export, zpětná a přesná kontrola) po dílech ve více workerech (vlna 26, A8 – asm-jobs.ts).
 * Rozšíří společného klienta `cad` na místě, takže nabídka, konzole i `window.mncad` jdou stejnou cestou; `client.ts` zůstává
 * jen přenosem zpráv. Načítá se jednou z aplikace (cad-app.tsx).
 */
import { cad, makeMeshHelper } from "../client";
import { withAsmWorkers } from "./asm-jobs";

let paused = 0;
Object.assign(
  cad,
  withAsmWorkers({ ...cad }, {
    // každé jádro má vlastní paměť OCCT – na zařízení s malou pamětí jen jedno
    count: () => {
      const n = navigator as Navigator & { deviceMemory?: number };
      return (n.deviceMemory ?? 8) < 4 ? 1 : Math.max(1, Math.min(3, (n.hardwareConcurrency || 2) - 1));
    },
    make: makeMeshHelper,
    split: (data, k) => k().stepSplitFile(new Blob([data as BlobPart]), "export.step"),
    pause: async () => {
      if (performance.now() - paused < 12) return;
      await new Promise((r) => setTimeout(r));
      paused = performance.now();
    },
  }),
);
