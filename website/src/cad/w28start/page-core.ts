/**
 * VE28-11: první část jádra překládá stránka už během stahování a vláknu pošle hotovou. Vlákno by na ni čekalo dvakrát – než se
 * samo spustí a než ji podruhé přečte z mezipaměti prohlížeče (přes vteřinu, když se stránka zrovna spouští).
 */
import { quiet } from "../w28hlaseni/quiet";
import { partUrls } from "./part-urls";

export async function compilePart(url: string, signal?: AbortSignal): Promise<WebAssembly.Module> {
  const r = await fetch(url, { signal });
  // jen kopie, kterou server opravdu označil jako zabalenou – jinak by prohlížeč četl zabalená data jako program
  if (!r.ok || r.headers.get("content-encoding") !== "br") {
    void r.body?.cancel();
    throw new Error(`${url}: HTTP ${r.status}`);
  }
  return WebAssembly.compileStreaming(r.headers.get("content-type") === "application/wasm" ? r : new Response(r.body, { headers: { "content-type": "application/wasm" } }));
}

let core: Promise<WebAssembly.Module | null> | null = null;
/** null = vlákno si ji stáhne samo, i s opakováním a zálohou celého jádra */
export function pageCore(): Promise<WebAssembly.Module | null> {
  const urls = partUrls(process.env.NEXT_PUBLIC_WASM_DILY);
  if (!urls) return Promise.resolve(null);
  return (core ??= compilePart(urls.one).catch((bug0) => ((core = null), quiet(bug0, "page-core.compile", null))));
}

/** pošle novému vláknu první část jádra (cad.worker.ts → `takeCore`) */
export function sendCore(worker: Pick<Worker, "postMessage">): void {
  void pageCore().then((m) => {
    try {
      worker.postMessage({ core: m });
    } catch (bug0) {
      quiet(bug0, "page-core.send", null);
      worker.postMessage({ core: null }); // prohlížeč, který přeložené jádro mezi vlákny nepředá
    }
  });
}
