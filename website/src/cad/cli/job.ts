/**
 * Vlákno běhu `mcad` (CAD-HEADLESS-NAVRH.md kap. 2.2, 3.1): parser, engine i jádro běží tady, ve `worker_threads`.
 * Hlavní vlákno je jen hlídač (`watchdog.ts`) – časový limit, paměť, Ctrl+C a pád řeší `terminate()` zvenku, protože
 * volání OCCT jsou synchronní a ve vlákně běhu by žádný časovač nedoběhl.
 *
 * Vlákno po každé operaci posílá průběžný stav (řádek, nové záznamy, nové soubory, paměť WASM + RSS), aby hlídač po
 * `terminate()` složil protokol z posledního známého stavu a doplnil ✗ `run.timeout` / `run.memory` na řádek rozpracované
 * operace. Jazyk (`setLang`) je modulový stav, tedy na vlákno – souběžné úlohy `mcad serve` s různým jazykem se nemíchají.
 *
 * Jádro je in-process (balík B1): klient `makeKernelClient` (kernel-client.ts, stejný jako v prohlížeči) nad transportem
 * `inProcessTransport` (kernel-inprocess.ts → `handleKernel` z kernel-ops.ts) ve stejném vlákně. Pád WASM = konec vlákna (kód 4):
 * nová instance OCCT se ve vlákně nespouští (`restart: false`). WASM jádra hledá hostitel (`main.ts` `wasmFile`) a cestu
 * předá v `JobInit.wasm` → `locateFile` (soubor může mít obsahový hash v názvu nebo ležet jinde – `MCAD_WASM`).
 * Smyčka běhu skriptu je engine (balík B2): `engineRun` otevře `--open` dokumenty (FileSource, STEP přes jádro) a pak
 * `runInto` z engine/run.ts – tatáž smyčka a tytéž obsluhy operací (`engine/ops/*`) jako `runAgentText` v aplikaci.
 * Písma a sdílení dává engine hostitel (`setHostAssets`), Node shim zůstává jen jako záloha. Výstupy `--formats` zapisuje
 * `engine/files.ts` (`writeDocFormat`: STEP s kontrolou znovunačtením, jedno PDF všech listů včetně výkresů dílů
 * z komponent sestavy, .mcad), odkaz `--share` `engine/share-out.ts` (stejná pravidla jako text `sdílet`).
 */
import { drawStepText } from "../w27velky/progress";
import { progressLabel } from "../w28vazba/label";
import { pairStoreIn } from "../w26pohyb/pair-store";
import { freeMemoryMB } from "../w26pohyb/mem-start";
import { KERNEL_ID } from "../w25step19/exact-cache";
import { journalIn, type Journal } from "../w27hlaseni31/journal";
import { partStoreIn, type PartStore } from "../w28rychlost/part-store";
import { memoryFailure } from "../w25step19/kernel-memory";
import { renewal } from "../w27hlaseni31/kernel-renew";
import { MotionEstimate } from "../w27hlaseni31/motion-resume";
import { MotionLog, motionStateText, refineName } from "../w27hlaseni31/motion-state";
import type { StatsStore } from "../w27hlaseni31/part-stats";
import type { KernelShapeStats } from "../export-verify";
import { attachAgentState } from "../engine/agent-state";
import { withUserNames } from "../w28hlaseni/user-names";
import fs from "node:fs";
import path from "node:path";
import { isMainThread, parentPort, workerData } from "node:worker_threads";
import { parseAgentText, AGENT_COMMANDS, type AgentOp } from "../agent";
import type { PdfFonts } from "../pdf";
import { AGENT_GUIDE } from "../agent-guide";
import { calcOnly } from "../w28agenti/calc-ops";
import { docHasContent } from "../draft/doc";
import { exportDrawing } from "../drawing-export";
import type { DrawingCompute } from "../drawing-agent";
import { setLang, tr, type CadLang } from "../i18n";
import { emptyDoc, type CadDoc, type Feature } from "../types";
import { loadsModel, modelTail } from "../engine/accept";
import { CODE_RE, codeEntry } from "../engine/codes";
import { memoryFileSink, memoryFileSource, MissingInputError, OutPathError, safeFileName, type EngineHost, type FileSink, type MemoryFiles, type OutWrite } from "../engine/host";
import { liveAttach, type LiveRunRequest } from "./live-run";
import { liveBoxAttach, type LiveBoxRequest, type LiveBoxRun } from "../w26gui/live-box";
import { MemoryWorkspace, loadWorkspace } from "../engine/memory-workspace";
import { readDocument } from "../engine/open-file";
import { ReportBuilder } from "../engine/protocol";
import { opLabel, runInto } from "../engine/run";
import { docSummaries, pickMain, summarize, workspaceDocs, type DocItem } from "../engine/run-summary";
import { verifyKeyOf } from "../engine/verify";
import { hostAssets, setHostAssets } from "../host-assets";
import { allowed, gatedHost, refreshGate, RestrictedError, setGate } from "../w28omezeni/gate";
import { selfStoreBase } from "../share";
import { asmDocNotes, hasDrawings, sheetCacheScope, writeDocFormat } from "../engine/files";
import { drawingMemoScope, sameSheetFinding } from "../engine/sheet-eval";
import { shareInfo, shareWithPolicy } from "../engine/share-out";
import { shareContent, shareLinkKv } from "../engine/share-content";
import type { DocSummary, Entry, OutFile, RunReport, ShareInfo } from "../engine/protocol-types";
import type { Workspace } from "../engine/workspace";
import { inputRevOf, type RunStamp } from "../engine/run-queue";
import type { Formats, OutFormat, ShareView, StrictOpt } from "./args";
import { CliFileSink, CliFileSource } from "./file-sink";
import { editedOutputs } from "../w27rucne/edited-outputs";
import { outScanOf } from "../w25hook2/out-ledger";
import { carryFrom } from "../w28hlaseni/carried";
import { unsentFrom } from "../w28hlaseni/unsent-dir";
import { proveForOutputs, runAliasSink, writtenThisRun } from "./out-dedupe";
import { modelRev } from "../engine/result-key";
import { interimFormats } from "./interim-outputs";
import { sessionAfterRun } from "./session-atomic";
import { snapshotSession, snapshotter } from "../w25cli16/run-snapshot";
import { scriptLines, strictStopper } from "./watchdog";
import { installNodeShims, installWasmGrowHook, memorySample, publishWasmHeap, type InstalledShims, wasmHeapMB } from "./node-shims";
import { withAsmWorkers } from "../w26vykon/asm-jobs";
import { cliWorkers } from "./part-worker";
import { makeKernelClient, type KernelClient } from "../kernel-client";
import { inProcessTransport, type InProcessTransport } from "../kernel-inprocess";
import { installSentLinks } from "../w28omezeni/sent-cli";
import { installCloud, withCloud, type CloudInit } from "../w26cloud/cli";
import { fsLiteCache, fsSource, withLiteCache } from "../w26vykon/lite-fs";
import { memRelief, type MemRelief } from "../w25gui18/mem-relief";
import { quiet } from "../w28hlaseni/quiet"; // kolo 18 gui (bod 4): špička paměti CLI

export { strictStopper, opLabel };
// souhrny dokumentů (řádky D) jsou od vlny E v enginu – sdílí je prohlížeč (engine/run-summary.ts)
export { pickMain, summarize, workspaceDocs, type DocItem };

/* ───────────────────────── zprávy hlídač ↔ vlákno ───────────────────────── */

/** značka vlákna běhu ve `workerData` (hlavní vlákno ji má jako literál typu `JobInit["mcad"]`) */
export type Mem = { heapMB: number; jsMB: number; rssMB: number };

/** `workerData` vlákna běhu */
export type JobInit = {
  mcad: "mcad-job";
  lang: CadLang;
  version: string;
  /** základ sdílení (location.origin) */
  origin?: string;
  fontsDir: string | null;
  /** WASM jádra (`replicad_single.wasm`, i s hashem v názvu) od hostitele → `locateFile`; bez něj hledá emscripten vedle svazku */
  wasm?: string;
  shareStore?: string;
  /** vlna 26 (A1): složka mezipaměti teselací dílů sestav */
  cacheDir?: string;
  /** vlna 26 (C1): cloudová mezipaměť povolená přepínačem --cloud */
  cloud?: CloudInit;
  /** vlna 26 (A8): svazek pro pomocná vlákna s dalšími CAD jádry a limit `--max-mem`, do kterého se mají vejít */
  entry?: string;
  maxMemMB?: number;
  /** jen testy (`MCAD_TEST_FAULT`): throw | exit | fatal | busy:<ms> | grow:<MB> | pohyb:<poloha> (jádru dojde paměť) */
  fault?: string;
  /**
   * sdílená paměť s hlídačem: [0] = velikost haldy WASM v MB, zapisuje ji háček `WebAssembly.Memory.prototype.grow`
   * (emscripten zvětšuje haldu z JS i uprostřed dlouhého volání jádra) – hlídač ji čte bez čekání na konec operace
   */
  memSab?: SharedArrayBuffer;
};

