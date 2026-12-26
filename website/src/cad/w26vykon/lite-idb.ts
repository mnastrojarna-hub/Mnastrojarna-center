/**
 * Mezipaměť teselací v prohlížeči (IndexedDB) a její zapnutí. Výchozí stav je VYPNUTO – slib „v prohlížeči se nic neukládá“
 * platí, dokud si uživatel rychlé znovuotevření sám nezapne (Nastavení → Soubory).
 */
import { MNCAD_VERSION } from "../w25gui18/app-version";
import type { BuildResult } from "../types";
import { canDeflate } from "./lite-codec";
import { makeLiteCache, secretsOf, type LiteBackend, type LiteCache, type LitePart } from "./lite-cache";

export const LITE_DB = "mn-cad-lite-v1";
const FLAG = "mn-cad-lite-cache-v1";
/** strop velikosti; nad ním se odstraní nejdéle nepoužité díly */
export const LITE_MAX = 2 * 1024 * 1048576;

let db: Promise<IDBDatabase> | null = null;
function openDb(): Promise<IDBDatabase> {
  db ??= new Promise<IDBDatabase>((resolve, reject) => {
    const rq = indexedDB.open(LITE_DB, 1);
    rq.onupgradeneeded = () => {
      rq.result.createObjectStore("data");
      rq.result.createObjectStore("info"); // id → { n: bajty, t: poslední použití }
    };
    rq.onsuccess = () => {
      rq.result.onversionchange = () => {
        rq.result.close();
        db = null;
      };
      resolve(rq.result);
    };
    rq.onerror = () => reject(rq.error);
    rq.onblocked = () => reject(new Error("IndexedDB blocked"));
  });
  db.catch(() => (db = null));
  return db;
}
const done = (t: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error ?? new Error("IndexedDB abort"));
  });
const val = <T,>(r: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

type Info = { n: number; t: number };
export const idbLiteBackend: LiteBackend = {
  async getMany(ids) {
    const d = await openDb();
    const t = d.transaction("data", "readonly");
    const s = t.objectStore("data");
    const out = await Promise.all(ids.map((id) => val(s.get(id) as IDBRequest<Uint8Array | undefined>)));
    // čas posledního použití (pro úklid) – na pozadí, čtení na něj nečeká
    const t2 = d.transaction("info", "readwrite");
    const now = Date.now();
    ids.forEach((id, i) => out[i] && t2.objectStore("info").put({ n: out[i]!.byteLength, t: now } satisfies Info, id));
    return out;
  },
  async putMany(list) {
    const d = await openDb();
    const t = d.transaction(["data", "info"], "readwrite");
    const now = Date.now();
    for (const x of list) {
      t.objectStore("data").put(x.data, x.id);
      t.objectStore("info").put({ n: x.data.byteLength, t: now } satisfies Info, x.id);
    }
    await done(t);
  },
  async clear() {
    const d = await openDb();
    const t = d.transaction(["data", "info"], "readwrite");
    t.objectStore("data").clear();
    t.objectStore("info").clear();
    await done(t);
  },
  async size() {
    const d = await openDb();
    const list = (await val(d.transaction("info", "readonly").objectStore("info").getAll())) as Info[];
    return { count: list.length, bytes: list.reduce((s, i) => s + i.n, 0) };
  },
};

/** Úklid nad strop: nejdéle nepoužité díly pryč. */
export async function trimLite(max = LITE_MAX): Promise<number> {
  const d = await openDb();
  const s = d.transaction("info", "readonly").objectStore("info");
  const [keys, list] = await Promise.all([val(s.getAllKeys()), val(s.getAll()) as Promise<Info[]>]);
  let bytes = list.reduce((a, i) => a + i.n, 0);
  if (bytes <= max) return 0;
  const old = keys.map((k, i) => ({ k, ...list[i] })).sort((a, b) => a.t - b.t);
  const t = d.transaction(["data", "info"], "readwrite");
  let n = 0;
  for (const o of old) {
    if (bytes <= max * 0.8) break;
    t.objectStore("data").delete(o.k);
    t.objectStore("info").delete(o.k);
    bytes -= o.n;
    n++;
  }
  await done(t);
  return n;
}

export const liteEnabled = (): boolean => {
  try {
    return canDeflate && typeof indexedDB !== "undefined" && !!globalThis.crypto?.subtle && localStorage.getItem(FLAG) === "1";
  } catch {
    return false;
  }
};
/** Vypnutí mezipaměť rovnou smaže. */
export async function setLiteEnabled(on: boolean): Promise<void> {
  if (on) localStorage.setItem(FLAG, "1");
  else {
    localStorage.removeItem(FLAG);
    await wipeLite();
  }
}
export async function wipeLite(): Promise<void> {
  cache = null;
  if (typeof indexedDB === "undefined") return;
  await idbLiteBackend.clear().catch(() => undefined);
}

let cache: LiteCache | null = null;
/** mezipaměť aplikace; null = vypnutá */
export const liteCache = (): LiteCache | null => (liteEnabled() ? (cache ??= inWorker(makeLiteCache(idbLiteBackend, MNCAD_VERSION))) : null);

/** struktura naposledy otevřených souborů – zapíše se, zapne-li si uživatel uložení do počítače až po otevření (C1) */
let later: ((c: LiteCache) => Promise<void>)[] = [];
export const onLiteLater = (f: (c: LiteCache) => Promise<void>) => void (later = [...later, f].slice(-3));
/** Zapne mezipaměť a uloží do ní už otevřené díly. */
export async function saveLiteNow(parts: LitePart[], resultOf: (key: string) => BuildResult | null | undefined): Promise<void> {
  await setLiteEnabled(true);
  const c = liteCache();
  if (!c) return;
  await c.put(parts, resultOf);
  for (const f of later.splice(0)) await f(c);
  await trimLite();
}

/** Čtení a rozšifrování mimo hlavní vlákno (lite.worker.ts); nejde-li worker spustit, čte se v hlavním vlákně. */
function inWorker(c: LiteCache): LiteCache {
  if (typeof Worker === "undefined") return c;
  return {
    ...c,
    async get(parts, onChunk) {
      const list = await secretsOf(parts);
      if (!list.length) return new Set(); // první otevření velkého souboru: otisky dílů ještě nejsou, není co hledat ani kvůli čemu spouštět worker
      let w: Worker | null = null;
      try {
        w = new Worker(new URL("./lite.worker.ts", import.meta.url), { type: "module" });
        const wk = w;
        const hits = await new Promise<Set<string>>((resolve, reject) => {
          const got = new Set<string>();
          wk.onmessage = (e: MessageEvent<LiteWorkerMsg>) => {
            if (e.data.done) return resolve(got);
            const chunk = e.data.chunk ?? [];
            for (const r of chunk) got.add(r.key);
            onChunk(chunk);
          };
          wk.onerror = (e) => reject(new Error(e.message));
          wk.postMessage({ version: MNCAD_VERSION, list });
        });
        c.noteStored(hits);
        return hits;
      } catch {
        return c.get(parts, onChunk);
      } finally {
        w?.terminate();
      }
    },
  };
}
export type LiteWorkerMsg = { chunk?: { key: string; result: BuildResult }[]; done?: boolean };
