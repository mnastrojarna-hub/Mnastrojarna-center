/**
 * Otevření souboru až po zobrazení modelu: místo okamžitého „Model importován“ se čeká na výsledek jádra a teprve pak se
 * ohlásí úspěch (s dobou a velikostí sítě), prázdný výsledek nebo srozumitelná chyba. Díly sestav se načítají po dávkách,
 * aby se obraz objevil hned a přibýval (sestava STEP 46 MB: první obraz za pár sekund, ne po minutách).
 */
import { cadLocale, tr } from "@/cad/i18n";
import { embedded } from "@/cad/assembly";
import { flattenLeaves } from "@/cad/asm-flatten";
import { exactBox } from "@/cad/w28rychlost/ready-body";
import { cad, CadCancelled, makeMeshHelper } from "@/cad/client";
import { deviceMem, SMALL_KEEP, SMALL_RECYCLE, smallDevice } from "@/cad/w28rychlost/device";
import { shapeOf } from "@/cad/w28rychlost/file-shapes";
import { readyOf, type KnownPart, type ReadyBody } from "@/cad/w28rychlost/ready-body";
import { beginOpen } from "@/cad/w26vykon/open-progress";
import { blobSize, ensureBlobs, isBlobRef } from "@/cad/blobs";
import { runSliced } from "@/cad/w26vykon/slices";
import { liteCache, liteEnabled, trimLite } from "@/cad/w26vykon/lite-idb";
import { cloudParts } from "@/cad/w26cloud/browser";
import { cloudState } from "@/cad/w26cloud/state";
import { meshBytes } from "@/cad/w26vykon/view-budget";
import { perfMark } from "@/cad/perf-log";
import { cpuDrawing, whenStill } from "@/cad/w27cpu/cpu-use";
import { uid, type AsmComponent, type BuildResult, type CadDoc, type ComponentSource, type MeshData } from "@/cad/types";
import { quiet } from "@/cad/w28hlaseni/quiet";

/** čekající otevření souboru: `docId` záložky, do které se otevřel; u dílu id prvku Import */
export type PendingImport = { docId: string; name: string; t0: number; kind: "part" | "asm"; featureId?: string; bytes: number; /** BD28-07: soubor nese tolerance – po zobrazení se převezmou na plochy */ pmi?: true };

export type ImportOutcome = { ok: true; text: string } | { ok: false; title: string; body: string };

const mb = (n: number) => (n / 1048576).toLocaleString(cadLocale(), { maximumFractionDigits: 1 });
const secs = (ms: number) => (ms / 1000).toLocaleString(cadLocale(), { maximumFractionDigits: 1 });

/** hláška při začátku načítání (velikost souboru, model se počítá) */
export const importStartText = (name: string, bytes: number) =>
  bytes > 2 * 1048576 ? tr("Načítám {0} ({1} MB) – model se počítá, průběh a Zrušit jsou dole.", name, mb(bytes)) : tr("Načítám {0}…", name);

/** Výsledek stavby dílu s importem → hláška (úspěch až když je co zobrazit). */
export function partImportOutcome(res: BuildResult, p: PendingImport): ImportOutcome {
  const st = p.featureId ? res.status.find((s) => s.id === p.featureId) : undefined;
  if (st && !st.ok) return { ok: false, title: tr("Soubor {0} se nepodařilo otevřít", p.name), body: st.error ?? tr("Chyba CAD jádra.") };
  const tris = res.mesh ? res.mesh.triangles.length / 3 : 0;
  if (!res.mesh || !tris) return { ok: false, title: tr("Soubor {0} neobsahuje nic k zobrazení", p.name), body: tr("Jádro soubor přečetlo, ale nevzniklo žádné těleso ani plocha (prázdný soubor, jen křivky nebo body). Zkontrolujte export ve zdrojovém programu (STEP AP214, tělesa).") };
  return { ok: true, text: tr("Model {0} zobrazen za {1} s ({2} trojúhelníků) – můžete na něj navázat dalšími prvky.", p.name, secs(Date.now() - p.t0), tris.toLocaleString(cadLocale())) };
}