export type JobInputs = { kind: "dirs"; roots: string[]; explicit: string[] } | { kind: "memory"; files: Record<string, Uint8Array> };
export type JobOut = { kind: "dir"; dir: string } | { kind: "memory" };

/** jeden běh skriptu (CLI `run`, HTTP `POST /run`) */
export type JobRequest = {
  /** pevný konec běhu (ms od epochy) – doplní hlídač */
  until?: number;
  /** ověření výstupu: počítat vše znovu, nic z dřívějších běhů (vlna 27) */
  recompute?: boolean;
  script: string;
  lang: CadLang;
  strict: StrictOpt;
  open: string[];
  formats: Formats;
  doc?: string;
  allDocs: boolean;
  noOutputOnError: boolean;
  share: false | { view: ShareView; days: number };
  inputs: JobInputs;
  out: JobOut;
  /** relace k obnovení (`--resume`, obnova relace `serve` v novém vlákně) */
  resume?: Uint8Array | null;
  /** vlna 26 N20-06: pokračování od chyby – celý text skriptu a bod, ze kterého se pokračuje (`resume` = jeho relace) */
  cont?: { text: string; line: number; next: number };
  /** vrátit relaci (`ws.save()`) po běhu */
  saveSession: boolean;
  /** relace po běhu žije dál v paměti vlákna (mcad mcp, mcad serve) */
  lives?: boolean;
  /** prázdný skript není chyba (pokračování relace: `--resume`, HTTP `session`) */
  allowEmpty?: boolean;
  /** id běhu (vlna 22, bod 12): `mcad run` = `r1`, `mcad serve` = id úlohy `j<n>` – `RunReport.run.id`, Σ `run=` */
  runId?: string;
  /** kolo 18 (obejit, OB18-05): zakázka ze značky pracovní složky (`host.agentJob`) */
  agentJob?: string;
  /** L5: běh jako pojmenovaný účastník živé relace (`--live`, `--live-name`, `--live-tab` – cli/live-run.ts) */
  live?: LiveRunRequest;
  /** vlna 26 (M26-01): běh sledovaný relací složky `.mcad-live` (w26gui/live-box.ts) */
  liveBox?: LiveBoxRequest;
  /** vlna 25 kolo 8 (jobfix): MCP `run` – v aktivní zakázce výstupy jako `mcad run --formats auto` (w25jobfix/mcp-job.ts) */
  jobOutputs?: boolean;
  /** vlna 25 kolo 8 (jobfix): závěr běhu zapíše PDF / STEP / .mcad pod názvem platným ve složce z dřívějšího běhu (MCP `export`) */
  aliasPrior?: boolean;
};

export type ToJob = { t: "run"; id: number; req: JobRequest } | { t: "selftest"; id: number } | { t: "close" };

export type DoneFile = { file: OutFile; data?: Uint8Array; mime?: string };
export type FromJob =
  | { t: "ready"; ms: number; mem: Mem }
  | { t: "op-start"; id: number; line: number | null; op: string }
  | { t: "op-end"; id: number; line: number | null; op: string; ms: number; entries: Entry[]; files: OutFile[]; mem: Mem }
  | { t: "progress"; id: number; op: string; index?: number; total?: number; name?: string; phase?: string; /** věta pro člověka i bez --progress (vlna 27: odhad dlouhého pohybu) */ note?: string }
  /** identita běhu (id + revize vstupu) – hlídač ji dá i do protokolu přerušeného běhu */
  | { t: "run"; id: number; run: RunStamp }
  | { t: "done"; id: number; report: RunReport; files: DoneFile[]; session?: Uint8Array; mem: Mem }
  /** kolo 16 (CLI16-03): snímek relace po dokončeném řádku – při zásahu hlídače ho CLI uloží (w25cli16/run-snapshot.ts) */
  | { t: "snap"; id: number; line: number; session: Uint8Array; doc: CadDoc }
  | { t: "failed"; id: number; error: string }
  | { t: "selftest"; id: number; result: SelftestResult }
  | { t: "fatal"; error: string };

/* ───────────────────────── smyčka běhu (fáze A) ───────────────────────── */

/** háčky průběhu – hlídač z nich zná rozpracovanou operaci a poslední stav */
export type RunHooks = {
  opStart(line: number | null, op: string): void;
  /** `cur` = rozpracovaný dokument běhu a jeho záložka (engine/run.ts) – živá relace `--live` */
  opEnd(line: number | null, op: string, ms: number, cur?: { doc: CadDoc; tab: string | null }): void;
};
export type JobRunOptions = { strict: StrictOpt; open: string[]; allowEmpty?: boolean };
/** podpis smyčky běhu CLI / HTTP (`engineRun` = `--open` + engine `runInto`) */
export type JobRunner = (ws: Workspace, text: string, host: EngineHost, rb: ReportBuilder, o: JobRunOptions, hooks: RunHooks) => Promise<void>;

/**
 * přísný režim: první ⚠/✗ mezi záznamy `entries` zastaví běh (STOP); vrací true, když se běh zastavil. Po skriptu
 * rozhoduje stav přísného režimu na řádku záznamu (`rb.strictMode.hit` – úseky `přísně` / `přísně vyp`, předpony výjimek;
 * záznam bez řádku = stav na konci skriptu), stejně jako smyčka enginu v prohlížeči; před skriptem (`--open`) volba běhu.
 */
function strictStop(rb: ReportBuilder, entries: readonly Entry[], strict: StrictOpt, line: number | null = null): boolean {
  if (rb.stopped) return true;
  const s = rb.strictMode ? rb.strictMode.hit(entries, line) : strictStopper(entries, strict);
  if (!s) return false;
  rb.stop(s.line ?? line, s.code ?? "msg.error");
  return true;
}

/** chybová hláška výjimky pro protokol */
export const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * Smyčka běhu CLI / HTTP: otevře `--open` dokumenty přes FileSource (.mcad/.json; STEP – sestava rozdělená jádrem
 * hostitele –, BREP, STL, DWG a DXF jako 2D výkres přes `readDocument`), pak provede skript enginem (`runInto`, engine/run.ts) – tatáž smyčka
 * a tytéž obsluhy jako `runAgentText` v aplikaci. Přísný režim: chyba rozboru zastaví běh před provedením, jinak první
 * ⚠/✗ operace (kromě výjimek) zastaví (STOP).
 */
