/**
 * Mezipaměť teselací v prohlížeči (IndexedDB) a její zapnutí. Výchozí stav je VYPNUTO – slib „v prohlížeči se nic neukládá“
 * platí, dokud si uživatel rychlé znovuotevření sám nezapne (Nastavení → Soubory).
 */
import type { BuildResult } from "../types";
import { tr } from "../i18n";
import { packPart } from "./lite";
import { canDeflate } from "./lite-codec";
import { makeLiteCache, secretsOf, type LiteBackend, type LiteCache, type LitePart } from "./lite-cache";
import { meshBytes } from "./view-budget";
import { noteBug, quiet, watched } from "../w28hlaseni/quiet";
import { keepsWork } from "../w28omezeni/gate";

/**
 * Verze uloženého zobrazení. NENÍ to verze programu: ta se mění s každým nasazením a uložené sestavy by pokaždé zahodila.
 * Zvýšit, když se změní síť nebo míry dílu ze souboru STEP nebo rozdělení sestavy – hlídá to lite-version.test.ts.
 */
export const LITE_VERSION = "lite-2";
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
      // prohlížeč spojení občas zavře sám (málo místa, uspaná karta): příště se otevře nové, jinak by selhalo čtení i smazání
      rq.result.onclose = () => void (db = null);
      resolve(rq.result);
    };
    rq.onerror = () => reject(rq.error);
    rq.onblocked = () => reject(new Error("IndexedDB blocked"));
  }).then(dropOld);
  db.catch(() => (db = null));
  return db;
}
/** záznam o verzi v tabulce `info` – data jiné verze nejde přečíst, jen by zabírala místo */
const VER = "#v";
async function dropOld(d: IDBDatabase): Promise<IDBDatabase> {
  const v = await val(d.transaction("info", "readonly").objectStore("info").get(VER));
  if (v === LITE_VERSION) return d;
  const t = d.transaction(["data", "info"], "readwrite");
  t.objectStore("data").clear();
  t.objectStore("info").clear();
  t.objectStore("info").put(LITE_VERSION, VER);
  await done(t);
  return d;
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
    const info = t2.objectStore("info");
    // jen u dílu, který tu pořád je: po smazání mezipaměti by jinak zůstal záznam o díle bez dat
    ids.forEach((id, i) => {
      if (!out[i]) return;
      const has = info.getKey(id);
      has.onsuccess = () => void (has.result !== undefined && info.put({ n: out[i]!.byteLength, t: now } satisfies Info, id));
    });
    return out;
  },
  async putMany(list) {
    const d = await openDb();
    // volba vypnutá uprostřed ukládání velké sestavy (i z jiné karty): mezipaměť je smazaná a nic dalšího se do ní nesmí zapsat;
    // dávku rozepsanou před smazáním smaže transakce v `clear`, protože přijde na řadu až po ní
    if (!liteEnabled()) return;
    const t = d.transaction(["data", "info"], "readwrite");
    const now = Date.now();
    for (const x of list) {
      t.objectStore("data").put(x.data, x.id);
      t.objectStore("info").put({ n: x.data.byteLength, t: now } satisfies Info, x.id);
    }
    await done(t);
  },
  async clear() {
    let t: IDBTransaction;
    try {
      t = (await openDb()).transaction(["data", "info"], "readwrite");
    } catch (bug0) {
      // zavřené spojení: smazání je slib uživateli, proto druhý pokus s novým
      noteBug(bug0, "lite-idb.clear");
      db = null;
      t = (await openDb()).transaction(["data", "info"], "readwrite");
    }
    t.objectStore("data").clear();
    t.objectStore("info").clear();
    t.objectStore("info").put(LITE_VERSION, VER);
    await done(t);
  },
  async size() {
    const d = await openDb();
    const list = ((await val(d.transaction("info", "readonly").objectStore("info").getAll())) as (Info | string)[]).filter((x): x is Info => typeof x === "object");
    return { count: list.length, bytes: list.reduce((s, i) => s + i.n, 0) };
  },
};

