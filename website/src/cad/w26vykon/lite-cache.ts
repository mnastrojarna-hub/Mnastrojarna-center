/**
 * Mezipaměť teselací (vlna 26, A1): díly sestavy ve formátu MNL2 (lite.ts) na disku uživatele – druhé otevření velké sestavy
 * pak nepotřebuje OCCT ani dělení souboru STEP.
 *
 * Klíč = obsah dílu (SHA-256) + kvalita sítě + verze: změna dílu zneplatní jen tento díl, nová verze vše. Verzi dává ten, kdo
 * mezipaměť zakládá – prohlížeč `LITE_VERSION` (lite-idb.ts), CLI verzi programu.
 *
 * Ochrana dokumentace (NDA): mezipaměť je VYPNUTÁ, dokud ji uživatel nezapne (web: Nastavení → Soubory, CLI: `--cache`),
 * neukládá názvy ani cesty a obsah je zašifrovaný klíčem odvozeným z původního souboru – bez téhož souboru STEP ho nelze
 * přečíst ani zjistit, čeho se týká. Vymazání: „Vymazat vše uložené v prohlížeči“ nebo vypnutí volby.
 */
import { BLOB_PREFIX, blobIdOf, blobOf, ensureBlobs, isBackedBlob, releaseBlob } from "../blobs";
import type { BuildResult, ComponentSource } from "../types";
import { SHAPE_STAMP } from "../w25gui18/app-version";
import { packPart, unpackPart } from "./lite";
import { deflate, inflate } from "./lite-codec";
import { noteBug } from "../w28hlaseni/quiet";

/** úložiště bloků: IndexedDB (web), složka (CLI), paměť (testy) */
export type LiteBackend = {
  getMany(ids: string[]): Promise<(Uint8Array | undefined)[]>;
  putMany(list: { id: string; data: Uint8Array }[]): Promise<void>;
  clear(): Promise<void>;
  size(): Promise<{ count: number; bytes: number }>;
};

export type LitePart = { key: string; source: ComponentSource };
const te = new TextEncoder();
const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
const sha = async (b: Uint8Array | string) => hex(await crypto.subtle.digest("SHA-256", (typeof b === "string" ? te.encode(b) : b) as BufferSource));

/** otisk obsahu dat importu (SHA-256) podle id blobu; z manifestu sestavy i bez načtených dat */
const contentSha = new Map<string, string>();
/** `load` = data dílu velkého souboru se kvůli otisku přečtou z disku (jen při ukládání, ne při otevírání) */
async function shaOfBlob(ref: string, load = false): Promise<string | null> {
  const id = blobIdOf(ref);
  const hit = contentSha.get(id);
  if (hit) return hit;
  let b = blobOf(ref);
  if (!b && load && isBackedBlob(ref)) {
    await ensureBlobs([ref]);
    b = blobOf(ref);
    releaseBlob(ref);
  }
  if (!b) return null;
  const h = await sha(b);
  contentSha.set(id, h);
  return h;
}

/** otisk obsahu dílu; null = podsestava jako jedno těleso nebo chybí data (neukládá se) */
async function shaOfSource(s: ComponentSource, load = false): Promise<string | null> {
  if (s.kind === "file") return s.data.startsWith(BLOB_PREFIX) ? shaOfBlob(s.data, load).then((h) => (h ? sha(`${s.format}|${h}`) : null)) : sha(`${s.format}|${s.data}`);
  if (s.kind === "part") {
    const json = JSON.stringify(s.doc);
    // vlastní díl staví celý program (ne jen čtení STEP) – platí jen pro tuto verzi; bez ní by se po aktualizaci ukázal starý tvar
    // díl s importem uvnitř: odkaz `mnblob:` nese jen krátký otisk – pro šifrování i klíč je potřeba celý obsah
    return json.includes(BLOB_PREFIX) ? null : sha(`${SHAPE_STAMP}|${json}`);
  }
  return null;
}

