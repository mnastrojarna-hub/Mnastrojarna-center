// Vlna 28 (VE28-13): výpočetní vlákno má při sestavení stálé jméno podle svého souboru. Webpack do společného kódu zapisuje, které
// vlákno smí kterou část použít (`/^(45720|78068)$/.test(…)`), a číslo vlákna počítá z jeho obsahu. Po změně obsahu dostalo vlákno
// nové číslo, ale společný kód z mezipaměti předchozího sestavení (.next/cache, drží ji i hosting) měl dál to staré: část funkcí
// ve vlákně chyběla a model se nepostavil („… is not a function“). Stálé jméno se s obsahem nemění, takže mezipaměť platí.
import path from "node:path";

/** po změně způsobu číslování se stará mezipaměť nesmí použít; připojí se k její verzi */
export const WORKER_IDS = "vlakna-1";

/** jméno části z cesty k souboru vlákna */
export const workerId = (file, dirs = 0) => file.replace(/\\/g, "/").replace(/\.\w+$/, "").split("/").slice(-1 - dirs).join("-").replace(/[^\w-]+/g, "-");

export class WorkerIdsPlugin {
  apply(compiler) {
    const cache = compiler.options.cache;
    if (cache && cache.type === "filesystem" && !String(cache.version).includes(WORKER_IDS)) cache.version = `${cache.version}|${WORKER_IDS}`;
    compiler.hooks.thisCompilation.tap("WorkerIds", (c) => {
      c.hooks.beforeChunkIds.tap("WorkerIds", (chunks) => {
        const used = new Set();
        const workers = [];
        for (const chunk of chunks) {
          if (chunk.name || chunk.id !== null || !chunk.hasRuntime()) continue; // pojmenované (stránky) už stálé jsou
          const entry = [...c.chunkGraph.getChunkEntryModulesIterable(chunk)].pop();
          const file = entry?.nameForCondition?.();
          if (file) workers.push({ chunk, file: path.normalize(file) });
        }
        workers.sort((a, b) => (a.file < b.file ? -1 : 1));
        for (const { chunk, file } of workers) {
          let id = workerId(file);
          for (let d = 1; used.has(id) && d < 9; d++) id = workerId(file, d);
          if (used.has(id)) continue;
          used.add(id);
          chunk.id = id;
          chunk.ids = [id];
        }
      });
    });
  }
}
