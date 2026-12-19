/**
 * Vlna 25 kolo 12 (mcpx, ver11 bod 5): inicializace vlákna běhu pro `mncad mcp` – STEJNÁ pojistka úložiště odkazů jako
 * `mncad run`, `serve` a `selftest` (cli/share-guard.ts). Dřív MCP volal `jobInit` bez úložiště, takže `sdílet` / nástroj
 * `export` se `share` mířil na produkční úložiště i pod VITEST / MNCAD_E2E / během ze zdrojového stromu.
 * Úložiště: `mncad mcp --share-store <URL|off>` nebo proměnná `MNCAD_SHARE_STORE` (shodně s CLI).
 */
import type { McpArgs } from "../cli/args";
import type { JobInit } from "../cli/job";
import { jobInit, type Io } from "../cli/main";
import { guardedShareStore } from "../cli/share-guard";

export function mcpJobInit(io: Io, a: Pick<McpArgs, "lang" | "shareStore">): Omit<JobInit, "mncad"> {
  return jobInit(io, a.lang, guardedShareStore(io.env, a.shareStore));
}