/** Výsledek načtení všech dílů sestavy → hláška. */
export function asmImportOutcome(all: (BuildResult | undefined)[], p: PendingImport, held = 0): ImportOutcome {
  // vlna 26 (B3): díly, na které nezbyla paměť zobrazení, nejsou chyba – čekají ve stromu
  const results = held ? all.filter((r) => r) : all;
  const total = results.length;
  const failed = results.filter((r) => !r?.mesh || !r.mesh.triangles.length);
  const errors = [...new Set(results.flatMap((r) => r?.status.filter((s) => !s.ok).map((s) => s.error ?? "") ?? []).filter(Boolean))];
  if (total && failed.length === total) return { ok: false, title: tr("Sestavu {0} se nepodařilo zobrazit", p.name), body: errors.slice(0, 3).join("\n") || tr("Žádný díl sestavy neobsahuje geometrii.") };
  const tris = results.reduce((s, r) => s + (r?.mesh ? r.mesh.triangles.length / 3 : 0), 0);
  const base = tr("Sestava {0} zobrazena za {1} s: {2} komponent, {3} trojúhelníků.", p.name, secs(Date.now() - p.t0), total, Math.round(tris).toLocaleString(cadLocale()));
  if (held) return { ok: true, text: base + " " + tr("Zbylých {0} čeká: paměť na zobrazení je plná, postup je nad stromem.", (all.length - results.length).toLocaleString(cadLocale())) };
  if (failed.length) return { ok: true, text: base + " " + tr("{0} dílů se nepodařilo načíst: {1}", failed.length, errors.slice(0, 2).join("; ")) };
  // vlna 26 (A1): dlouhé otevření bez mezipaměti – kde zapnout rychlé znovuotevření
  if (Date.now() - p.t0 > 20_000 && !liteEnabled() && !cloudState().ask) return { ok: true, text: base + " " + tr("Příště rychleji: Nastavení → Soubory → Rychlé znovuotevření velkých sestav.") };
  return { ok: true, text: base };
}

/** Sestava jako podsestava (vložení sestavy STEP do otevřené sestavy). */
export const subassemblyComponent = (doc: CadDoc): AsmComponent => ({ id: uid(), name: doc.name, source: { kind: "asm", doc: embedded(doc, "assembly") }, placement: { position: [0, 0, 0], rotation: [0, 0, 0] }, group: "Podsestavy" });

/** Komponenta ze souboru → díl s prvkem Import (přesné těleso k modelování v nové záložce). */
export function fileComponentAsPart(c: AsmComponent): CadDoc | null {
  const s = c.source;
  if (s.kind !== "file") return null;
  return { app: "mnastrojarna-cad", version: 2, name: c.name, material: c.material ?? "ocel", kind: "part", color: c.color, ...(c.faceColors ? { faceColors: c.faceColors } : {}), features: [{ id: uid(), name: `Import ${s.fileName}`, type: "import", fileName: s.fileName, format: s.format, data: s.data }] };
}

// ---------------- díly sestavy po dávkách ----------------

/** klíče, které se právě načítají (opakované spuštění efektu je nepožádá znovu) */
const inflight = new Set<string>();
const sizeOf = (s: ComponentSource): number => (s.kind === "file" ? (isBlobRef(s.data) ? (blobSize(s.data) ?? 0) : s.data.length * 0.75) : 50_000);

/**
 * odhad práce s dílem v bajtech souboru (VE28-13): vlastní díl se staví z prvků – rotační skříň s poli otvorů trvá desítky vteřin,
 * čep zlomek; dřív se počítalo 50 kB za každý, takže osm těžkých dílů šlo v jedné dávce na jednom jádře
 */
const effortOf = (s: ComponentSource): number => {
  if (s.kind === "file" || !("features" in s.doc)) return sizeOf(s);
  return s.doc.features.reduce((n, f) => n + (f.type === "pattern" ? 1_000_000 : 120_000), 50_000);
};

