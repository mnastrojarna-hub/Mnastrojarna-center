/**
 * Klient CAD jádra nezávislý na transportu (CAD-HEADLESS-NAVRH.md kap. 2.3, balík B1) – vyjmuto z `client.ts` beze změny
 * chování: data importů posílaná jen poprvé (sada `sent` na instanci jádra), pád jádra (`fatal`) a nová instance, zrušení
 * výpočtu, průběh dlouhých operací (`LONG_OPS`) a pořadí instance `generation()`.
 *
 * Transporty: Web Worker v prohlížeči (`client.ts` → `cad.worker.ts`) a in-process ve vlákně běhu CLI (`kernel-inprocess.ts`
 * → `kernel-ops.ts`). Modul nesmí načíst jádro ani prohlížečové API – používá ho hlavní vlákno prohlížeče i Node.
 */
import type { ClashOpts } from "./w26pohyb/clash-opts";
import { getLang, tr, type CadLang } from "./i18n";
import type { Look } from "./asm-color";
import type { BuildProgress } from "./build";
import type { DrawingMeta, DrawingOptions } from "./drawing";
import type { CompareOptions, ReferenceFile } from "./compare";
import type { ClashPair } from "./clash-class";
import type { ClrReq } from "./clearance-types";
import type { ProcReq } from "./process-types";
import type { EntRef, ShapeSrc } from "./inspect";
import type { MeasureQuery } from "./measure";
import type { HeatReq } from "./w28teplo/job";
import type { StrengthReq } from "./w28pevnost/job";
import type { SurfQuery } from "./surf-query";
import type { PlaneDef, Ref } from "./refs";
import type { CadDoc, ComponentSource, ExportFormat, Feature, SketchPlane, Vec3 } from "./types";
import { blobIdOf, blobOf, blobSize, hasBackedBlobs, blobRefsIn, blobsPending, ensureBlobs, putBlobAs, releaseBlob } from "./blobs";
import { perfMark, perfPush } from "./perf-log";
import { fatalKernelText, isKernelLoadError } from "./kernel-errors";
import { noteKernelFail } from "./w28hlaseni/kernel-fails";
import type { KnownPart } from "./w28rychlost/ready-body";
import type { KernelArgs, KernelEnvelope, KernelMsg, KernelReqOp, KernelResults, StepSplitResult } from "./kernel-protocol";
import { quiet } from "./w28hlaseni/quiet";
import { sheetShare } from "./w28rychlost/same-sheet";
import { withTitleRight } from "./w28razitko/right";
import { lazyFiles } from "./w28rychlost/big-sheet";
import { breathe } from "./w28rychlost/breathe";
import { packable, partKeys, sendParts } from "./w28rychlost/doc-parts";
import { askMateFace } from "./w28rychlost/mate-faces";

export type { TopologyResult } from "./kernel-protocol";

/** události běžící instance jádra pro klienta */
export type KernelTransportEvents = {
  /** zpráva jádra (odpověď, průběh, měření) */
  message(m: KernelMsg): void;
  /** nezachycená chyba instance (Web Worker `onerror`: jádro se nenačetlo nebo spadlo mimo obsluhu požadavku) */
  error(message: string): void;
};

/** jedna instance jádra (Web Worker nebo jádro ve vlákně) */
export type KernelInstance = {
  post(msg: KernelEnvelope): void;
  /** ukončí instanci; její další zprávy se zahodí, další požadavek spustí novou */
  terminate(): void;
};

/** Transport jádra: jak spustit novou instanci. */
export type KernelTransport = {
  spawn(on: KernelTransportEvents): KernelInstance;
  /**
   * jádro sdílí úložiště blobů s klientem (in-process ve stejném vlákně) – data importů (`mnblob:`) se neposílají;
   * Web Worker má vlastní úložiště, posílají se jen poprvé na instanci
   */
  sharedBlobs?: boolean;
  /**
   * běžící výpočet jde zrušit ukončením instance (Web Worker); in-process ne – synchronní volání WASM ve stejném vlákně
   * přeruší jen hlídač vlákna (`terminate()` celého vlákna běhu)
   */
  cancellable?: boolean;
};

/**
 * Průběh právě běžícího výpočtu v jádře: operace, počítaný prvek (k z n) a čas od začátku výpočtu / prvku.
 * `phase: "start"` = operace běží, ale průběh po prvcích nehlásí (export, výkres, kolize).
 */