export const engineRun: JobRunner = async (ws, text, host, rb, o, hooks) => {
  /** dokumenty `--open`: engine je ověří stavbou jako JSON na řádku skriptu (✗/⚠ prvků, i když skript přejde jinam) */
  const preloaded: { key: string; doc: CadDoc }[] = [];
  for (const name of o.open) {
    hooks.opStart(null, "open");
    const t0 = Date.now();
    const before = rb.entries.length;
    try {
      const f = await readDocument(host, name);
      await ws.openInTab(f.doc);
      preloaded.push({ key: verifyKeyOf(ws.docKey(), f.doc), doc: ws.present() });
      // dokument s prvky se teprve postaví: otevření je přijetí (ℹ op.accepted), výsledek dá ověřovací stavba enginu
      if (loadsModel(f.doc)) rb.code("op.accepted", { text: `${tr("otevřeno „{0}“", f.file)} – ${modelTail()}`, doc: f.doc.name });
      else rb.ok(null, tr("otevřeno „{0}“", f.file), f.doc.name);
      if (f.note) rb.code("msg.note", { text: f.note, doc: f.doc.name });
      // --open = soubor z disku (vlna 23, D1 – readDocument: text „loaded“): porušení pravidel textu výkresu = ⚠ drawing.notes-loaded (L-)
      for (const x of (await import("../drawing-agent")).ingestFindings(f.doc)) rb.code(x.code, { args: x.args, ...(x.text ? { text: x.text } : {}), doc: f.doc.name });
    } catch (e) {
      if (e instanceof MissingInputError) rb.code("file.missing", { text: e.message });
      else rb.code("op.failed", { args: [errText(e)] });
    }
    hooks.opEnd(null, "open", Date.now() - t0);
    // přísný režim: chybějící / neplatný `--open` zastaví běh dřív, než se provede skript (kap. 5.3)
    if (strictStop(rb, rb.entries.slice(before), o.strict)) return;
  }
  if (!text.trim() && !preloaded.length) {
    ws.beginRun?.();
    if (!o.open.length && !o.allowEmpty) rb.code("parse.error", { args: [tr("Prázdný vstup.")] });
    return;
  }
  // kolo 11 (msg3, Z5): tentýž skript podruhé na `--open` dokument by tiše zdvojil prvky – nic neprovést, ✗ s návodem
  if (preloaded.length && text.trim() && (await import("../w25msg3/repeat-run")).refuseRepeat(preloaded, text, rb)) return;
  // přísný režim (volba i řádky `přísně` ve skriptu) zastavuje smyčka enginu sama (engine/strict.ts) – i v prohlížeči;
  // samotné `--open` bez skriptu = prázdný skript: otevřené dokumenty se i tak ověří stavbou
  await runInto(ws, text, host, rb, {
    autoJournal: true,
    strict: o.strict,
    preloaded,
    hooks: {
      opStart: (line, op) => hooks.opStart(line, op),
      opEnd: (line, op, ms, cur) => hooks.opEnd(line, op, ms, cur),
    },
  });
};

/* ───────────────────────── dokumenty, výstupy, sdílení ───────────────────────── */

/**
 * formáty k zápisu pro dokument (rozhodnutí 15.7): `auto` = STEP dílu/sestavy + .mcad + jedno PDF všech listů, má-li
 * výkres dokument nebo díl v jeho komponentách (engine/files.ts `hasDrawings`)
 */
export function formatsFor(d: CadDoc, f: Formats): OutFormat[] {
  if (f === "none") return [];
  if (f !== "auto") return f;
  if (d.kind === "draft") return ["mcad"];
  return ["step", "mcad", ...(hasDrawings(d) ? (["pdf"] as const) : [])];
}

const b64 = (s: string) => new Uint8Array(Buffer.from(s, "base64"));


export type OutputPolicy = { /** skript jen počítá (obvod, let…) – prázdný dokument pak není chyba */ calcOnly?: () => boolean; formats: Formats; allDocs: boolean; doc?: string; noOutputOnError: boolean; share: JobRequest["share"]; strict?: StrictOpt; /** soubory zapsané skriptem tohoto běhu (out-dedupe.ts) */ written?: () => readonly OutFile[]; /** vlna 25 kolo 8: platné výstupy dřívějších běhů (jednotný název) */ prior?: () => readonly { name: string; doc: string; format: string }[] };

/**
 * Zápis výstupů přísného běhu nanečisto (kap. 3.1, 5.3): soubory se drží v paměti, dokud všechny výstupy nevzniknou bez
 * ⚠/✗ – teprve pak se zapíší (`flush`); jinak STOP a nezapíše se nic (`--formats` ani odkaz). Název se ověří hned
 * (`safeFileName` → `OutPathError` = ✗ `out.path` u formátu), jedinečnost a SHA-256 až při zápisu.
 */
export class StagingSink implements FileSink {
  private readonly staged: { req: OutWrite; file: OutFile }[] = [];
  constructor(private readonly target: FileSink) {}
  get size(): number {
    return this.staged.length;
  }
  async write(f: OutWrite): Promise<OutFile> {
    const file: OutFile = { name: safeFileName(f.name), format: f.format, bytes: f.data.length, sha256: "", doc: f.doc };
    this.staged.push({ req: f, file });
    return file;
  }
  /** zapíše všechny odložené soubory do cíle; údaje doplněné k souboru po zápisu nanečisto (`sheets`) se přenesou */
  async flush(onError: (e: unknown, f: OutWrite) => void): Promise<void> {
    for (const { req, file } of this.staged.splice(0)) {
      try {
        const real = await this.target.write(req);
        for (const [k, v] of Object.entries(file)) if (!(k in real)) (real as Record<string, unknown>)[k] = v;
      } catch (e) {
        onError(e, req);
      }
    }
  }
  discard(): void {
    this.staged.length = 0;
  }
}

/** formáty a odkaz, které se pro prázdný dokument nezapíšou (pro ⚠/✗ `out.empty`) */
function emptyWanted(d: CadDoc, p: OutputPolicy, isMain: boolean): { what: string[]; explicit: boolean } {
  const fmts = formatsFor(d, p.formats);
  const what = fmts.map((f) => (f === "mcad" ? ".mcad" : f.toUpperCase()));
  if (p.share && isMain) what.push(tr("odkaz"));
  return { what, explicit: (Array.isArray(p.formats) && fmts.length > 0) || (!!p.share && isMain) };
}

/**
 * Závěr běhu (kap. 3.1): souhrny dokumentů (D), výstupy `--formats` a odkaz `--share`.
 * * prázdný dokument nic nezapíše, ale nikdy tiše: ⚠ `out.empty` (`--formats auto`), ✗ (výslovné formáty nebo `--share`),
 *   ℹ u dalších dokumentů `--all-docs`;
 * * přísný běh: první ⚠/✗ ze závěrečné stavby, z prázdného dokumentu, z výstupů nebo odkazu = STOP; výstupy se zapisují
 *   nanečisto (`StagingSink`) a na disk / do paměti relace jdou, jen když nic nezastavilo;
 * * přísný běh zastavený (STOP) → žádné výstupy `--formats` ani odkaz (soubory, které skript uložil sám, zůstávají);
 * * `--no-output-on-error` a jsou ✗ → žádné výstupy;
 * * jinak se zapíší soubory dokumentů, jejichž závěrečná stavba prošla; jsou-li v běhu ✗, každý soubor má `run=fail`.
 */