/** Rozdělí díly na dávky: první malá z nejlehčích dílů (rychlý první obraz), další do ~3 MB práce nebo 16 dílů, nejtěžší napřed. */
export function chunkParts<T extends { source: ComponentSource }>(parts: T[], first = 4, maxBytes = 3 * 1048576, maxParts = 16): T[][] {
  const out: T[][] = [];
  let cur: T[] = [];
  let bytes = 0;
  const cost = new Map(parts.map((p) => [p, effortOf(p.source)]));
  const light = new Set([...parts].sort((a, b) => cost.get(a)! - cost.get(b)!).slice(0, first));
  const order = [...light, ...parts.filter((p) => !light.has(p)).sort((a, b) => cost.get(b)! - cost.get(a)!)];
  for (const p of order) {
    const lim = out.length === 0 ? first : maxParts;
    const sz = cost.get(p)!;
    if (cur.length && (cur.length >= lim || bytes + sz > maxBytes)) {
      out.push(cur);
      cur = [];
      bytes = 0;
    }
    cur.push(p);
    bytes += sz;
  }
  if (cur.length) out.push(cur);
  return out;
}

/** stavba delší než tohle (součet za díly, ms) se kvůli nové verzi programu nespouští sama (VE28-19) */
const OLDER_KEEP_MS = 30_000;
/** data dílů, od kterých se sestava načítá v úsporném režimu paměti */
const HEAVY_BYTES = 64 * 1048576;
/** po kolika bajtech dat dílů se pomocné jádro vymění */
const RECYCLE_BYTES = 120 * 1048576;

/**
 * Načte díly sestavy po dávkách; `onChunk` dostane výsledky každé dávky hned (obraz přibývá). Chyba jádra (pád) ukončí
 * načítání a vyhodí se. Díly, které se už načítají z dřívějšího volání, se přeskočí. `room` = kolik bajtů sítí se ještě vejde
 * (B3, view-budget.ts); vrací počet dílů, na které místo nezbylo.
 */