export type CadProgress = Omit<BuildProgress, "phase"> & { phase: BuildProgress["phase"] | "start"; op: string; startedAt: number; featureAt: number };
/** operace, které mohou trvat dlouho – ukazuje se u nich průběh a jdou zrušit */
export const LONG_OPS: ReadonlySet<string> = new Set(["build", "check", "topology", "measure", "export", "exportStats", "validity", "dfm", "strength", "heat", "unroll", "sheetFlat", "drawing", "interference", "clashDetail", "clashAdvice", "clearance", "process", "asmParts", "compare", "stepSplit"]);

/** Výpočet zrušený uživatelem (tlačítko Zrušit) – volající ho nemá hlásit jako chybu jádra. */
export class CadCancelled extends Error {
  constructor() {
    super(tr("Výpočet zrušen."));
    this.name = "CadCancelled";
  }
}
/** jádro se nestáhlo (výpadek sítě při načítání) – po obnovení připojení stačí zkusit znovu */
export class CadKernelOffline extends Error {}
export const isCancelled = (e: unknown): e is CadCancelled => e instanceof CadCancelled;

/** nejvíc dat dílů ze souboru v jednom požadavku na jádro (strop haldy WASM je 4 GB) */
const ONE_CALL_MAX = 1024 * 1048576;
/** jádro ve vlákně CLI: díly velkého souboru se stavějí po skupinách, aby jejich data nebyla v paměti všechna najednou */
const GROUP_BYTES = 64 * 1048576;

/** klient jádra (`cad` v prohlížeči, jádro vlákna běhu v CLI) */
export type KernelClient = ReturnType<typeof makeKernelClient>;