/** Úklid nad strop: nejdéle nepoužité díly pryč. */
export async function trimLite(max = LITE_MAX): Promise<number> {
  const d = await openDb();
  const s = d.transaction("info", "readonly").objectStore("info");
  const [ids, all] = await Promise.all([val(s.getAllKeys()), val(s.getAll()) as Promise<Info[]>]);
  const keys = ids.filter((k) => k !== VER);
  const list = all.filter((_, i) => ids[i] !== VER);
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
    return keepsWork() && canDeflate && typeof indexedDB !== "undefined" && !!globalThis.crypto?.subtle && localStorage.getItem(FLAG) === "1";
  } catch (bug0) {
    noteBug(bug0, "lite-idb.liteEnabled");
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
  cache?.close();
  cache = null;
  if (typeof indexedDB === "undefined") return;
  await idbLiteBackend.clear().catch((bug0) => quiet(bug0, "lite-idb.wipeLite", undefined));
}

let cache: LiteCache | null = null;
/** mezipaměť aplikace; null = vypnutá */
export const liteCache = (): LiteCache | null => (liteEnabled() ? (cache ??= inWorker(makeLiteCache(idbLiteBackend, LITE_VERSION))) : null);

/** struktura naposledy otevřených souborů – zapíše se, zapne-li si uživatel uložení do počítače až po otevření (C1) */
let later: ((c: LiteCache) => Promise<void>)[] = [];
export const onLiteLater = (f: (c: LiteCache) => Promise<void>) => void (later = [...later, f].slice(-3));
export type DiskRoom = { /** odhad velikosti této sestavy */ need: number; /** volné místo, které prohlížeč povolí; null = neříká ho */ free: number | null; saved: { count: number; bytes: number } };
/** Kolik sestava na disku zabere (podle několika skutečně zabalených dílů) a kolik je místa. */
export async function diskRoom(parts: LitePart[], resultOf: (key: string) => BuildResult | null | undefined): Promise<DiskRoom> {
  let all = 0;
  const list = parts.map((p) => resultOf(p.key)).filter((r): r is BuildResult => !!r?.mesh);
  for (const r of list) all += meshBytes(r);
  const step = Math.max(1, Math.floor(list.length / 12));
  let raw = 0;
  let packed = 0;
  for (let i = 0; i < list.length; i += step) {
    raw += meshBytes(list[i]);
    packed += (await packPart(list[i], { part: "", quality: "", kernel: "" })).length;
  }
  const est = await navigator.storage?.estimate?.().catch((bug0) => quiet(bug0, "lite-idb.est", null));
  return { need: Math.ceil(raw ? (all / raw) * packed : 0), free: est?.quota === undefined ? null : Math.max(0, est.quota - (est.usage ?? 0)), saved: await idbLiteBackend.size().catch(() => ({ count: 0, bytes: 0 })) };
}

const isFull = (e: unknown) => (e as { name?: string } | null)?.name === "QuotaExceededError";
/**
 * Zapne mezipaměť a uloží do ní už otevřené díly. Zapisuje se po skupinách dílů: přeruší-li to zavření okna nebo Zrušit, zapsané
 * díly platí a příště se znovu nepočítají. Na plném disku se nejdřív uvolní nejdéle nepoužité sestavy.
 */
export async function saveLiteNow(parts: LitePart[], resultOf: (key: string) => BuildResult | null | undefined, o: { signal?: AbortSignal; onStep?: (done: number, total: number) => void } = {}): Promise<void> {
  const was = liteEnabled();
  await setLiteEnabled(true);
  // uložené vyklízí prohlížeč při nedostatku místa sám; trvalost se dá jen požádat (odmítnutí nevadí)
  void navigator.storage?.persist?.().catch((bug0) => quiet(bug0, "lite-idb.saveLiteNow", false));
  const c = liteCache();
  if (!c) throw new Error(tr("tento prohlížeč ukládání nepovoluje (soukromé okno?)"));
  c.forget();
  const write = async () => {
    await c.put(parts, resultOf, 64, o);
    while (later.length) {
      await later[0](c);
      later.shift();
    }
  };
  try {
    await write();
  } catch (e) {
    try {
      if (!isFull(e) || !(await trimLite(0))) throw e;
      c.forget();
      await write();
    } catch (e2) {
      if (!was) await setLiteEnabled(false).catch((bug0) => quiet(bug0, "lite-idb.saveLiteNow.2", undefined));
      throw isFull(e2) ? new Error(tr("na disku není dost místa")) : e2;
    }
  }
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
        w = watched(new Worker(new URL("./lite.worker.ts", import.meta.url), { type: "module" }), "lite");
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
          wk.postMessage({ version: LITE_VERSION, list });
        });
        c.noteStored(parts, hits);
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