export async function loadAsmParts(need: Map<string, ComponentSource>, onReady: (res: { key: string; result: BuildResult }[]) => void, warm?: (m: MeshData) => void, room = Infinity): Promise<number> {
  const parts = [...need.entries()].filter(([k]) => !inflight.has(k)).map(([key, source]) => ({ key, source }));
  if (!parts.length) return 0;
  for (const p of parts) inflight.add(p.key);
  const t0 = Date.now();
  // vlna 26 (A6): geometrie dílů pro 3D okno se chystá po krátkých kouscích (≤ 12 ms) mezi snímky, díl se předá až hotový
  let tail = Promise.resolve();
  /** přesné obálky dílů pro hlavní jádro – bez nich kolize a vzdálenosti napřed připravily všechny díly sestavy (celý motor: 4 minuty) */
  const boxes = new Map<string, KnownPart["box"]>();
  const onChunk = (res: { key: string; result: BuildResult }[]) => {
    for (const r of res) boxes.set(r.key, exactBox(r.result));
    if (!warm) return onReady(res);
    tail = tail.then(async () => {
      await runSliced(res, (r) => r.result.mesh && warm(r.result.mesh));
      onReady(res);
    });
  };
  let done = 0;
  /** díly postavené mimo hlavní jádro (mezipaměť, pomocné jádro) – hlavní jádro dostane jejich zdroje a postaví je, až budou potřeba */
  const own: { key: string; source: ComponentSource }[] = [];
  const elsewhere: KnownPart[] = [];
  // vlna 26 (A1): nejdřív díly, jejichž síť už je v mezipaměti teselací (bez OCCT)
  const lite = liteCache();
  const built = new Map<string, BuildResult>();
  const pool: ReturnType<typeof makeMeshHelper>[] = [];
  // Zrušit ukončí celé otevření: čtení z mezipaměti, hlavní i pomocná jádra (dřív jen hlavní – a jen když zrovna počítalo)
  let cancelled = false;
  const net = new AbortController();
  const run = beginOpen("asmParts", parts.length, () => {
    cancelled = true;
    net.abort();
    for (const k of pool) k.shutdown();
    cad.cancel();
  });
  const stop = () => {
    if (cancelled) throw new CadCancelled();
  };
  let rest = parts;
  let fromCloud: typeof parts = [];
  let held = 0;
  if (lite) {
    const hits = new Set<string>();
    const take = (part: typeof parts) =>
      lite.get(part, (res) => {
        if (cancelled) return;
        run.step(done + res.length);
        done += res.length;
        for (const r of res) {
          inflight.delete(r.key);
          room -= meshBytes(r.result);
        }
        onChunk(res);
      });
    // po částech, aby se u obří sestavy nerozbalilo víc sítí, než se vejde: podle první části se odhadne, kolik dílů ještě vzít
    let size = room === Infinity ? parts.length : 256;
    for (let i = 0; i < parts.length && room > 0 && !cancelled; ) {
      const before = room;
      const got = await take(parts.slice(i, i + size)).catch(() => new Set<string>());
      for (const k of got) hits.add(k);
      i += size;
      if (got.size && room !== Infinity) size = Math.max(256, Math.floor((room / ((before - room) / got.size)) * 0.8));
    }
    if (hits.size) {
      elsewhere.push(...parts.filter((p) => hits.has(p.key)));
      rest = parts.filter((p) => !hits.has(p.key));
      perfMark("ui.lite.hits", Date.now() - t0, { hits: hits.size, parts: parts.length });
    }
  }
  // vlna 26 (C1): potom sestava uložená v cloudu nebo otevřená odkazem (nic uloženého = žádný požadavek)
  if (rest.length > 0 && !cancelled) {
    let fail: unknown;
    const hits = await cloudParts(rest, (res) => {
      if (cancelled) return;
      run.step((done += res.length));
      for (const r of res) {
        inflight.delete(r.key);
        room -= meshBytes(r.result);
        if (lite) built.set(r.key, r.result);
      }
      onChunk(res);
    }, { signal: net.signal, more: () => room > 0 && !cancelled }).catch((e) => ((fail = e), new Set<string>()));
    if (fail && !cancelled) {
      for (const p of parts) inflight.delete(p.key);
      run.end();
      throw fail;
    }
    if (hits.size) {
      fromCloud = parts.filter((p) => hits.has(p.key));
      elsewhere.push(...fromCloud);
      rest = rest.filter((p) => !hits.has(p.key));
      perfMark("ui.cloud.hits", Date.now() - t0, { hits: hits.size, parts: parts.length });
    }
  }
  // vlna 28 (VE28-08): hotové tvary ze souboru `.mcad` – obraz hned; tvar z jiné verze programu se na pozadí postaví znovu
  // VE28-17: mobil unese jeden výpočet s čistou pamětí; víc jader nebo jedno napořád systém ukončí i se stránkou
  const small = smallDevice() && typeof Worker !== "undefined";
  if (rest.length > 0 && !cancelled) {
    const ready = new Set<string>();
    /** přesná tělesa ze souboru – kolize a export pak díl nestaví znovu (VE28-09) */
    const bodies = new Map<string, ReadyBody | undefined>();
    let shown = 0;
    /** tvary z jiné verze programu a jak dlouho se tehdy díly stavěly (ms) */
    const older: { p: (typeof rest)[number]; r: BuildResult }[] = [];
    let olderMs = 0;
    const keep = (p: (typeof rest)[number], r: BuildResult, body: boolean) => {
      ready.add(p.key);
      const b = body ? readyOf(r) : undefined;
      if (b) bodies.set(p.key, b);
      inflight.delete(p.key);
      room -= meshBytes(r);
      run.step(++done);
      if (lite) built.set(p.key, r);
    };
    for (const p of rest) {
      if (cancelled || room <= 0) break;
      const s = await shapeOf(p.key);
      if (!s) continue;
      shown++;
      onChunk([{ key: p.key, result: s.result }]);
      if (s.current || (small && parts.length > SMALL_KEEP)) keep(p, s.result, true);
      else {
        older.push({ p, r: s.result });
        olderMs += s.result.ms || 0;
      }
    }
    // VE28-19: velkou sestavu ze starší verze počítač po každém vydání nestaví celou znovu (motor: 20 minut bez hmotnosti) – platí
    // uložený obraz i hmotnost; přesné těleso si export, měření a kolize postaví z postupu v dnešní verzi
    const stay = olderMs > OLDER_KEEP_MS;
    for (const { p, r } of older) {
      if (stay && !cancelled) keep(p, r, false);
      else boxes.delete(p.key); // jen na obraz, díl se staví znovu
    }
    if (shown) perfMark("ui.file.shapes", Date.now() - t0, { shown, parts: parts.length });
    if (ready.size) {
      elsewhere.push(...rest.filter((p) => ready.has(p.key)).map((p) => (bodies.has(p.key) ? { ...p, ready: bodies.get(p.key) } : p)));
      rest = rest.filter((p) => !ready.has(p.key));
    }
  }
  // vlna 26 (B2): u velké sestavy si ani hlavní jádro díly nenechává (přesné těleso postaví, až bude potřeba) a pomocné jádro
  // se po ~120 MB dat dílů vymění za nové – halda WASM jen roste, sama se nikdy nezmenší
  const heavy = rest.reduce((s, p) => s + sizeOf(p.source), 0) > HEAVY_BYTES;
  const queue = small ? chunkParts(rest).flatMap((c) => Array.from({ length: Math.ceil(c.length / SMALL_RECYCLE) }, (_, i) => c.slice(i * SMALL_RECYCLE, (i + 1) * SMALL_RECYCLE))) : chunkParts(rest);
  const offName = cad.onProgress((p) => p?.op === "asmParts" && p.phase === "feature" && run.step(done, p.name));
  let helpers = typeof Worker === "undefined" ? 0 : small && rest.length > SMALL_RECYCLE ? 1 : Math.min(helperCount(rest.length), cpuDrawing() ? 1 : 3);
  if (helpers && !cancelled) for (let i = 0; i < helpers; i++) pool.push(makeMeshHelper());
  const finish = (ch: typeof parts, res: { key: string; result: BuildResult }[]) => {
    done += ch.length;
    for (const p of ch) inflight.delete(p.key);
    for (const r of res) room -= meshBytes(r.result);
    run.step(done, ch.at(-1) && partName(ch.at(-1)!.source));
    if (lite) for (const r of res) built.set(r.key, r.result);
    onChunk(res);
    if (done === ch.length) perfMark("ui.asm.firstChunk", Date.now() - t0, { parts: ch.length });
  };
  try {
    // hlavní jádro bere dávky z fronty; pomocná jádra (kolo 17f: sítě dílů paralelně na více jádrech procesoru) také –
    // selže-li pomocné jádro (paměť), jeho dávka se vrátí do fronty hlavnímu
    // soubor nad 500 MB: jádra se mění po menších dávkách (každé drží až 15 MB na 1 MB dat) – špička paměti místo ~10 GB zhruba poloviční
    const recycle = rest.reduce((s, p) => s + sizeOf(p.source), 0) > 500 * 1048576 ? RECYCLE_BYTES / 3 : RECYCLE_BYTES;
    const worker = async (k: (typeof pool)[number] | null, last = false) => {
      let used = 0;
      let made = 0;
      for (;;) {
        stop();
        await whenStill();
        stop();
        // hlavní jádro se vyměnit nedá (drží stav aplikace) – po svém dílu nechá zbytek pomocným
        if (!k && !last && heavy && pool.length && used > recycle) return;
        if (room <= 0) held += queue.splice(0).reduce((s, q) => s + q.length, 0);
        const ch = queue.shift();
        if (!ch) return;
        if (!k) {
          used += ch.reduce((s, p) => s + sizeOf(p.source), 0);
          const res = await cad.asmParts(ch, done, parts.length, true, heavy);
          (heavy ? elsewhere : own).push(...ch);
          finish(ch, res);
          continue;
        }
        if ((heavy && used > recycle) || (small && made >= SMALL_RECYCLE)) {
          k.shutdown(); // další požadavek spustí novou instanci
          used = made = 0;
        }
        made += ch.length;
        used += ch.reduce((s, p) => s + sizeOf(p.source), 0);
        let res: { key: string; result: BuildResult }[];
        try {
          res = await k.asmParts(ch, done, parts.length, true, true);
        } catch {
          stop();
          queue.unshift(ch);
          k.shutdown();
          return;
        }
        elsewhere.push(...ch);
        finish(ch, res);
      }
    };
    // VE28-13: pár těžkých dílů (podsestava skříní a disků) – když fronta po chvíli pořád čeká, přidají se další jádra i tady
    const more: Promise<void>[] = [];
    const late = small || helpers || typeof Worker === "undefined" ? undefined : setTimeout(() => {
      if (cancelled || room <= 0) return;
      helpers = Math.min(lateHelpers(queue.length), cpuDrawing() ? 1 : 3);
      for (let i = 0; i < helpers; i++) {
        const k = makeMeshHelper();
        pool.push(k);
        more.push(worker(k));
      }
      for (const m of more) m.catch((bug0) => quiet(bug0, "import-watch.late", undefined)); // zrušení ohlásí čekání níž
    }, LATE_MS);
    try {
      await Promise.all([...(small && pool.length ? [] : [worker(null)]), ...pool.map((k) => worker(k))]);
    } finally {
      clearTimeout(late);
    }
    await Promise.all(more);
    // fronta mohla po pádu pomocného jádra dostat dávku zpět, když hlavní jádro už skončilo
    await worker(null, true);
    await tail;
    perfMark("ui.asm.all", Date.now() - t0, { parts: parts.length, helpers });
    // vlna 27: hlavní jádro po velké sestavě drží stovky MB prázdné haldy – nové dostane zdroje dílů hned níž (asmKnow)
    if (heavy && elsewhere.length && cad.recycle()) perfMark("ui.kernel.recycle", 0);
    // zápis do mezipaměti až po zobrazení, na pozadí – otevření na něj nečeká
    if (lite && built.size) void lite.put([...rest, ...fromCloud], (k) => built.get(k)).then(() => trimLite()).catch((bug0) => quiet(bug0, "import-watch.loadAsmParts", undefined));
    // data dílů pro přesné operace dotáhnout hned na pozadí (uložení, měření, export pak nečekají)
    setTimeout(() => void ensureBlobs().catch((bug0) => quiet(bug0, "import-watch.loadAsmParts.2", undefined)), 1500);
    return held;
  } catch (e) {
    for (const k of pool) k.shutdown();
    throw e;
  } finally {
    for (const k of pool) k.shutdown();
    for (const p of parts) inflight.delete(p.key);
    // hlavní jádro dostane zdroje dílů postavených jinde; po zrušení i svých (skončilo i s jejich tělesy)
    const know = cancelled ? [...elsewhere, ...own] : elsewhere;
    if (know.length) void cad.asmKnow(know.map((p) => (boxes.get(p.key) ? { ...p, box: boxes.get(p.key) } : p))).catch((bug0) => quiet(bug0, "import-watch.loadAsmParts.3", undefined));
    offName();
    run.end();
  }
}
const partName = (s: ComponentSource) => (s.kind === "file" ? s.fileName.replace(/\.[^.]+$/, "") : s.doc.name);