/** Klient jádra nad transportem `t`. Instance jádra se spouští líně (první požadavek, po pádu nebo zrušení nová). */
export function makeKernelClient(t: KernelTransport) {
  let inst: KernelInstance | null = null;
  let seq = 0;
  /** data importů (otisky), která už má běžící jádro – posílají se jen jednou; nové jádro začíná s prázdnou sadou */
  let sent = new Set<string>();
  /** vlna 26 (A1/A2): data dílů oznámených jádru bez těles (`asmKnow`) – pošlou se, až je některá operace nad dílem potřebuje */
  const knownRefs = new Map<string, string[]>();
  /** zdroje oznámených dílů – nová instance jádra (po pádu / zrušení) je dostane znovu, jinak by je nepostavila */
  const knownSrc = new Map<string, ComponentSource>();
  /** přesná tělesa ze souboru (VE28-09) – nové jádro je dostane znovu */
  const knownReady = new Map<string, KnownPart["ready"]>();
  /** klíče dílů, na které se požadavek ptá (vazba, měření, vlastnosti komponenty) */
  const keyRefs = (v: unknown, out: Set<string>, depth = 0): Set<string> => {
    if (!knownRefs.size || depth > 4 || !v || typeof v !== "object" || ArrayBuffer.isView(v)) return out;
    for (const [k, x] of Object.entries(v)) {
      if (k === "key" && typeof x === "string") for (const r of knownRefs.get(x) ?? []) out.add(r);
      else if (k !== "doc" && k !== "parts" && x && typeof x === "object") keyRefs(x, out, depth + 1);
    }
    return out;
  };
  /**
   * Díly v odlehčeném režimu (A2): zobrazení, výběr, kusovník a obálka jedou jen ze sítě, přesné těleso si jádro postaví, až ho
   * některá operace potřebuje (vazba, měření, vlastnosti, kolize, export). Stav se po každé takové operaci zeptá jádra.
   */
  let light: ReadonlySet<string> = new Set<string>();
  const lightListeners = new Set<() => void>();
  const setLight = (next: ReadonlySet<string>) => {
    if (next.size === light.size && [...next].every((k) => light.has(k))) return;
    light = next;
    for (const l of lightListeners) l();
  };
  const QUIET: ReadonlySet<string> = new Set(["finalCheck", "asmKnow", "partExact", "asmBodies", "lang", "init", "stepSplit"]);
  let lightJob = false;
  /** zeptá se jádra, které z odlehčených dílů už mají těleso */
  function refreshLight() {
    if (!light.size || lightJob || !inst) return;
    lightJob = true;
    void call({ op: "asmBodies", keys: [...light] })
      .then((have) => {
        const set = new Set(have);
        if (set.size) setLight(new Set([...light].filter((k) => !set.has(k))));
      })
      .catch((bug0) => quiet(bug0, "kernel-client.refreshLight", undefined))
      .finally(() => void (lightJob = false));
  }
  /** pořadí instance jádra (po pádu / zrušení se spouští nové) */
  let generation = 0;
  const restartListeners = new Set<(reason: string, raw: string) => void>();
  const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void; op: string; at: number }>();
  const progressListeners = new Set<(p: CadProgress | null) => void>();
  let lastProgress: CadProgress | null = null;
  const emitProgress = (p: CadProgress | null) => {
    lastProgress = p;
    for (const l of progressListeners) l(p);
  };

  /** Pád jádra (WASM): ukončit, všechny čekající požadavky odmítnout srozumitelnou chybou, příště spustit nové jádro. */
  function crashed(raw: string) {
    const text = fatalKernelText(raw);
    const waiting = [...pending.values()];
    pending.clear();
    inst?.terminate();
    inst = null;
    emitProgress(null);
    perfMark("kernel.crash", 0, { error: raw.slice(0, 160) });
    // první start bez sítě: nic se „nespustilo znovu“, stav ukáže okno (chyba požadavku `init`)
    const start = isKernelLoadError(raw) && waiting.some((p) => p.op === "init");
    for (const p of waiting) p.reject(start ? new CadKernelOffline(text) : new Error(text));
    if (!start) for (const l of restartListeners) l(text, raw);
  }

  function onMessage(m: KernelMsg) {
    if (m.perf) return perfPush(m.perf);
    if (m.note) return noteKernelFail(m.note.op, m.note.text);
    if (m.fatal) return crashed(m.error || "");
    const p = m.id !== undefined ? pending.get(m.id) : undefined;
    if (!p) return;
    if (m.at && !m.progress) perfMark("ui.fromKernel", Date.now() - m.at, { op: p.op });
    if (m.progress) {
      emitProgress({ ...m.progress, op: p.op, startedAt: p.at, featureAt: Date.now() });
      return;
    }
    pending.delete(m.id!);
    if (lastProgress) {
      // další čekající dlouhá operace přebírá ukazatel průběhu; jinak se průběh ukončí
      const next = [...pending.values()].find((x) => LONG_OPS.has(x.op));
      emitProgress(next ? { op: next.op, phase: "start", index: -1, total: 0, startedAt: Date.now(), featureAt: Date.now() } : null);
    }
    if (m.ok) p.resolve(m.result);
    if (m.ok && light.size && !QUIET.has(p.op)) refreshLight();
    if (m.ok) return;
    p.reject(new Error(m.error || tr("Chyba CAD jádra.")));
  }

  function onError(message: string) {
    if (isKernelLoadError(message)) return crashed(message);
    // nezachycená chyba v jádře: před prvním načtením = jádro se nenačetlo, později = pád (jádro se spustí znovu)
    if (generation > 1 || pending.size > 1 || [...pending.values()].some((p) => p.op !== "init" && p.op !== "lang")) return crashed(message || "worker error");
    for (const p of pending.values()) p.reject(new Error(tr("CAD jádro se nepodařilo načíst: ") + (message || "")));
    pending.clear();
    emitProgress(null);
    inst?.terminate();
    inst = null;
  }

  /** instance běží, ale ještě nic nedostala (`prepare`) – pozdrav se pošle až s prvním požadavkem */
  let greeted = true;
  function spawn(): KernelInstance {
    inst = t.spawn({ message: onMessage, error: onError });
    sent = new Set();
    generation++;
    greeted = false;
    return inst;
  }

  function w(): KernelInstance {
    const inst0 = inst ?? spawn();
    if (!greeted) {
      greeted = true;
      // nové jádro (první start nebo po zrušení výpočtu) dostane jazyk rozhraní dřív než první požadavek
      if (getLang() !== "cs") inst0.post({ id: ++seq, op: "lang", lang: getLang() });
      if (knownSrc.size) {
        inst0.post({ id: ++seq, op: "asmKnow", parts: [...knownSrc].map(([key, source]) => ({ key, source, ...(knownReady.has(key) ? { ready: knownReady.get(key) } : {}) })) });
        setLight(new Set(knownSrc.keys())); // tělesa staré instance zanikla
      }
    }
    return inst0;
  }

  /** začátek načítání dílů sestavy po dávkách – průběh ukazuje celkový čas, ne čas dávky */
  let seriesAt = 0;

  /** součásti velké sestavy, které už běžící jádro má (w28rychlost/doc-parts.ts); balíky jdou jeden po druhém */
  let packed: { to: KernelInstance; key: string; pack: number } | null = null;
  let packNo = 0;
  let packs: Promise<void> = Promise.resolve();
  /** typovaná operace jádra: `call({ op: "build", doc })` → `Promise<BuildResult>` (mapa `KernelResults`) */
  function call<K extends KernelReqOp>(msg: KernelArgs<K> & { op: K }): Promise<KernelResults[K]> {
    const id = ++seq;
    return new Promise<KernelResults[K]>((resolve, rejectRaw) => {
      const op: string = msg.op;
      // HL28-03: každá chyba jádra se zapíše tady – i ta, kterou volající zahodí
      const reject = (e: Error) => {
        if (!(e instanceof CadCancelled) && !(e instanceof CadKernelOffline)) noteKernelFail(op, e);
        rejectRaw(e);
      };
      const offset = (msg as { offset?: number }).offset;
      if (op === "asmParts" && !offset) seriesAt = Date.now();
      const at = op === "asmParts" && offset ? seriesAt || Date.now() : Date.now();
      pending.set(id, { resolve: resolve as (v: unknown) => void, reject, op, at });
      if (op === "asmKnow") for (const p of (msg as unknown as { parts: KnownPart[] }).parts) {
        knownRefs.set(p.key, [...blobRefsIn(p.source)]);
        knownSrc.set(p.key, p.source);
        if (p.ready) knownReady.set(p.key, p.ready);
      }
      const refs = t.sharedBlobs && !knownRefs.size && !hasBackedBlobs() ? new Set<string>() : op === "asmKnow" ? new Set<string>() : keyRefs(msg, blobRefsIn(msg));
      // velká sestava: data, která by jádro muselo dostat najednou, se nevejdou – pravdivá hláška dřív, než dojde paměť
      const need = hasBackedBlobs() ? [...refs].reduce((s, ref) => s + (sent.has(blobIdOf(ref)) ? 0 : (blobSize(ref) ?? 0)), 0) : 0;
      if (need > ONE_CALL_MAX) {
        pending.delete(id);
        reject(new Error(tr("Paměť: tato operace potřebuje v jednom CAD jádře přesná tělesa ze {0} MB dat, vejde se nejvýš {1} MB. Udělejte ji nad podsestavou nebo nad vybranými díly.", Math.round(need / 1048576), ONE_CALL_MAX / 1048576)));
        return;
      }
      let wire: object = msg;
      const send = () => {
        if (!pending.has(id)) return; // mezitím zrušeno
        const wk = w();
        // data importů, která jádro ještě nemá (odkazy mnblob: v dokumentu) – jen poprvé, další stavby posílají jen odkaz
        let blobs: Record<string, Uint8Array> | undefined;
        let bytes = 0;
        if (!t.sharedBlobs)
          for (const ref of refs) {
            const bid = blobIdOf(ref);
            if (sent.has(bid)) continue;
            const b = blobOf(ref);
            if (!b) continue; // chybějící data ohlásí jádro srozumitelnou chybou
            (blobs ??= {})[bid] = b;
            bytes += b.length;
            sent.add(bid);
          }
        if (t.sharedBlobs && hasBackedBlobs()) {
          // jádro ve vlákně CLI čte ze společného úložiště – data se pustí až po jeho odpovědi
          const p = pending.get(id)!;
          const free = () => refs.forEach(releaseBlob);
          pending.set(id, { ...p, resolve: (v) => (free(), p.resolve(v)), reject: (e) => (free(), p.reject(e)) });
        }
        const tp = performance.now();
        wk.post((blobs ? { id, ...wire, blobs } : { id, ...wire }) as unknown as KernelEnvelope);
        for (const ref of blobs ? refs : []) releaseBlob(ref); // data ze souboru už má jádro – v paměti stránky nezůstanou
        // jádro si data po této dávce nenechá – další požadavek na tentýž soubor je pošle znovu
        if ((msg as { drop?: boolean }).drop) for (const ref of refs) sent.delete(blobIdOf(ref));
        const dt = performance.now() - tp;
        if (bytes || dt > 20) perfMark("ui.postMessage", dt, { op, mb: +(bytes / 1048576).toFixed(2) });
      };
      // velká sestava na výkres: součásti napřed po kouscích, aby jejich kopie nezastavila okno (VE28-02)
      const comps = op === "drawing" ? packable((msg as { doc?: CadDoc }).doc) : null;
      const go = !comps ? send : () => {
        packs = packs.then(async () => {
          if (!pending.has(id)) return;
          const to = w();
          const pause = () => breathe(12);
          if (packed?.to !== to || packed.key !== (await partKeys(comps, pause))) {
            packed = null;
            const pack = ++packNo;
            const key = await sendParts(comps, pack, (p) => to.post({ id: 0, op: "docPart", ...p }), pause, () => pending.has(id));
            if (key === null) return;
            packed = { to, key, pack };
          }
          if (!pending.has(id)) return;
          wire = { ...msg, doc: { ...(msg as unknown as { doc: CadDoc }).doc, components: [] }, pack: packed!.pack };
          send();
        }).catch((e) => { pending.delete(id); reject(e as Error); });
      };
      // sestava otevřená z mezipaměti: data dílů se teprve dotahují – požadavek na ně počká
      if (blobsPending(refs)) void ensureBlobs(refs).then(go, (e) => { pending.delete(id); reject(e as Error); });
      else go();
      if (LONG_OPS.has(op) && !lastProgress) emitProgress({ op, phase: "start", index: -1, total: 0, startedAt: at, featureAt: at });
    });
  }

  /**
   * Zruší běžící výpočet: jádro počítá synchronně (WASM), takže jediný spolehlivý způsob je instanci ukončit. Všechny čekající
   * požadavky skončí chybou `CadCancelled`; další požadavek si jádro spustí znovu (mezipaměť stavby tím zaniká).
   * Transport bez zrušení (in-process) vrací false – výpočet přeruší jen hlídač vlákna.
   */
  function cancel(): boolean {
    if (t.cancellable === false || !inst || !pending.size) return false;
    const waiting = [...pending.values()];
    pending.clear();
    inst.terminate();
    inst = null;
    emitProgress(null);
    for (const p of waiting) p.reject(new CadCancelled());
    return true;
  }

  const share = sheetShare();
  return {
    init: () => call({ op: "init" }),
    /** jen spustí vlákno jádra (stáhne si svůj program), OpenCascade až s prvním požadavkem (VE28-11) */
    prepare: (): void => void (inst ?? spawn()),
    /** zruší běžící výpočet (viz `cancel`); vrací false, když nic neběží */
    cancel,
    /** běží v jádře právě nějaký požadavek? */
    busy: () => pending.size > 0,
    /** průběh běžícího výpočtu (null = nic dlouhého neběží) */
    progress: () => lastProgress,
    /** odběr průběhu výpočtu (prvek k z n); `null` = výpočet skončil. Vrací funkci pro odhlášení. */
    onProgress: (fn: (p: CadProgress | null) => void) => {
      progressListeners.add(fn);
      return () => void progressListeners.delete(fn);
    },
    /**
     * Pořadí instance jádra, které platí mezipaměti nad jádrem (`ws.asm`): instance, která běží, nebo ta, která obslouží příští
     * požadavek (1 = první). Po pádu nebo zrušení se zvýší hned – mezipaměti staré instance už neplatí.
     */
    generation: (): number => (inst ? generation : generation + 1),
    /** jazyk hlášek jádra a textů výkresu (cs / en / de) – nastaví se při startu a při přepnutí jazyka */
    setLang: (lang: CadLang) => call({ op: "lang", lang }),
    /** `meshQuality` = Nastavení → Vzhled „Kvalita sítě“ (normální se neposílá) */
    build: (doc: CadDoc, meshQuality?: "draft" | "normal" | "fine", o?: { light?: boolean; later?: boolean }) => call({ op: "build", doc, ...(meshQuality === "draft" || meshQuality === "fine" ? { meshQuality } : {}), ...(o?.light ? { light: true } : {}), ...(o?.later ? { later: true } : {}) }),
    /** přesná kontrola tělesa po stavbě s `later` (MT28-17) */
    finalCheck: (doc: CadDoc, meshQuality?: "draft" | "normal" | "fine") => call({ op: "finalCheck", doc, ...(meshQuality === "draft" || meshQuality === "fine" ? { meshQuality } : {}) }),
    /** stavba bez sítě – jen výsledek prvků (přísný režim po každé operaci měnící geometrii, balík B4) */
    check: (doc: CadDoc) => call({ op: "check", doc }),
    /** sestaví dokument a v jednom kroku vrátí plochy a hrany pro výběr pravidlem (bez závodu s dalšími sestaveními) */
    topology: (doc: CadDoc) => call({ op: "topology", doc }),
    face: (index: number) => call({ op: "face", index }),
    /** geometrie + otisk odkazu nad aktuálním tělesem (pro formuláře a náhledy) */
    refInfo: (doc: CadDoc, ref: Ref) => call({ op: "refInfo", doc, ref }),
    /** odkaz z živého náhledu → entita tělesa před upravovaným prvkem (`doc` oříznutý před prvek) – QA3-B10/B19 */
    refRebase: (doc: CadDoc, ref: Ref, point?: [number, number, number]) => call({ op: "refRebase", doc, ref, point }),
    /** otisky výběru hran/ploch prvku nad tělesem před ním (`doc` oříznutý před prvek) – viz pick-sigs.ts `stampPicks` */
    pickSigs: (doc: CadDoc, feature: Feature) => call({ op: "pickSigs", doc, feature }),
    /** hrany modelu promítnuté do roviny skici (`doc` = stav před skicou) – uchopování a vazby ve skicáři (NA28-01) */
    sketchEdges: (doc: CadDoc, plane: SketchPlane) => call({ op: "sketchEdges", doc, plane }),
    planeDef: (doc: CadDoc, def: PlaneDef) => call({ op: "planeDef", doc, def }),
    /** pomocné osy / body / souřadné systémy k vykreslení */
    datumGfx: (doc: CadDoc) => call({ op: "datumGfx", doc }),
    exportFile: (doc: CadDoc, format: ExportFormat) => call({ op: "export", doc, format }),
    /** exportovaný STEP / BREP znovu načtený jádrem a model: tělesa, objem, obálka (bez sítě – export-verify.ts) */
    exportStats: (doc: CadDoc, bytes: Uint8Array, format: "step" | "brep", full?: boolean, exactMax?: number) => call({ op: "exportStats", doc, bytes, format, ...(full ? { full } : {}), ...(exactMax ? { exactMax } : {}) }),
    /** přesná kontrola platnosti tělesa (BRepCheck přesnou metodou) – `maxFaces` = nad tolik ploch se neprovede */
    validity: (doc: CadDoc, maxFaces?: number) => call({ op: "validity", doc, ...(maxFaces !== undefined ? { maxFaces } : {}) }),
    /** vlna 26 (AU26-11): fakta o tělese dílu pro kontrolu vyrobitelnosti (w26vyroba) */
    dfm: (doc: CadDoc) => call({ op: "dfm", doc }),
    strength: (doc: CadDoc, req: StrengthReq) => call({ op: "strength", doc, req }),
    heat: (doc: CadDoc, req: HeatReq) => call({ op: "heat", doc, req }),
    /** rozvin plechu z ohybů i s otvory zadanými mimo kartu Plech (ext/sheetmetal-flat-kernel.ts) */
    sheetFlat: (doc: CadDoc) => call({ op: "sheetFlat", doc }),
    unroll: (doc: CadDoc, faces: number[], opts?: { t?: number; k?: number; sheet?: [number, number] }) => call({ op: "unroll", doc, faces, ...(opts ? { opts } : {}) }),
    /** vlna 26 (A8): jeden díl velké sestavy (pomocné jádro): míry a / nebo jeho STEP; `null` = díl nemá těleso */
    asmPartJob: (source: ComponentSource, o: { step?: boolean; looks?: Look[]; full?: boolean; exactMax?: number }) => call({ op: "asmPartJob", source, ...o, ...(t.sharedBlobs ? {} : { drop: true }) }),
    /** míry jednoho dílu ze souboru STEP (zpětná kontrola velké sestavy) */
    stepStats: (bytes: Uint8Array, full?: boolean, exactMax?: number) => call({ op: "stepStats", bytes, ...(full ? { full } : {}), ...(exactMax ? { exactMax } : {}) }),
    /** díly sestavy; `offset`/`total` = pořadí dávky v celém načítání (pro průběh „díl k z n“) */
    asmParts: async (parts: { key: string; source: ComponentSource }[], offset = 0, total = parts.length, lod = false, drop = false): Promise<KernelResults["asmParts"]> => {
      const one = (l: typeof parts, at: number) => call({ op: "asmParts", parts: l, offset: at, total, ...(lod ? { lod } : {}), ...(drop && !t.sharedBlobs ? { drop } : {}) });
      if (!t.sharedBlobs || !hasBackedBlobs()) return one(parts, offset);
      const out: KernelResults["asmParts"] = [];
      for (let i = 0; i < parts.length; ) {
        const l: typeof parts = [];
        for (let n = 0; i < parts.length && (!l.length || n < GROUP_BYTES); i++) {
          const refs = [...blobRefsIn(parts[i].source)];
          n += refs.reduce((s, r) => s + (blobSize(r) ?? 0), 0);
          if (refs.length) knownRefs.set(parts[i].key, refs); // vyřazené těleso se postaví znovu – data se k němu dotáhnou
          l.push(parts[i]);
        }
        out.push(...(await one(l, offset + out.length)));
      }
      return out;
    },
    /**
     * Sestava STEP → díly (každý svůj STEP). `null` = soubor není sestava. Data dílů zůstávají v jádře a ukládají se i
     * u klienta (pro uložení .mcad a nové jádro po pádu).
     */
    stepSplit: async (bytes: Uint8Array, fileName: string): Promise<StepSplitResult> => {
      w();
      const gen = generation;
      const res = await call({ op: "stepSplit", bytes, fileName });
      if (res)
        for (const p of res.parts) {
          putBlobAs(p.id, p.bytes);
          if (gen === generation && res.kept !== false) sent.add(p.id);
        }
      return res;
    },
    /**
     * Velký soubor STEP (A5) → díly bez dat, jen úseky původního souboru (volající je zpřístupní `backParts`). `path` = cesta pro jádro ve vlákně CLI; v prohlížeči čte worker přímo z vybraného souboru.
     */
    stepSplitFile: (file: Blob, fileName: string, path?: string): Promise<StepSplitResult> => call({ op: "stepSplit", bytes: new Uint8Array(0), fileName, file: path ?? file }),
    /** odběr pádů jádra (po pádu se spustí nové) – UI zobrazí zprávu (`reason`) a přestaví model; `raw` = původní chyba */
    onRestart: (fn: (reason: string, raw: string) => void) => {
      restartListeners.add(fn);
      return () => void restartListeners.delete(fn);
    },
    asmFace: (key: string, index: number) => call({ op: "asmFace", key, index }),
    /** zdroje dílů postavených v pomocném jádře (paralelní načítání sestavy) – jádro je postaví až při potřebě */
    asmKnow: (parts: KnownPart[]) => {
      const rough = parts.filter((p) => !p.box); // s přesnou obálkou díl není odlehčený – sestava se měří přesně
      if (rough.length) setLight(new Set([...light, ...rough.map((p) => p.key)]));
      return call({ op: "asmKnow", parts });
    },
    /** VE28-08: přesné těleso právě postaveného dílu pro soubor (null = není postavený) */
    partExact: (doc: CadDoc) => call({ op: "partExact", doc }),
    /** díly v odlehčeném režimu (klíče obsahu) – jen síť, bez přesného tělesa v jádře */
    lightParts: (): ReadonlySet<string> => light,
    /** odběr změn odlehčeného režimu; vrací funkci pro odhlášení */
    onLight: (fn: () => void) => {
      lightListeners.add(fn);
      return () => void lightListeners.delete(fn);
    },
    /** ukončí instanci jádra (pomocná jádra po načtení sestavy – uvolní paměť WASM); čekající požadavky skončí zrušením */
    shutdown: () => {
      const waiting = [...pending.values()];
      pending.clear();
      inst?.terminate();
      inst = null;
      for (const p of waiting) p.reject(new CadCancelled());
    },
    /**
     * Vymění nečinné jádro za nové: paměť WASM jen roste, po velké sestavě by jádro drželo stovky MB až do zavření okna. Zdroje
     * dílů zná klient, přesné těleso si nové jádro postaví samo. Když jádro něco počítá, nestane se nic (false).
     */
    recycle: (): boolean => {
      if (t.cancellable === false || !inst || pending.size) return false;
      inst.terminate();
      inst = null;
      return true;
    },
    interference: (doc: CadDoc, opts?: ClashOpts) => call({ op: "interference", doc, ...(opts ? { opts } : {}) }),
    /** přesná obálka sestavy z těles listových dílů v jejich umístění (OCCT, ne síť) – řádek „Sestava: … obálka“ ve stavu */
    asmEnvelope: (doc: CadDoc) => call({ op: "asmEnvelope", doc }),
    /** zařazení dvojic kolizí (šroub v závitu / pod hlavou / skutečná / nevyhodnotitelná) – clash-class.ts, clash-detail.ts */
    clashDetail: (doc: CadDoc, pairs: ClashPair[]) => call({ op: "clashDetail", doc, pairs }),
    /** příčina kolize a ověřená rada (ZV28-05 – w28vazba/kolize-op.ts); `known` = všechny dvojice, které se teď protínají */
    clashAdvice: (doc: CadDoc, pairs: ClashPair[], known: ClashPair[], ms?: number) => call({ op: "clashAdvice", doc, pairs, known, ...(ms ? { ms } : {}) }),
    /** vůle mezi komponentami a spojitá kontrola úseku pohybu (vlna 22, bod 6 – clearance-kernel.ts) */
    clearance: (req: ClrReq) => call({ op: "clearance", req }),
    /** procesní vrstva pohybové studie: střih / otisk jako booleovské odebrání (vlna 22, bod 4 – process-kernel.ts) */
    process: (req: ProcReq) => call({ op: "process", req }),
    /** porovnání dílu s referenčním modelem (STEP / BREP / STL): objemy, rozdílová tělesa, mapa odchylek – viz compare.ts */
    compare: (doc: CadDoc, file: ReferenceFile, opts?: CompareOptions) => call({ op: "compare", doc, file, opts }),
    mateFace: (key: string, index: number) => askMateFace(key, index, undefined, () => call({ op: "mateFace", key, index })),
    /** hrana / vrchol dílu nebo jemná síť plochy („mesh“) pro pokročilé vazby sestavy */
    mateEnt: (key: string, index: number, ent: "edge" | "vertex" | "mesh") => (ent === "mesh" ? call({ op: "mateEnt", key, index, ent }) : askMateFace(key, index, ent, () => call({ op: "mateEnt", key, index, ent }))),
    cylFace: (key: string, radius: number) => call({ op: "cylFace", key, radius }),
    inspect: (src: ShapeSrc, ref: EntRef, density?: number | null) => call({ op: "inspect", src, ref, density }),
    /** filtr výběru Prvek: prvek historie, který vytvořil plochu `index` dílu, a všechny jeho plochy */
    faceOwner: (doc: CadDoc, index: number, point?: Vec3) => call({ op: "faceOwner", doc, index, point }),
    measureEnt: (a: { src: ShapeSrc; ref: EntRef }, b: { src: ShapeSrc; ref: EntRef } | null) => call({ op: "measureEnt", a, b }),
    /** měření pro příkaz „měřit“ / window.mcad.measure (measure.ts): `doc` = díl, který se postaví a změří; `sources` = díly komponent sestavy */
    measure: (q: MeasureQuery, o: { doc?: CadDoc; density?: number | null; sources?: { key: string; source: ComponentSource }[] } = {}) => call({ op: "measure", q, ...o }),
    drawing: (doc: CadDoc, meta0: DrawingMeta, opts?: Partial<DrawingOptions>) => {
      const meta = withTitleRight(meta0);
      return share(doc, meta, opts, () => call({ op: "drawing", doc, meta, opts }).then(async (d) => lazyFiles(d.pack ? await (await import("./w28rychlost/big-pack")).unpackSheet(d) : d) as Promise<typeof d>));
    },
    /** plochy třídy A: návaznost hran, hřebeny křivosti, řídicí body plochy (surf-query.ts); `doc` = postavit nejdřív tento díl */
    surfA: (q: SurfQuery, doc?: CadDoc) => call({ op: "surfA", q, doc }),
  };
}
