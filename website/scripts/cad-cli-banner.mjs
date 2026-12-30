/**
 * Začátek svazku CLI (vlna 26, AU26-05 – špička paměti `mcad run`).
 *
 * glibc dává každému vláknu V8 (překlad WASM, úklid, vlákno běhu) vlastní arénu malloc a uvolněnou paměť v nich drží:
 * u akceptační sestavy to bylo přes 200 MB navíc, které s modelem nesouvisí. Počet arén jde nastavit jen proměnnou
 * prostředí při startu procesu, proto se `mcad run` hned na začátku (před načtením programu) nahradí sám sebou
 * s `MALLOC_ARENA_MAX=1` – `process.execve`: stejné PID, stejný stdin/stdout, žádný proces navíc. Jen Linux a Node, který to
 * umí (22.15+ / 23.11+); vlastní nastavení uživatele se nemění a jinde se nestane nic.
 *
 * VE28-10: `MALLOC_MMAP_THRESHOLD_` drží práh pevný. Bez něj ho glibc po uvolnění velkého pole sám zvedne až na 32 MB, pole
 * výkresu a kolizí pak leží v aréně a uvolněná paměť se systému nevrátí; s pevným prahem má každé pole nad 256 kB vlastní
 * stránky a vrátí je hned.
 */
export const CLI_BANNER = `#!/usr/bin/env node
if (process.platform === "linux" && process.argv[2] === "run" && !process.env.MALLOC_ARENA_MAX && typeof process.execve === "function") {
  const isEntry = (() => {
    try {
      return process.getBuiltinModule("node:url").pathToFileURL(process.getBuiltinModule("node:fs").realpathSync(process.argv[1])).href === import.meta.url && process.getBuiltinModule("node:worker_threads").isMainThread;
    } catch {
      return false;
    }
  })();
  if (isEntry) {
    try {
      process.execve(process.execPath, [process.execPath, ...process.execArgv, ...process.argv.slice(1)], { MALLOC_MMAP_THRESHOLD_: "262144", ...process.env, MALLOC_ARENA_MAX: "1" });
    } catch {
      /* bez nahrazení procesu se běh jen obejde bez úspory paměti */
    }
  }
}`;
