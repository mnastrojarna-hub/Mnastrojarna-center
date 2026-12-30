/**
 * VE28-11: jádro CADu po dvou částech (scripts/rozdel-wasm.mjs). První (asi 0,8 MB) stačí na první jednoduchá tělesa a CAD s ní
 * naběhne, druhá (4,6 MB) se stahuje hned za ní. Co druhou část potřebuje, na ni počká (`rest`); kdyby na ni některá funkce
 * narazila uprostřed výpočtu, jádro si ji stáhne na místě (`need`). Nepovede-li se první část, platí celé jádro jako dřív.
 */
import { kernelLoadText } from "../kernel-errors";
import { perfMark } from "../perf-log";
import { noteBug, quiet } from "../w28hlaseni/quiet";
import type { CoreUrls } from "./part-urls";

type Exports = Record<string, WebAssembly.ExportValue>;
type Imports = WebAssembly.Imports;
export type SplitCore = {
  /** Emscripten `instantiateWasm`: `done` dostane instanci, `fail` chybu načtení první části */
  start: (imports: Imports, done: (i: WebAssembly.Instance) => void, fail: (e: unknown) => void) => void;
  /** druhá část je na místě (chyba = nestáhla se, příští volání to zkusí znovu) */
  rest: () => Promise<void>;
};
/** co se liší v prohlížeči a ve zkoušce */
export type CoreNet = {
  compile: (url: string, stop?: AbortSignal) => Promise<WebAssembly.Module>;
  compileSync: (url: string) => WebAssembly.Module;
  wait: (ms: number) => Promise<void>;
};

const WAITS = [300, 1_000, 3_000, 8_000];
/** hotové části pro příští instanci jádra v tomtéž vlákně (výměna jádra uprostřed dlouhé kontroly) */
const ready = new Map<string, WebAssembly.Module>();

/** `(module (import "x" "f" (func)) (export "f" (func 0)))` – do tabulky wasm jde jen funkce, která z nějakého wasm vyšla */
const WRAP = new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, 1, 4, 1, 0x60, 0, 0, 2, 7, 1, 1, 0x78, 1, 0x66, 0, 0, 7, 5, 1, 1, 0x66, 0, 0]);
const wasmFunc = (f: () => void) => new WebAssembly.Instance(new WebAssembly.Module(WRAP), { x: { f } }).exports.f;

export function splitCore(urls: CoreUrls, net: CoreNet = webNet): SplitCore {
  let ex: Exports | null = null;
  let running: Promise<void> | null = null;
  let stop: AbortController | null = null;
  const loaded = () => (ex?.$h as WebAssembly.Global).value === 0;
  const link = (m: WebAssembly.Module) => {
    if (loaded()) return;
    new WebAssembly.Instance(m, { a: ex as WebAssembly.ModuleImports });
    (ex!.$h as WebAssembly.Global).value = 0;
  };
  /** uprostřed výpočtu: čekat nejde, stáhne se na místě; rozběhnuté stahování na pozadí by na tohle vlákno čekalo, proto se zruší */
  const need = () => {
    const t0 = Date.now();
    let m = ready.get(urls.two);
    if (!m) stop?.abort();
    for (let i = 0; !m && i < WAITS.length; i++)
      try {
        ready.set(urls.two, (m = net.compileSync(urls.two)));
      } catch (bug0) {
        noteBug(bug0, "core-parts.need");
      }
    if (m) link(m); // jinak volání skončí pádem jádra a to se spustí znovu
    perfMark("kernel.part2.sync", Date.now() - t0);
  };
  const fetchRest = async () => {
    for (let i = 0; ; i++) {
      if (loaded()) return;
      try {
        const m = ready.get(urls.two) ?? (await net.compile(urls.two, (stop = new AbortController()).signal));
        ready.set(urls.two, m);
        return link(m);
      } catch (e) {
        if (loaded()) return;
        if (i >= WAITS.length) throw new Error(kernelLoadText(), { cause: e });
        await net.wait(WAITS[i]);
      }
    }
  };
  const rest = () => {
    if (loaded()) return Promise.resolve();
    running ??= fetchRest().catch((e) => {
      running = null;
      throw e;
    });
    return running;
  };
  return {
    start(imports, done, fail) {
      void (async () => {
        const m = ready.get(urls.one) ?? (await net.compile(urls.one));
        const inst = await WebAssembly.instantiate(m, imports);
        ready.set(urls.one, m);
        ex = inst.exports;
        const table = Object.values(ex).find((x) => x instanceof WebAssembly.Table) as WebAssembly.Table;
        table.set((ex.$h as WebAssembly.Global).value as number, wasmFunc(need));
        done(inst);
        rest().catch((bug0) => quiet(bug0, "core-parts.rest", undefined)); // chybu dostane ten, kdo druhou část potřebuje
      })().catch(fail);
    },
    rest,
  };
}

const webNet: CoreNet = {
  async compile(url, signal) {
    const r = await fetch(url, { signal });
    // jen kopie, kterou server opravdu označil jako zabalenou – jinak by prohlížeč četl zabalená data jako program
    if (!r.ok || r.headers.get("content-encoding") !== "br") {
      void r.body?.cancel();
      throw new Error(`${url}: HTTP ${r.status}`);
    }
    return WebAssembly.compileStreaming(r.headers.get("content-type") === "application/wasm" ? r : new Response(r.body, { headers: { "content-type": "application/wasm" } }));
  },
  compileSync(url) {
    const x = new XMLHttpRequest();
    x.open("GET", url, false);
    x.responseType = "arraybuffer";
    x.send();
    if (x.status !== 200) throw new Error(`${url}: HTTP ${x.status}`);
    return new WebAssembly.Module(x.response as ArrayBuffer);
  },
  wait: async (ms) => {
    await new Promise((ok) => setTimeout(ok, ms));
    if (typeof navigator !== "undefined" && navigator.onLine === false) await new Promise<void>((ok) => {
      const t = setTimeout(ok, 120_000);
      addEventListener("online", () => (clearTimeout(t), ok()), { once: true });
    });
  },
};
