/// <reference lib="webworker" />
/** Čtení mezipaměti teselací mimo hlavní vlákno (vlna 26, A6): IndexedDB → rozšifrování → díly, po dávkách s přenosem polí. */
import { makeLiteCache, type LiteSecret } from "./lite-cache";
import { idbLiteBackend, type LiteWorkerMsg } from "./lite-idb";
import { sendBugsToPage } from "../w28hlaseni/quiet";

const ctx = self as unknown as DedicatedWorkerGlobalScope;
sendBugsToPage();
ctx.onmessage = async (e: MessageEvent<{ version: string; list: LiteSecret[] }>) => {
  const send = (m: LiteWorkerMsg, t: Transferable[] = []) => ctx.postMessage(m, t);
  try {
    await makeLiteCache(idbLiteBackend, e.data.version).getSecrets(e.data.list, (chunk) => {
      // pole jednoho dílu jsou pohledy na jeden buffer – přenese se bez kopírování
      const bufs = new Set<ArrayBuffer>();
      for (const r of chunk) if (r.result.mesh) bufs.add(r.result.mesh.vertices.buffer as ArrayBuffer);
      send({ chunk }, [...bufs]);
    });
    send({ done: true });
  } catch (err) {
    setTimeout(() => {
      throw err; // → onerror: hlavní vlákno dočte samo
    });
  }
};