export async function finishRun(ws: Workspace, host: EngineHost, rb: ReportBuilder, p: OutputPolicy, hooks: RunHooks): Promise<{ docs: DocSummary[]; share?: ShareInfo }> {
  // přísný režim podle stavu na konci skriptu (volba běhu + řádky `přísně` / `přísně vyp`)
  const strict = rb.strictMode ? rb.strictMode.opt : (p.strict ?? false);
  const { items, activeId } = await workspaceDocs(ws);
  const main = pickMain(items, activeId, p.doc);
  // všechny dosavadní záznamy: ⚠/✗ v přísném úseku, které smyčka nezastavila, zastaví běh dřív, než se cokoli zapíše
  // (rozhodnutí 15.2 – STOP = žádné výstupy); záznamy závěru bez řádku posoudí stav přísného režimu na konci skriptu
  if (main === "missing") rb.code("op.failed", { args: [tr("dokument „{0}“ (--doc) není otevřený – otevřené: {1}", p.doc, items.map((x) => x.doc.name).join(", ") || "—")] });
  const mainItem = main === "missing" ? null : main;
  // vlna 25 kolo 4: mezikrok aktivní zakázky (běh bez `předat`) – z `--formats auto` jen .mcad (cli/interim-outputs.ts)
  const im = interimFormats(mainItem && docHasContent(mainItem.doc) ? mainItem.doc : null, p.formats, rb.entries);
  if (im.interim) {
    p = { ...p, formats: im.formats };
    rb.code("out.job-interim", { doc: mainItem!.doc.name });
  }
  // vlna 25 kolo 7 (qr): předání BLOKOVÁNO = žádné STEP / PDF ze závěru běhu, jen .mcad (w25g/blocked-outputs.ts)
  const bo = (await import("../w25g/blocked-outputs")).blockedFormats(mainItem && docHasContent(mainItem.doc) ? mainItem.doc : null, p.formats, rb.entries);
  if (bo.blocked) {
    p = { ...p, formats: bo.formats };
    rb.code("out.handover-blocked", { doc: mainItem!.doc.name });
  }
  const wanted = p.allDocs ? items : mainItem ? [mainItem] : [];
  const targets = wanted.filter((x) => docHasContent(x.doc));
  const targetIds = new Set(targets.map((x) => x.id));
  hooks.opStart(null, "build");
  const t0 = Date.now();
  // řádky D: hlavní dokument, --all-docs a každý dokument, který běh založil nebo změnil (engine/run-summary.ts)
  const { docs, built, sketchOnly } = await docSummaries(ws, host.kernel, rb, items, mainItem, targetIds);
  // vyžádané výstupy prázdného dokumentu: nikdy tiše (zpráva agenta, bod 3 „tiše zahodí prázdnou sestavu“)
  if (!rb.stopped)
    for (const it of wanted) {
      if (docHasContent(it.doc)) continue;
      if (p.calcOnly?.() && !Array.isArray(p.formats) && !p.share) continue; // samotný výpočet (obvod, let…) díl nemá a mít nemá (AG28-10)
      const isMain = it.id === mainItem?.id;
      const w = emptyWanted(it.doc, p, isMain);
      if (!w.what.length) continue;
      rb.code("out.empty", { doc: it.doc.name, args: [w.what.join(", ")], level: !isMain ? "note" : w.explicit ? "error" : "warn" });
    }
  // RPL-SK_01 / REG4-1-3 (kolo 6): díl jen se skicami – .mcad se zapíše, objemové výstupy ne a nikdy tiše (jako out.empty:
  // ⚠ při --formats auto, ✗ při výslovných formátech, ℹ u dalších dokumentů)
  if (!rb.stopped)
    for (const it of wanted) {
      if (!sketchOnly.has(it.id)) continue;
      const isMain = it.id === mainItem?.id;
      const solidFmts = formatsFor(it.doc, p.formats).filter((f) => f !== "mcad");
      if (!solidFmts.length) continue;
      rb.code("out.no-body", { doc: it.doc.name, args: [solidFmts.map((f) => f.toUpperCase()).join(", ")], level: !isMain ? "note" : Array.isArray(p.formats) ? "error" : "warn" });
    }
  hooks.opEnd(null, "build", Date.now() - t0);
  if (strictStop(rb, rb.entries, strict)) return { docs };
  if (p.noOutputOnError && rb.count("error") > 0) return { docs };
  const staging = strict ? new StagingSink(host.files) : null;
  const outFiles: FileSink = staging ?? host.files;
  // závěr zapíše PDF / STEP / .mcad pod názvem, který běh už použil – jeden soubor, ne druhá kopie (out-dedupe.ts)
  const outHost: EngineHost = { ...host, files: p.written ? runAliasSink(outFiles, p.written, p.prior) : outFiles };
  const beforeOut = rb.entries.length;
  for (const it of targets) {
    if (!built.get(it.id) && !sketchOnly.has(it.id)) {
      // kolo 16 (CLI16-08): nepostavený model – výstupy se nezapíší, ale nikdy tiše
      const fmts = formatsFor(it.doc, p.formats);
      if (fmts.length) rb.code("out.not-built", { doc: it.doc.name, args: [fmts.map((f) => (f === "mcad" ? ".mcad" : f.toUpperCase())).join(", ")], ...(it.id === mainItem?.id ? {} : { level: "note" as const }) });
      continue;
    }
    // štítek původu výstupů závěru = přehrání deníku jako u `export step` ve skriptu (out-dedupe.ts `proveForOutputs`)
    // AU28-10: samotný .mcad štítek nenese (nese celý deník) – sestava kvůli mezikroku zakázky nepřehrává historii všech dílů;
    // doloží se před STEP / PDF / odkazem, `předat` nebo `zakázka ověřit`, do té doby je v J `origin=undetermined`
    const fmts = formatsFor(it.doc, p.formats);
    if (fmts.some((f) => f !== "mcad") || (fmts.length && it.doc.kind !== "assembly")) await proveForOutputs(host, ws, it.doc);
    for (const fmt of formatsFor(it.doc, p.formats).filter((f) => (!sketchOnly.has(it.id) || f === "mcad") && !(p.written && writtenThisRun(p.written(), it.doc, f)))) {
      // vlna 26 AU26-09: --all-docs --formats csv = kusovníky sestav; díl kusovník nemá a sadu kvůli tomu neshodí
      if (fmt === "csv" && it.doc.kind !== "assembly" && targets.some((x) => x.doc.kind === "assembly")) {
        rb.add(codeEntry("msg.note", { doc: it.doc.name, text: tr("CSV: „{0}“ není sestava, kusovník nemá – vynecháno (kusovníky sestav sady se zapisují)", it.doc.name) }));
        continue;
      }
      const t1 = Date.now();
      hooks.opStart(null, `out:${fmt}`);
      try {
        // STEP s kontrolou znovunačtením, PDF všech listů (i výkresy dílů z komponent) s kusovníkem, balónky a hmotností;
        // varování listu, které běh už ohlásil (vyhodnocení listu na řádku bloku – engine/drawing-track.ts), se neopakuje
        await writeDocFormat(outHost, ws, it.doc, fmt, (n) => {
          const e = codeEntry(n.code, { doc: it.doc.name, ...(n.args ? { args: n.args } : {}), ...(n.text ? { text: n.text } : {}), ...(n.level ? { level: n.level } : {}), ...(n.data !== undefined ? { data: n.data } : {}) });
          // týž nález listu i s upřesněným důvodem (řez mimo těleso z řádku příkazu: „… : List 1 – rovina řezu Y = …“) – 22i kolo 6
          if (!rb.entries.some((x) => sameSheetFinding(x, e))) rb.add(e);
          // přísný běh: platnost souboru STEP bez meze ploch (22c kolo 7 – dřív jen výslovný `export step`)
        }, { strict: !!strict });
      } catch (e) {
        if (e instanceof OutPathError) rb.code("out.path", { doc: it.doc.name, args: [e.fileName] });
        // chybějící písma PDF / textu modelu (hostitel bez složky fonts) – ✗ host.fonts, ne obecná chyba (5.2 č. 36)
        else if (/Písmo se nenačetlo|font|fonts\//i.test(errText(e))) rb.code("host.fonts", { doc: it.doc.name });
        else if (e instanceof RestrictedError) rb.code("share.restricted", { doc: it.doc.name, args: [e.message] });
        else rb.code("op.failed", { doc: it.doc.name, args: [`${fmt}: ${errText(e)}`] });
      }
      hooks.opEnd(null, `out:${fmt}`, Date.now() - t1);
    }
    // sestava: úplnost výrobní dokumentace i bez výkresového výstupu (vlna 22, bod 19 – vyráběné bez výkresu / čísla)
    if (formatsFor(it.doc, p.formats).length)
      for (const n of asmDocNotes(it.doc, (x, w) => ws.findPart(x, w))) {
        // bez výkresového výstupu jen ℹ (přísný běh kvůli tomu nezastaví); výkres / kusovník ji hlásí jako ⚠ (writeDocFormat)
        const e = codeEntry(n.code, { doc: it.doc.name, ...(n.args ? { args: n.args } : {}), level: "note" });
        if (!rb.entries.some((x) => x.code === e.code && x.doc === e.doc && x.text === e.text)) rb.add(e);
      }
  }
  if (strictStop(rb, rb.entries.slice(beforeOut), strict)) {
    staging?.discard();
    return { docs };
  }
  let share: ShareInfo | undefined;
  if (p.share && mainItem && docHasContent(mainItem.doc)) {
    const t1 = Date.now();
    const beforeShare = rb.entries.length;
    hooks.opStart(null, "share");
    try {
      // krátký odkaz přes úložiště; odmítnutí → ✗ share.rejected + ⚠ share.fallback-link s dlouhým odkazem (kap. 3.4)
      const doc = mainItem.doc.name;
      const res = await shareWithPolicy(mainItem.doc, { days: p.share.days, view: p.share.view, want: "auto" }, (n) => rb.code(n.code, { doc, ...(n.args ? { args: n.args } : {}), ...(n.text ? { text: n.text } : {}) }));
      if (res) {
        // obsah odkazu a výpis `= L- link …` jako u textového `sdílet` (vlna 22, bod 16)
        const content = shareContent(mainItem.doc);
        share = { ...shareInfo({ ...res, ...(res.note ? { note: res.note } : {}) }), line: null, view: p.share.view, password: res.password, content };
        rb.measure(null, "link", shareLinkKv(share, content), { doc, data: share });
      }
    } catch (e) {
      rb.code(e instanceof RestrictedError ? "share.restricted" : "share.rejected", { doc: mainItem.doc.name, args: [errText(e)] });
    }
    hooks.opEnd(null, "share", Date.now() - t1);
    if (strictStop(rb, rb.entries.slice(beforeShare), strict)) {
      staging?.discard();
      return { docs };
    }
  }
  if (staging?.size) {
    const t1 = Date.now();
    hooks.opStart(null, "out:write");
    await staging.flush((e, f) => {
      if (e instanceof OutPathError) rb.code("out.path", { doc: f.doc, args: [e.fileName] });
      else if (e instanceof RestrictedError) rb.code("share.restricted", { doc: f.doc, args: [e.message] });
      else rb.code("op.failed", { doc: f.doc, args: [`${f.format}: ${errText(e)}`] });
    });
    hooks.opEnd(null, "out:write", Date.now() - t1);
  }
  // vlna 25 kolo 14 (drw5, T05): řádek D po zápisu výstupů (soubor přepsaný nynější revizí už není `stale=export`)
  // a ℹ nabídka revize u nevydaného listu, jehož soubor odešel ze starší revize modelu (w25drw5/drawing-revision.ts)
  if (p.written) (await import("../w25drw5/drawing-revision")).afterOutputs(docs, items.map((x) => x.doc), p.written(), rb);
  return { docs, ...(share ? { share } : {}) };
}

/* ───────────────────────── písma a sdílení od hostitele ───────────────────────── */

/**
 * Písma ze složky vedle svazku a sdílení (stránka odkazu, vlastní úložiště) jako zdroje hostitele enginu
 * (`setHostAssets`): `pdf.ts`, písmo textu modelu a `share.ts` je berou odsud, ne přes shim `fetch` / `location`.
 * Stránka a úložiště se spočtou stejně jako dřív ze shimu (`--share-store`, `MCAD_ORIGIN`); shim zůstává jako záloha.
 */
export function installHostAssets(shims: InstalledShims): void {
  const loc = (globalThis as { location?: { origin: string; pathname: string } }).location;
  const page = loc ? loc.origin + loc.pathname.replace(/\/$/, "") : null;
  const store = selfStoreBase();
  const fontCache = new Map<string, Promise<ArrayBuffer>>();
  setHostAssets({
    font: (name) => {
      let p = fontCache.get(name);
      if (!p) {
        p = (async () => {
          if (!/^[\w.-]+$/.test(name) || name.startsWith(".")) throw new Error(tr("písmo „{0}“ není ve složce písem", name));
          const file = shims.fontsDir ? path.join(shims.fontsDir, name) : null;
          if (!file || !fs.existsSync(file)) throw new Error(tr("písmo „{0}“ není ve složce písem", name));
          shims.fontsRead.push(name);
          const b = fs.readFileSync(file);
          return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
        })();
        p.catch(() => fontCache.delete(name));
        fontCache.set(name, p);
      }
      return p;
    },
    ...(page ? { share: { page, store, ...(shims.linkPage ? { linkPage: shims.linkPage } : {}) } } : {}),
  });
}

/** písma pro `EngineHost` (fonts / textFont) ze zdrojů hostitele */
function hostFonts(): Pick<EngineHost, "fonts" | "textFont"> {
  const font = hostAssets().font;
  if (!font) return {};
  return {
    fonts: async (): Promise<PdfFonts> => ({ regular: await font("Roboto-Regular.ttf"), bold: await font("Roboto-Bold.ttf").catch((bug0) => quiet(bug0, "job.bold", undefined)) }),
    textFont: () => font("Roboto-Bold.ttf"),
  };
}

/* ───────────────────────── vlákno ───────────────────────── */

type JobState = { kernel: KernelClient; transport: InProcessTransport; shims: InstalledShims; ws: MemoryWorkspace | null; init: JobInit; relief: MemRelief; /** hotové části výpočtu v nynější výstupní složce (vlna 27) */ journal: { now: Journal | null; /** hotové díly sestavy */ parts: PartStore | null }; /** průběh pohybové studie běhu */ motion?: MotionLog; /** jádro spadlo – běh končí */ crashed?: boolean };

function post(m: FromJob, transfer?: ArrayBuffer[]) {
  parentPort!.postMessage(m, transfer);
}

/** zkušební závada (jen `MCAD_TEST_FAULT`): ověření hlídače bez skutečného pádu jádra */
function applyFault(st: JobState, when: "op" | "ready") {
  const f = st.init.fault;
  if (!f) return;
  if (when === "op" && f === "throw")
    queueMicrotask(() => {
      throw new Error("MCAD_TEST_FAULT=throw");
    });
  if (when === "op" && f === "exit") process.exit(7);
  if (when === "op" && f === "fatal") st.transport.inject({ fatal: true, error: "Aborted(MCAD_TEST_FAULT)" });
  const grow = /^grow:(\d+)$/.exec(f);
  if (when === "op" && grow) {
    // jedno dlouhé volání, během kterého roste paměť WebAssembly (jako stavba v OCCT) – hlídač ji vidí přes háček grow
    const m = new WebAssembly.Memory({ initial: 1 });
    const until = Date.now() + 30_000;
    while (m.buffer.byteLength < Number(grow[1]) * 1048576 && Date.now() < until) m.grow(160);
    while (Date.now() < until) {
      /* dál synchronní práce */
    }
  }
  const busy = /^busy:(\d+)$/.exec(f);
  if (when === "op" && busy) {
    const until = Date.now() + Number(busy[1]);
    while (Date.now() < until) {
      /* synchronní práce jako jedno dlouhé volání OCCT */
    }
  }
}

async function handleRun(st: JobState, id: number, req: JobRequest): Promise<void> {
  setLang(req.lang);
  if (req.resume) {
    try {
      st.ws = loadWorkspace(req.resume);
      setGate(null); // uložená relace omezený odkaz nikdy nenese (SO28)
    } catch (e) {
      post({ t: "failed", id, error: tr("relaci nelze načíst: {0}", errText(e)) });
      return;
    }
  }
  if (!st.ws) setGate(null);
  await refreshGate(); // práva mohl majitel od minulého běhu změnit
  const ws = (st.ws ??= new MemoryWorkspace());
  let sink: FileSink & { written?: OutFile[] };
  let mem: MemoryFiles | null = null;
  try {
    if (req.out.kind === "dir") sink = CliFileSink.create(req.out.dir);
    else sink = mem = memoryFileSink({ replace: true }); // jeden běh = jeden soubor na název (vlna 25 kolo 4)
  } catch (e) {
    post({ t: "failed", id, error: tr("výstupní složku „{0}“ nelze použít: {1}", req.out.kind === "dir" ? req.out.dir : "-", errText(e)) });
    return;
  }
  const writtenList = () => (mem ? [...mem.files.values()].map((x) => x.file) : ((sink as CliFileSink).written ?? []));
  const inputs = req.inputs.kind === "dirs" ? new CliFileSource(req.inputs.roots, req.inputs.explicit) : memoryFileSource(req.inputs.files);
  // fáze výstupů (export: přestavba / převod / kontrola / zápis – engine/export-job.ts) → průběh hlídače (`--progress`)
  const host: EngineHost = gatedHost<OutWrite, OutFile, EngineHost>({ kernel: st.kernel, files: sink, inputs, ...hostFonts(), pdfjs: () => import("../w25fronta18/node-pdfjs").then((m) => m.nodePdfJs()), now: () => Date.now(), phase: (op, phase) => post({ t: "progress", id, op, phase }) }); // kolo 18: předloha PDF i v CLI
  let calcAt = 0;
  if (req.until !== undefined) host.until = req.until;
  host.calc = (op, part) => {
    if (Date.now() - calcAt < 1000) return;
    calcAt = Date.now();
    post({ t: "progress", id, op, index: Math.min(99, Math.floor(part * 100)), total: 100, name: "%" });
  };
  if (req.out.kind === "dir") {
    const dir = req.out.dir;
    host.unsentReports = unsentFrom(dir);
    host.projectReports = (raw) => carryFrom(dir, raw);
  }
  if (req.out.kind === "dir") host.outScan = outScanOf(req.out.dir); // vlna 25 kolo 4 (hook2): druhá linie proti obejití
  // vlna 27: průběžný zápis hotových částí – přerušený pohyb s kolizemi i kontrola velké sestavy pokračují stejným příkazem
  const journal = req.out.kind === "dir" && !req.recompute ? journalIn(req.out.dir, `${KERNEL_ID}|${st.init.version}`) : null;
  st.journal.now = journal;
  st.journal.parts = journal && req.out.kind === "dir" ? partStoreIn(req.out.dir, `${KERNEL_ID}|${st.init.version}`) : null; // 3470b995
  const estimate = new MotionEstimate();
  const log = new MotionLog(journal, (cid) => ws.present()?.components?.find((c) => c.id === cid)?.name ?? cid);
  st.motion = log;
  let refined = 0;
  let refine = { ms: 0, maxMs: Infinity };
  let warned = false;
  /** co zůstalo z výpočtu, který minule nedoběhl – jednou, než pohyb začne */
  const recall = (): string | null => {
    if (warned) return null;
    warned = true;
    const b = log.before();
    return b ? `ℹ ${tr("minulý výpočet pohybu v této složce nedoběhl – hotovo: {0}. Hotové výsledky se převezmou, počítá se zbytek", motionStateText(b))}` : null;
  };
  host.motionRefine = (p) => {
    const now = Date.now();
    log.refine(p, now);
    refine = p;
    if (now - refined < 1000) return;
    refined = now;
    post({ t: "progress", id, op: "asm:motion", index: p.k, total: p.n + 1, name: refineName(p) });
  };
  host.motionStep = (k, n, clash) => {
    const old = recall();
    log.step(k, n, Date.now());
    const est = clash ? estimate.step(k, n, Date.now(), { rssMB: Math.round(process.memoryUsage().rss / 1048576), freeMB: freeMemoryMB(), maxMB: st.init.maxMemMB ?? 0, kernelMB: Math.round(wasmHeapMB()), renewMB: renewal.limitMB, refineMs: refine.ms, refineMaxMs: refine.maxMs }) : null;
    const note = [old, est].filter(Boolean).join("\n");
    if (st.init.fault === `pohyb:${k}`) st.transport.inject({ fatal: true, error: memoryFailure(new Error("out of memory: test"), 4083)!.message });
    post({ t: "progress", id, op: "asm:motion", index: k, total: n + 1, name: tr("poloha pohybu"), ...(note ? { note } : {}) });
  };
  if (journal && req.out.kind === "dir") host.pairs = pairStoreIn(req.out.dir, journal, st.init.version); // vlna 26 (N22-03): hotové dvojice kolizí přežijí ukončený běh
  if (req.out.kind === "dir") host.outModels = new CliFileSource([req.out.dir]); // MG27-13
  if (req.agentJob) host.agentJob = req.agentJob; // kolo 18 (obejit, OB18-05)
  const rb = new ReportBuilder({ lang: req.lang, lines: scriptLines(req.script), strict: !!req.strict });
  // identita běhu (vlna 22, bod 12): id + revize vstupu (klíč dokumentu a revize modelu před během – relace / --resume)
  const run: RunStamp = { id: req.runId ?? "r1", inputRev: inputRevOf(ws.docKey(), ws.present()) };
  rb.run = run;
  post({ t: "run", id, run });
  // MG27-13: výstup předchozího běhu upravený jiným nástrojem
  const edited = req.out.kind === "dir" ? editedOutputs(req.out.dir) : [];
  if (edited.length) rb.code("out.edited", { args: [edited.slice(0, 5).join(", ") + (edited.length > 5 ? " …" : "")] });
  if (req.resume) rb.code("session.history");
  let sentEntries = 0;
  // AU28-01: přepsaný soubor téhož názvu se pošle znovu – soupis přerušeného běhu nesmí nést otisk prvního uložení
  const sent = new Map<string, string>();
  const changedFiles = (files: readonly OutFile[]): OutFile[] => files.filter((f) => sent.get(f.name) !== f.sha256 && !!sent.set(f.name, f.sha256));
  // L5: živá relace – dokument záložky relace dovnitř, po každé operaci změna ven (cli/live-run.ts)
  let live: LiveBoxRun | null = null;
  if (req.live) {
    try {
      live = await liveAttach(req.live, ws, rb);
    } catch (e) {
      post({ t: "failed", id, error: errText(e) });
      return;
    }
  }
  if (req.liveBox) {
    try {
      live = await liveBoxAttach(req.liveBox, ws, rb);
    } catch (e) {
      post({ t: "failed", id, error: errText(e) });
      return;
    }
  }
  // kolo 16 (CLI16-03): snímek relace pro přerušení / limit (jen CLI se složkou a relací)
  const snap = req.out.kind === "dir" && req.saveSession && !req.live ? snapshotter(ws, req.script, () => rb.entries, (x) => void (allowed("save") && post({ t: "snap", id, ...x }))) : null;
  const relief = st.relief; // kolo 18 gui (bod 4): úklid V8 po růstu haldy WASM – replicad pak smaže mrtvé objekty OCCT
  // vlna 26 N20-06: kontrolní body pro `--continue` (stav před chybným řádkem)
  const cont = snap && req.out.kind === "dir" ? await runPoints(req, ws, rb, req.out.dir, () => !!st.crashed) : null;
  const hooks: RunHooks = {
    opStart(line, op) {
      post({ t: "op-start", id, line, op });
      applyFault(st, "op");
    },
    opEnd(line, op, ms, cur) {
      if (op.startsWith("asm")) log.end(st.crashed);
      const files = writtenList();
      const mem = memorySample();
      relief.afterOp(mem.heapMB, op, mem.jsMB);
      publishWasmHeap(st.init.memSab, mem.heapMB);
      post({ t: "op-end", id, line, op, ms, entries: rb.entries.slice(sentEntries) as Entry[], files: changedFiles(files), mem });
      sentEntries = rb.entries.length;
      live?.sync(cur);
      snap?.(line, cur);
      cont?.opEnd(line, cur);
    },
  };
  // průběh po prvcích z jádra (ne „start“ – ten klient hlásí sám u každé dlouhé operace)
  const stopProgress = st.kernel.onProgress((p) => {
    // fáze sítě se jmenuje (dřív „build 3/2“ – index za posledním prvkem)
    if (p && p.phase !== "start") post({ t: "progress", id, op: p.op, index: p.index, total: p.total, name: p.op === "drawing" && p.type ? drawStepText(p.type, p.index, p.total) : p.op === "strength" || p.op === "heat" ? progressLabel({ ...p, phase: "feature" }) : p.name, ...(p.phase === "mesh" ? { phase: "mesh" } : {}) });
  });
  // listy výkresů spočítané v běhu (`výkres export pdf dokument`) převezme `--formats pdf` téhož dokumentu (jen v tomto běhu)
  const closeSheets = sheetCacheScope();
  const closeDrawingMemo = drawingMemoScope();
  // kolo 11 (msg3, bod 6): platné výstupy dřívějších běhů ve složce – snímek PŘED během (soubory tohoto běhu se nesjednocují)
  const priorSnap = req.out.kind === "dir" && !req.aliasPrior ? (await import("../w25jobfix/mcp-job")).priorOutputs(req.out.dir) : null;
  try {
    await engineRun(ws, req.script, host, rb, { strict: req.strict, open: req.open, allowEmpty: req.allowEmpty || !!req.resume || !!req.live || !!req.liveBox }, hooks);
    if (live) await live.finish();
    live = null;
    // vlna 25 kolo 8 (jobfix): MCP `run` v zakázce zapíše .mcad / výstupy předání jako CLI; `export` jedno jméno na výstup
    const jf = req.jobOutputs || req.aliasPrior ? await import("../w25jobfix/mcp-job") : null;
    const formats = jf && req.jobOutputs ? jf.jobRunFormats(ws.present(), req.formats) : req.formats;
    // kolo 11 (msg3, bod 6): i CLI `--resume` / `--open` do téže složky – závěr běhu převezme jediný platný název DŘÍVĚJŠÍHO
    // běhu („Lista_vykres.pdf“ z `výkres export pdf`), místo aby vedle něj zapsal „Lista výkres.pdf“ (snímek před během)
    const prior = jf && req.aliasPrior && req.out.kind === "dir" ? ((d: string) => () => jf.priorOutputs(d))(req.out.dir) : priorSnap ? () => priorSnap : undefined;
    const fin = await finishRun(ws, host, rb, { formats, allDocs: req.allDocs, doc: req.doc, noOutputOnError: req.noOutputOnError, share: req.share, strict: req.strict, calcOnly: () => calcOnly(req.script), written: writtenList, ...(prior ? { prior } : {}) }, hooks);
    if (sink instanceof CliFileSink) {
      for (const rn of sink.renamed) rb.code("out.renamed", { args: [rn.from, rn.to] });
      // soubory dřívějších běhů: táž revize = přepsáno, jiná = „(stará revize …)“ (cli/out-revisions.ts)
      const docs = ws.listDocs();
      sink.settle((f) => f.modelRev ?? ((d) => (d ? modelRev(d) : null))(docs.find((x) => x.doc.name === f.doc)?.doc));
      for (const x of sink.replaced) rb.code("out.replaced", { args: [x.name, x.rev ?? "?"] });
      for (const x of sink.superseded) rb.code("out.superseded", { args: [x.name, x.rev ?? "?", x.to, x.newRev ?? "?"] });
      for (const x of sink.staleDoc) rb.code("out.stale-doc", { args: [x.name, x.rev, x.to, x.newRev] }); // kolo 16 (CLI16-01)
    }
    // pojistka přísného režimu: ⚠/✗ v přísném úseku z jakékoli cesty, kterou smyčka nezastavila, je STOP (hlavička, JSON
    // `stopped`, kód 2) – podle stavu na řádku záznamu jako smyčka enginu (úseky za `přísně vyp` / před `přísně` nevadí)
    strictStop(rb, rb.entries, req.strict);
    const files = writtenList();
    if (rb.count("error") > 0) for (const f of files) f.run = "fail";
    const m = memorySample();
    rb.memory(Math.max(m.rssMB, m.heapMB));
    rb.run = { ...run, state: "done" };
    // hlavička stavu a pět verdiktů (vlna 25 – engine/agent-state.ts): JSON `agent`, text za Σ (main.ts finishOutput)
    // vlna 25 kolo 4: STOP relaci nemění (cli/session-atomic.ts) – ℹ do protokolu ještě před uzavřením
    await cont?.done();
    const session = sessionAfterRun(rb, req.saveSession && allowed("save"), req.resume, () => ws.save(), !!req.lives);
    const report = withUserNames(attachAgentState(rb.finish({ ops: parseAgentText(req.script).ops, docs: fin.docs, files, ...(fin.share ? { share: fin.share } : {}) }), ws.present()), ws);
    const done: DoneFile[] = mem ? [...mem.files.values()].map((x) => ({ file: x.file, data: x.data, mime: x.mime })) : files.map((file) => ({ file }));
    post({ t: "done", id, report, files: done, ...(session ? { session } : {}), mem: m });
  } finally {
    journal?.flush();
    st.journal.now = null;
    st.journal.parts = null;
    if (live) await live.finish().catch((bug0) => quiet(bug0, "job.handleRun", undefined));
    closeDrawingMemo();
    closeSheets();
    stopProgress();
  }
}

async function runPoints(req: JobRequest, ws: MemoryWorkspace, rb: ReportBuilder, dir: string, crashed: () => boolean) {
  const { RunPoints, firstErrorLine } = await import("../w26pohyb/continue-run");
  const { clearPoint, savePoint } = await import("../w26pohyb/continue-store");
  const text = req.cont?.text ?? req.script;
  const startedAt = new Date().toISOString();
  const points = new RunPoints<Uint8Array>(
    text,
    (cur, done) => snapshotSession(ws, cur, done, rb.entries, text, startedAt).then((x) => x.session),
    req.cont && req.resume ? { line: req.cont.line, next: req.cont.next, state: req.resume } : undefined,
  );
  let saved = Date.now();
  let wait: ReturnType<typeof setTimeout> | undefined;
  // dlouhý běh: bod i pro případ, že proces někdo ukončí (limit, kód 137)
  const save = () => {
    clearTimeout(wait);
    wait = undefined;
    saved = Date.now();
    const at = firstErrorLine(rb.entries, rb.stopped);
    void points.finish(at ?? Infinity).then((p) => p && savePoint(dir, text, p, at));
  };
  return {
    opEnd(line: number | null, cur?: { doc: CadDoc; tab: string | null; hold?: boolean }) {
      // po pádu jádra zůstane bod před řádkem, na kterém spadlo (řádek není hotový ani chybný)
      if (crashed()) return;
      points.opEnd(line, cur);
      if (Date.now() - saved >= 5000) return save();
      // rychlé řádky před dlouhým výpočtem: bod se uloží i během něj
      wait ??= setTimeout(save, 5000).unref();
    },
    async done() {
      clearTimeout(wait);
      if (crashed()) return;
      const at = firstErrorLine(rb.entries, rb.stopped);
      const p = await points.finish(at);
      if (p) savePoint(dir, text, p, at);
      else clearPoint(dir);
    },
  };
}

/* ───────────────────────── selftest ───────────────────────── */

export type SelftestCheck = { name: string; ok: boolean; ms: number; detail: string };
export type SelftestResult = { ok: boolean; checks: SelftestCheck[]; examples: number; entries: number; mem: Mem };

/** příklady k smoke testu: každý `cmd` z `AGENT_COMMANDS` (varianty oddělené „ · “) a každý blok kódu z `AGENT_GUIDE` */
export function agentExamples(): { src: string; text: string }[] {
  const out: { src: string; text: string }[] = [];
  AGENT_COMMANDS.forEach((c, i) => {
    for (const part of c.cmd.split(" · ")) if (part.trim()) out.push({ src: `AGENT_COMMANDS[${i}]`, text: part.trim() });
  });
  // bloky `mcad-cli` / `mcad-mcp` / `mcad-file` (cad/agent-path.ts) nejsou příkazy MCADu – provádí je test dokumentace
  const re = /```(?!mcad-)[^\n]*\n([\s\S]*?)```/g;
  let m: RegExpExecArray | null;
  let n = 0;
  while ((m = re.exec(AGENT_GUIDE))) {
    n++;
    if (m[1].trim()) out.push({ src: `AGENT_GUIDE block ${n}`, text: m[1] });
  }
  return out;
}

/** známky chyby prostředí (chybějící prohlížečové API) místo řádné hlášky s kódem */
export const ENV_ERROR = /ReferenceError|TypeError|is not defined|is not a function|Cannot read propert|undefined \(reading/;

async function selftest(st: JobState): Promise<SelftestResult> {
  const checks: SelftestCheck[] = [];
  const check = async (name: string, fn: () => Promise<string>) => {
    const t0 = Date.now();
    try {
      checks.push({ name, ok: true, ms: Date.now() - t0, detail: await fn() });
    } catch (e) {
      checks.push({ name, ok: false, ms: Date.now() - t0, detail: errText(e) });
    }
    checks[checks.length - 1].ms = Date.now() - t0;
  };
  const g = globalThis as Record<string, unknown>;
  await check("globals", async () => {
    const bad = ["Worker", "document", "window"].filter((k) => typeof g[k] !== "undefined");
    if (bad.length) throw new Error(`defined: ${bad.join(", ")}`);
    return `Worker/document/window undefined, location.origin=${(g.location as { origin: string }).origin}`;
  });
  const parsed = parseAgentText("kvádr 40 30 20");
  const op = parsed.ops[0] as Extract<AgentOp, { k: "feature" }> | undefined;
  const box = op?.k === "feature" ? ({ ...op.feature, mode: "new" } as Feature) : null;
  const doc: CadDoc = { ...emptyDoc("selftest"), features: box ? [box] : [] };
  await check("kernel.build", async () => {
    const res = await st.kernel.build(doc);
    const v = res.metrics?.volume ?? NaN;
    if (Math.abs(v - 24000) > 1e-3) throw new Error(`volume ${v} != 24000`);
    return `V=${v.toFixed(3)}mm3 faces=${res.metrics?.faces}`;
  });
  await check("export.step", async () => {
    const buf = new Uint8Array(await st.kernel.exportFile(doc, "step"));
    const head = new TextDecoder().decode(buf.slice(0, 13));
    if (head !== "ISO-10303-21;") throw new Error(`head ${JSON.stringify(head)}`);
    return `${buf.length}B`;
  });
  await check("drawing.pdf+fonts", async () => {
    const res = await exportDrawing(doc, "pdf", {}, st.kernel.drawing as unknown as DrawingCompute);
    const data = b64(res.base64);
    if (new TextDecoder().decode(data.slice(0, 5)) !== "%PDF-") throw new Error("not a PDF");
    if (!st.shims.fontsRead.some((f) => /Roboto-Regular/.test(f))) throw new Error(tr("písma se nečetla od hostitele"));
    return `${data.length}B fonts=${[...new Set(st.shims.fontsRead)].join(",")}`;
  });
  await check("text.font", async () => {
    const t = parseAgentText('nápis "MN" 8 1 v 5 5 20').ops[0] as Extract<AgentOp, { k: "feature" }> | undefined;
    if (!t || t.k !== "feature") throw new Error("parse");
    const res = await st.kernel.build({ ...doc, features: [...doc.features, { ...t.feature, mode: "add" } as Feature] });
    const bad = res.status.find((s) => !s.ok);
    if (bad) throw new Error(bad.error);
    return `V=${res.metrics?.volume.toFixed(1)}mm3`;
  });
  await check("share.link", async () => {
    const { createShareLink } = await import("../share");
    const res = await createShareLink(doc, { days: 10, mode: "link" });
    if (!/#s=/.test(res.url) || !res.url.startsWith((g.location as { origin: string }).origin)) throw new Error(res.url.slice(0, 80));
    return `mode=${res.mode} ${res.url.length} chars`;
  });
  // smoke test příkladů: každý ve vlastním prostoru, bez Worker/document/window – jen řádné hlášky s kódem
  const examples = agentExamples();
  let entries = 0;
  await check("examples", async () => {
    const bad: string[] = [];
    for (const ex of examples) {
      const ws = new MemoryWorkspace();
      // sdílení bez úložiště (store: null): příklad `sdílet` z nápovědy nesmí nahrávat do úložiště webu – jen dlouhý odkaz s ⚠
      const share = { base: hostAssets().share?.page ?? "https://www.mnastrojarna.cz/cad", store: null };
      const host: EngineHost = { kernel: st.kernel, files: memoryFileSink(), inputs: memoryFileSource({}), ...hostFonts(), share, now: () => Date.now() };
      const rb = new ReportBuilder({ lang: "cs", lines: ex.text.split("\n").length });
      const noop: RunHooks = { opStart: () => undefined, opEnd: () => undefined };
      try {
        await engineRun(ws, ex.text, host, rb, { strict: false, open: [] }, noop);
      } catch (e) {
        bad.push(`${ex.src}: uncaught ${errText(e)}`);
        continue;
      }
      for (const e of rb.entries) {
        entries++;
        if ((e.level === "error" || e.level === "warn" || e.level === "note") && !(e.code && CODE_RE.test(e.code))) bad.push(`${ex.src}: ${e.level} without code: ${e.text}`);
        if (e.level === "error" && ENV_ERROR.test(e.text)) bad.push(`${ex.src}: ${e.code} ${e.text}`);
      }
    }
    if (bad.length) throw new Error(`${bad.length} ✗: ${bad.slice(0, 5).join(" | ")}`);
    return `${examples.length} examples, ${entries} entries, all coded`;
  });
  return { ok: checks.every((c) => c.ok), checks, examples: examples.length, entries, mem: memorySample() };
}

/** `locateFile` emscriptenu: WASM jádra z cesty hostitele (`JobInit.wasm`), ostatní soubory beze změny */
export const wasmLocator =
  (wasm: string) =>
  (file: string, prefix: string): string =>
    file.endsWith(".wasm") ? wasm : prefix + file;

/** jádro se nenačetlo – bez WASM od hostitele s nápovědou, kam soubor patří (před původní chybou: řádek protokolu se zkracuje) */
export function loadError(raw: string, wasm: string | undefined): string {
  return wasm ? tr("jádro CAD se nenačetlo: {0}", raw) : tr("jádro CAD se nenačetlo (replicad_single.wasm patří vedle mcad.mjs, jinou cestu zadejte v MCAD_WASM): {0}", raw);
}

/** vstup vlákna běhu (volá ho `main.ts`, když běží ve `worker_threads` s `workerData.mcad === JOB_TAG`) */
export async function jobMain(): Promise<void> {
  if (isMainThread || !parentPort) throw new Error("jobMain: not in a worker thread");
  const init = workerData as JobInit;
  setLang(init.lang);
  const t0 = Date.now();
  const shims = installNodeShims({ origin: init.origin, fontsDir: init.fontsDir, version: init.version, shareStore: init.shareStore });
  installHostAssets(shims);
  installWasmGrowHook(init.memSab);
  const early = Number(process.env.MCAD_KERNEL_RENEW_MB); // mez obnovy jádra jen pro zkoušky
  renewal.configure(init.maxMemMB ?? 0, early > 0 ? early : undefined);
  const relief = memRelief(); // vlna 26 (AU26-05): i před převodem a kontrolou souboru, nejen mezi operacemi
  const transport = inProcessTransport({ ...(init.wasm ? { locateFile: wasmLocator(init.wasm) } : {}), openFile: fsSource, restart: false, beforeRequest: (op) => relief.beforeRequest(wasmHeapMB(), op) });
  // vlna 26 (A1): mezipaměť teselací jen na přání (--cache / MCAD_CACHE)
  // vlna 26 (A8 / B5): velké sestavy (otevření, export, přesná kontrola) po dílech v pomocných vláknech
  const one = makeKernelClient(transport);
  const journal: JobState["journal"] = { now: null, parts: null };
  const parts: PartStore = { get: async (p) => (await journal.parts?.get(p)) ?? null, put: async (p, r, ms) => journal.parts?.put(p, r, ms) };
  const read = new WeakMap<Journal, Record<string, KernelShapeStats>>();
  const statsOf = (j: Journal) => read.get(j) ?? (read.set(j, j.load("s:")), read.get(j)!);
  const stats: StatsStore = { get: (k) => (journal.now ? statsOf(journal.now)[k] : undefined), put: (k, v) => journal.now?.add("s:", { [k]: v }) };
  const base = init.entry ? withAsmWorkers(one, cliWorkers(init.entry, init, init.maxMemMB ?? 0, stats, parts)) : one;
  // vlna 26 (C1): bez --cloud žádný požadavek; složka --cache má přednost
  installCloud(init.cloud);
  installSentLinks();
  const far = init.cloud ? withCloud(base, init.version) : base;
  const kernel = init.cacheDir ? withLiteCache(far, fsLiteCache(init.cacheDir, init.version)) : far;
  const st: JobState = { kernel, transport, shims, ws: null, init, relief, journal };
  let loading = true;
  // pád WASM: hlídač ukončí vlákno (kód 4, ✗ run.crash s původní chybou); nové jádro ve vlákně se nespouští (`restart: false`
  // – požadavky do ukončení vlákna hned skončí chybou pádu)
  kernel.onRestart((_reason, raw) => {
    st.crashed = true;
    st.motion?.end(true);
    st.journal.now?.flush();
    post({ t: "fatal", error: loading ? loadError(raw, init.wasm) : raw });
  });
  // kolo 14 (integrace, souhra stab × cad-cli): nezachycená výjimka vlákna – Node vlákno neukončí hned, stihne poslat další
  // zprávy (konec rozpracované operace, další řádky) a hlídač, který pád uzavírá až na `exit`, pak hlásil pád na L-.
  // Pád se proto ohlásí zprávou na TÉMŽE kanálu hned v okamžiku výjimky (za všemi zprávami poslanými před ní, před všemi
  // dalšími) a vlákno skončí – hlídač složí protokol přesně ze stavu v okamžiku pádu (w25int14/job-crash-line).
  process.on("uncaughtException", (e) => {
    post({ t: "fatal", error: e instanceof Error ? `${e.name}: ${e.message}` : String(e) });
    process.exit(1);
  });
  try {
    await kernel.init();
  } catch (e) {
    post({ t: "fatal", error: loadError(errText(e), init.wasm) });
    return;
  }
  loading = false;
  if (init.lang !== "cs") await kernel.setLang(init.lang);
  const mem0 = memorySample();
  publishWasmHeap(init.memSab, mem0.heapMB);
  post({ t: "ready", ms: Date.now() - t0, mem: mem0 });
  let chain: Promise<void> = Promise.resolve();
  parentPort.on("message", (m: ToJob) => {
    if (m.t === "close") {
      parentPort!.close();
      return;
    }
    chain = chain.then(async () => {
      try {
        if (m.t === "run") await handleRun(st, m.id, m.req);
        else if (m.t === "selftest") post({ t: "selftest", id: m.id, result: await selftest(st) });
      } catch (e) {
        post({ t: "failed", id: m.id, error: errText(e) });
      }
    });
  });
}

