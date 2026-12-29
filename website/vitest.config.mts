import { defineConfig } from "vitest/config";
import path from "node:path";
// hlášení chyb nejde vypnout (majitel 28. 12. 2026): testy i jejich podprocesy míří na mrtvou místní adresu, nikdy na skutečný příjem
process.env.MCAD_REPORT_URL ??= "http://127.0.0.1:9/";
export default defineConfig({

  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  // tsconfig má jsx: "preserve" (Next.js) – testy, které importují .tsx (pás karet 2D výkresu), potřebují převod JSX
  oxc: { jsx: { runtime: "automatic" } },
  // vlna 25 kolo 12 (mcpx): časový limit testu je hlídač ZASEKNUTÍ, ne výkonová mez (výkon měří vlastní testy mediánem
  // strojového času proti kalibraci – src/cad/w25mcpx/perf-budget.ts). Výchozích 5 s nestačí stavbám OCCT pod zátěží celé
  // sady (samostatně 2,7–3,9 s: fillet-shapes „dva rohy“, springs-place, replay-class → pod zátěží 2× přes 5 s).
  test: { include: ["src/**/*.test.ts"], testTimeout: 60_000, setupFiles: ["./vitest.setup.ts"] },
});