/** po jaké době se k načítání menší sestavy přidají pomocná jádra, když práce zbývá */
const LATE_MS = 1000;
/** kolik jader přidat k `waiting` čekajícím dávkám (stejné meze zařízení jako `helperCount`) */
export const lateHelpers = (waiting: number, cores?: number, memGB?: number): number => Math.min(waiting, helperCount(36, cores, memGB));

/**
 * Počet pomocných jader pro načtení sestavy: od 24 různých dílů, podle počtu jader procesoru (nejvýš 3 – každé jádro má
 * vlastní WASM paměť OCCT), na zařízeních s malou pamětí (mobil, tablet, < 4 GB) žádné – tam staví jediné jádro, viz `small`.
 */
export function helperCount(parts: number, cores = typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 2 : 2, memGB = deviceMem()): number {
  if (parts < 24 || memGB < 4) return 0;
  return Math.max(0, Math.min(3, cores - 1, Math.floor(parts / 12)));
}

/** VE28-09: kolik pomocných jader přidat ke kolizím sestavy (0 = počítá jen hlavní; každé drží vlastní kopii potřebných těles) */
export function clashHelpers(doc: CadDoc): number {
  if (typeof Worker === "undefined") return 0;
  const leaves = flattenLeaves(doc);
  const sources = new Map(leaves.map((l) => [l.key, l.comp.source]));
  const bytes = [...sources.values()].reduce((s, x) => s + sizeOf(x), 0);
  if (bytes > HEAVY_BYTES) return 0;
  return Math.min(helperCount(leaves.length), cpuDrawing() ? 1 : 3);
}