/** díl a otisk jeho obsahu */
export type LiteSecret = { key: string; secret: string };
/** `load` = data dílů velkého souboru se kvůli otisku přečtou z disku */
export async function secretsOf(parts: LitePart[], load = false): Promise<LiteSecret[]> {
  const out: LiteSecret[] = [];
  // po skupinách – otisky tisíců dílů najednou by zaplnily frontu mikroúloh hlavního vlákna
  for (let i = 0; i < parts.length; i += 256)
    for (const x of await Promise.all(parts.slice(i, i + 256).map(async (p) => ({ key: p.key, secret: await shaOfSource(p.source, load) })))) if (x.secret) out.push(x as LiteSecret);
  return out;
}

export type LiteCache = ReturnType<typeof makeLiteCache>;

export function makeLiteCache(backend: LiteBackend, kernel: string, quality = "light") {
  // verze programu je v soli – jiná verze = jiné záznamy
  const salt = `mnl2|${kernel}|${quality}|`;
  /** volba vypnutá: ukládání, které právě běží, po smazání už nic nedopíše */
  let off = false;
  const idOf = (secret: string) => sha(`${salt}id|${secret}`);
  const keyOf = async (secret: string, use: "encrypt" | "decrypt") => crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", te.encode(`${salt}key|${secret}`)), "AES-GCM", false, [use]);
  const seal = async (secret: string, data: Uint8Array) => {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await keyOf(secret, "encrypt"), data as BufferSource));
    const out = new Uint8Array(12 + ct.length);
    out.set(iv);
    out.set(ct, 12);
    return out;
  };
  const open = async (secret: string, sealed: Uint8Array) => {
    try {
      return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: sealed.subarray(0, 12) as BufferSource }, await keyOf(secret, "decrypt"), sealed.subarray(12) as BufferSource));
    } catch (bug0) {
      noteBug(bug0, "lite-cache.open");
      return null; // poškozený záznam = není v mezipaměti
    }
  };
  /** díly, které už v úložišti jsou (nezapisují se znovu) */
  const stored = new Set<string>();
  const later: (() => Promise<void>)[] = [];
  /** co se nenašlo, v úložišti není, i když to tahle karta dřív zapsala (smazáno jinde, úklid) */
  const note = (parts: readonly { key: string }[], hits: ReadonlySet<string>) => {
    for (const p of parts) if (hits.has(p.key)) stored.add(p.key);
      else stored.delete(p.key);
  };

  return {
    /** Díly nalezené v mezipaměti – po dávkách `onChunk` (obraz přibývá). Vrací klíče nalezených dílů. */
    async get(parts: LitePart[], onChunk: (r: { key: string; result: BuildResult }[]) => void, chunk = 128): Promise<Set<string>> {
      const hits = await this.getSecrets(await secretsOf(parts), onChunk, chunk);
      note(parts, hits);
      return hits;
    },
    /** totéž podle otisků dílů – běží i ve workeru (lite.worker.ts); dvě dávky souběžně (čtení × rozšifrování) */
    async getSecrets(list: LiteSecret[], onChunk: (r: { key: string; result: BuildResult }[]) => void, chunk = 128): Promise<Set<string>> {
      const hits = new Set<string>();
      let next = 0;
      const loop = async (): Promise<void> => {
        const ok = list.slice(next, (next += chunk));
        if (!ok.length) return;
        const data = await backend.getMany(await Promise.all(ok.map((x) => idOf(x.secret))));
        const res = await Promise.all(
          ok.map(async (x, k) => {
            const raw = data[k] ? await open(x.secret, data[k]!) : null;
            const u = raw ? await unpackPart(raw) : null;
            return u && u.level === "full" && u.head.part === x.secret && u.head.kernel === kernel && u.head.quality === quality ? { key: x.key, result: u.result } : null;
          }),
        );
        const good = res.filter((r): r is { key: string; result: BuildResult } => !!r);
        for (const g of good) hits.add(g.key);
        if (good.length) onChunk(good);
        return loop();
      };
      await Promise.all([loop(), loop()]);
      return hits;
    },
    /** díly, které už v mezipaměti jsou (nalezené jinde – workerem) */
    noteStored: note,
    /** příští `put` zapíše všechno znovu (uživatel si o uložení řekl výslovně) */
    forget: () => stored.clear(),
    /** Uloží postavené díly (jen úspěšné, se sítí). Vrací počet zapsaných. */
    async put(parts: LitePart[], resultOf: (key: string) => BuildResult | undefined | null, chunk = 64, o: { signal?: AbortSignal; onStep?: (done: number, total: number) => void } = {}): Promise<number> {
      let n = 0;
      const todo = parts.filter((p) => !stored.has(p.key));
      for (let i = 0; i < todo.length; i += chunk) {
        o.signal?.throwIfAborted();
        if (off) return n;
        o.onStep?.(i, todo.length);
        const list = (
          await Promise.all(
            todo.slice(i, i + chunk).map(async (p) => {
              const r = resultOf(p.key);
              // díl s chybou se neukládá – příště se zkusí znovu
              if (!r?.mesh?.triangles.length || r.status.some((s) => !s.ok)) return null;
              const s = await shaOfSource(p.source, true);
              if (!s) return null;
              return { key: p.key, id: await idOf(s), data: (await seal(s, await packPart(r, { part: s, quality, kernel }))) as Uint8Array };
            }),
          )
        ).filter((x): x is { key: string; id: string; data: Uint8Array } => !!x);
        if (off) return n;
        if (list.length) await backend.putMany(list.map(({ id, data }) => ({ id, data })));
        for (const x of list) stored.add(x.key); // až po zápisu – nepovedený (plný disk) se příště zkusí znovu
        n += list.length;
      }
      for (const f of later.splice(0)) await f();
      return n;
    },
    /** spustí se po příštím `put` (struktura velké sestavy – otisky dílů jsou pak už spočtené) */
    afterPut: (f: () => Promise<void>) => void later.push(f),
    /** Struktura sestavy podle otisku celého souboru (bez dělení STEP); `shas` = otisky dílů, aby šly najít i bez jejich dat. */
    async getAssembly<T>(fileSha: string): Promise<T | null> {
      const secret = `asm|${fileSha}`;
      const [raw] = await backend.getMany([await idOf(secret)]);
      const b = raw ? await open(secret, raw) : null;
      if (!b) return null;
      try {
        const m = JSON.parse(new TextDecoder().decode(await inflate(b))) as { v: number; split: T; shas: [string, string][] };
        if (m.v !== 2) return null;
        for (const [id, s] of m.shas) contentSha.set(id, s);
        return m.split;
      } catch (bug0) {
        noteBug(bug0, "lite-cache.getAssembly");
        return null;
      }
    },
    async putAssembly(fileSha: string, split: unknown, blobIds: string[]): Promise<void> {
      const shas: [string, string][] = [];
      for (const id of blobIds) {
        const s = await shaOfBlob(BLOB_PREFIX + id, true);
        if (s) shas.push([id, s]);
      }
      const secret = `asm|${fileSha}`;
      const row = { id: await idOf(secret), data: (await seal(secret, await deflate(te.encode(JSON.stringify({ v: 2, split, shas }))))) as Uint8Array };
      if (!off) await backend.putMany([row]);
    },
    fileSha: (b: Uint8Array) => sha(b),
    /** otisk velkého souboru po blocích 32 MB (otisk otisků) – celý soubor v paměti není */
    async blobSha(file: Blob, onRead?: (bytes: number) => void): Promise<string> {
      const STEP = 32 * 1048576;
      let all = `blocks|${file.size}`;
      for (let o = 0; o < file.size; o += STEP) {
        onRead?.(o);
        all += `|${hex(await crypto.subtle.digest("SHA-256", await file.slice(o, o + STEP).arrayBuffer()))}`;
      }
      return sha(all);
    },
    close: () => void (off = true),
    clear: async () => {
      stored.clear();
      await backend.clear();
    },
    size: () => backend.size(),
  };
}

export function memoryBackend(): LiteBackend & { map: Map<string, Uint8Array> } {
  const map = new Map<string, Uint8Array>();
  return {
    map,
    getMany: async (ids) => ids.map((i) => map.get(i)),
    putMany: async (l) => l.forEach((x) => map.set(x.id, x.data)),
    clear: async () => map.clear(),
    size: async () => ({ count: map.size, bytes: [...map.values()].reduce((s, b) => s + b.length, 0) }),
  };
}
