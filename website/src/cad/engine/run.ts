/**
 * Běh textového skriptu bez Reactu (CAD-HEADLESS-NAVRH.md kap. 2.2–2.5, balík B2) – smyčka přesunutá z `runAgentText`
 * v cad-app.tsx. Aplikace (`components/cad/engine-port.ts`) i CLI / `mcad serve` (cli/job.ts) volají tutéž funkci se
 * svým pracovním prostorem (`Workspace`) a hostitelem (`EngineHost`); obsluhy operací jsou v `engine/ops/*` (registr).
 *
 * Pořadí jako dřív: chyby rozboru a výsledky operací podle řádků skriptu, ověřovací stavba PŘED zápisem do dokumentu
 * (zrušený výpočet dokument nezmění), zápis do záložky, výsledky přidaných prvků po stavbě, stav dokumentu.
 * Výsledek: `RunReport` se záznamy s kódem (stručný protokol CLI/HTTP) a `console` = dnešní text konzole prohlížeče.
 */
import { askAfterStop, showErrors } from "./ops/show-error";
import { featureAdvices } from "../w28vazba/prvek-beh";
import { withUserNames } from "../w28hlaseni/user-names";
import { reportOutdated } from "../w28provazani/report";
import { breathe } from "../w28rychlost/breathe";
import { cloneDoc } from "../w28rychlost/clone-doc";
import { warmDoc } from "../w28rychlost/warm-asm";
import { docSig } from "./doc-sig";
import { carryOutputs } from "../history-outputs";
import { docStatusText, parseAgentText, type AgentOp } from "../agent";
import { stripLineComment } from "../agent-comment";
import { setNotesSiblings } from "../drawing-notes-rules";
import { getLang, tr } from "../i18n";
import { CadCancelled, isCancelled } from "../kernel-client";
import type { CadDoc, CopyOrigin, Feature } from "../types";
import { sameOrigin } from "../asm-refresh";
import { fmtNum } from "@/lib/mesh-metrics";
import { asmStatus, asmStatusOf, staleNotes } from "./asm-status";
import { CodedError, codeDef, codeText, isCode, type Code } from "./codes";
import { lintOp } from "./lint";
import { DrawingTracker } from "./drawing-track";
import { reportStaleSheets } from "./outputs-ops";
import { reportStaleLink } from "./share-out";
import { reportLostRefs } from "./lost-refs";
import { docMateConflicts, reportMateConflicts } from "./mate-conflicts";
import { reportMaterialConflicts } from "./bom-notes";
import { StrictState, type StrictMark } from "./strict";
import { blockNeutralOp, sheetDimOp } from "../w25msg4/open-point";
import { deferredSheetIssue, laterSheetEdit } from "../w25k17z/strict-defer";
import { RunVerifier, verifyKey } from "./verify";
import { freshenRunDoc } from "./spring-fresh";
import { statusKv } from "./kv";
import { ConsoleLog } from "./console";
import { changedFrom, modelSig } from "./accept";
import { autoRefresh, staleGuard } from "../w25asm17/stale-guard";
import { geoCopyDiffers } from "../w25asm17/geo-edit";
import { MissingInputError, OutPathError, type EngineHost } from "./host";
import "./ops";
import { runEngineOp, type OpCtx } from "./ops/registry";
import { ReportBuilder } from "./protocol";
import type { Entry, OutFile, RunOptions, RunReport } from "./protocol-types";
import { docKeyOf, flush, runOf, type EngineRun } from "./run-doc";
import { withValidity } from "./validity-store";
import { saveRefused } from "../w26menu/refused-sheet";
import { journalRows, jobStartLine, recordRunJournal } from "./job-run";
import { MAX_DEPTH } from "../assembly";
import { massSig } from "../mass-model";
import type { Workspace } from "./workspace";
import { noteBug, quiet } from "../w28hlaseni/quiet";
// napevno, ne až na konci běhu: bez internetu by první běh čekal na tuhle část programu (ZV28)
import * as em from "../w25pravda19/exact-measure";
import { gatedHost, RestrictedError } from "../w28omezeni/gate";

/** háčky běhu pro hlídače CLI (průběh, rozpracovaná operace) a přísný režim */
export type RunHooks = {
  opStart?(line: number | null, op: string): void;
  /** `cur` = rozpracovaný dokument běhu po operaci a jeho záložka (null = nový dokument, ještě bez záložky) – živá relace (CLI --live) */
  opEnd?(line: number | null, op: string, ms: number, cur?: { doc: CadDoc; tab: string | null; hold?: boolean }): void;
  /** po každé operaci: záznamy, které operace přidala; true = zastavit běh (přísný režim – STOP zapíše volající) */
  stopAfter?(entries: readonly Entry[], line: number): boolean;
};

/**
 * `preloaded` = dokumenty, které volající otevřel před skriptem (CLI `--open`): klíč ověření (`<docKey>#part|asm`) a
 * dokument – ověří se stavbou jako JSON na řádku skriptu (✗/⚠ prvků bez řádku), i když běh přejde na jiný dokument.
 */
export type EngineRunOptions = RunOptions & {
  hooks?: RunHooks;
  /** AU28-11: hotový soubor nebo odkaz hned po operaci, ne až po závěrečné kontrole (texty w28behy/early.ts, soubory operace) */
  onReady?: (items: string[], files: readonly OutFile[]) => void;
  preloaded?: { key: string; doc: CadDoc }[];
  /**
   * zrušení běhu (vlna 22, bod 12 – RunTracker: tlačítko Zrušit konzole, `window.mcad.cancelRun`, `run(text, { signal })`):
   * kontroluje se před každou operací a před závěrečnou stavbou; zrušený běh skončí jako po Zrušit u výpočtu (✗ run.cancelled)
   */
  signal?: AbortSignal;
  /** vlna 26 N20-06: pokračování od chyby – stav před prvním prováděným řádkem (záložka se vrátí do něj, w26pohyb/continue-run.ts) */
  resumeAt?: { doc: CadDoc; tab: string | null };
  /** deník běhu do dokumentů bez zakázky (CLI, KT28-20 – cad/w28denik/auto-journal.ts) */
  autoJournal?: boolean;
};

/** popis operace pro hlášky a časy (`feature:box`, `asm:mate`, `drawingCmd:sheet`) */
export function opLabel(op: AgentOp): string {
  const o = op as { k: string; feature?: Feature; cmd?: { k?: string; kind?: string } };
  const sub = op.k === "feature" ? o.feature?.type : (o.cmd?.k ?? o.cmd?.kind);
  return sub ? `${op.k}:${sub}` : op.k;
}

const errMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** kód chyby operace podle třídy výjimky */
function errorCode(e: unknown): Code {
  if (e instanceof CodedError) return e.code;
  if (e instanceof OutPathError) return "out.path";
  if (e instanceof RestrictedError) return "share.restricted";
  if (e instanceof MissingInputError) return "file.missing";
  return "op.failed";
}

/**
 * Provede skript nad `ws` a vrátí report (záznamy, časy operací) s textem konzole (`report.console`).
 * Volby: `inPlace` (JSON dokument nahradí aktivní záložku), `hooks` (průběh, přísný režim), `lang`, `strict`.
 */
export async function runScript(ws: Workspace, text: string, host: EngineHost, o: EngineRunOptions = {}): Promise<RunReport> {
  const rb = new ReportBuilder({ lang: o.lang ?? getLang(), lines: text.split(/\r?\n/).length, strict: !!o.strict, ...(host.now ? { now: host.now } : {}) });
  const console = await runInto(ws, text, host, rb, o);
  return withUserNames({ ...rb.finish(), console }, ws);
}

/**
 * Smyčka běhu do daného reportu (CLI k němu pak přidá závěrečné souhrny a výstupy – cli/job.ts). Vrací text konzole.
 * Výjimky obsluh se nepolykají tiše: každá je ✗ s kódem na řádku operace; zrušený výpočet (tlačítko Zrušit) ukončí běh.
 */
export async function runInto(ws: Workspace, text: string, host0: EngineHost, rb: ReportBuilder, o: EngineRunOptions = {}): Promise<string> {
  const host = gatedHost(host0); // soubory jen s právem omezeného odkazu (SO28)
  ws.beginRun?.();
  if (o.resumeAt) await (await import("../w26pohyb/continue-ws")).restorePoint(ws, o.resumeAt);
  // vlna 23, kolo 5 (bypass-F5): pravidla textu výkresu vidí ostatní dokumenty běhu („druhý výkres téhož dílu“ MN-1-B)
  setNotesSiblings(() => ws.listDocs().map((x) => x.doc));
  const hooks = o.hooks ?? {};
  const now = host.now ?? (() => Date.now());
  const runStartIso = new Date(now()).toISOString();
  const log = new ConsoleLog(rb);
  // prázdný skript za dokumenty otevřenými volajícím (CLI `--open` bez skriptu) není chyba – dokumenty se jen ověří
  const prog = !text.trim() && o.preloaded?.length ? { ops: [], errors: [], warnings: [] } : parseAgentText(text);
  const srcLines = text.split(/\r?\n/);
  // přísný režim podle řádků: volba běhu + řádky `přísně` (stav na řádku záznamu – engine/strict.ts); záznamy, které
  // report má už před skriptem (CLI `--open`), posoudil volající
  const marks: StrictMark[] = prog.ops.flatMap((x) => (x.k === "strict" ? [{ line: x.line, on: x.on, ...(x.except ? { except: x.except } : {}) }] : []));
  const strict = new StrictState(o.strict, marks);
  for (const e of rb.entries) strict.settled.add(e);
  rb.strictMode = strict;
  // protokol v pořadí řádků vstupu: chyby čtení (řádek 8) nepředbíhají výsledky dřívějších řádků
  for (const e of prog.errors) {
    log.body.push({ line: e.line, text: tr("✗ řádek {0}: {1}{2}", e.line, e.message, e.text ? ` ← „${e.text}“` : "") });
    const code: Code = e.code && isCode(e.code) ? e.code : "parse.error";
    if (code === "parse.error") rb.code(code, { line: e.line > 0 ? e.line : null, args: [e.text ? `${e.message} ← „${e.text.slice(0, 80)}“` : e.message] });
    else rb.code(code, { line: e.line > 0 ? e.line : null, text: e.message });
  }
  // tiché změny zápisu (5.2): varování rozboru (agent.ts) a kontroly hotových operací (lint.ts) – před během, na řádku
  for (const w of prog.warnings ?? []) {
    const code: Code = isCode(w.code) ? w.code : "msg.warn";
    // ℹ (neškodná normalizace) jen do protokolu, ⚠ i do konzole
    if (codeDef(code)?.level === "note") rb.code(code, { line: w.line, args: w.args ?? [] });
    else log.coded(w.line, code, { args: w.args ?? [] });
  }
  for (const op of prog.ops) for (const d of lintOp(op, stripLineComment(srcLines[op.line - 1] ?? ""))) log.coded(op.line, d.code, { args: d.args });
  await breathe();
  const run: EngineRun = { doc: cloneDoc(ws.present()), changed: false, openNew: false, tabbed: false, added: [], currentBody: null, openDrawingAfter: false, lastOp: prog.ops[prog.ops.length - 1], srcLines, startTab: ws.tabs().find((t) => t.active)?.id };
  await breathe();
  const ctx: OpCtx = { ws, host, opts: o, report: rb, run, line: 0, log, strict };
  // kolo 19 (pravda, N19-17): `uložit` v běhu zapíše deník až po svůj řádek – model, deník a export téže revize
  const autoLog = o.autoJournal ? await import("../w28denik/auto-journal") : null;
  const auto = autoLog?.beginAutoJournal(ws, now());
  (await import("../w25pravda19/save-journal")).registerRunJournal(rb, { ...(auto ? { auto } : {}), ops: prog.ops, entries: () => rb.entries, srcLines, startedAt: runStartIso, startLine: jobStartLine(prog.ops), now, ws });
  /** řádek, na kterém prvek vznikl (záznamy ze stavby nesou řádek prvku – kap. 4.1) */
  const featureLine = new Map<string, number>();
  const verify = new RunVerifier(ctx);
  for (const p of o.preloaded ?? []) verify.loaded(p.key, p.doc, null);
  verify.switched();
  /** bloky po sobě jdoucích příkazů `výkres …` a listy, které běh měnil (kap. 5.3) */
  const draw = new DrawingTracker(ctx);
  ctx.draw = draw;
  /** konec bloku příkazů výkresu: nálezy na řádky bloku; true = přísný režim zastavil */
  const closeBlock = async (): Promise<boolean> => {
    const line = draw.lastLine;
    // kolo 17a (w25k17z/strict-defer.ts): R9c bez „?“ neposoudit uprostřed skriptu, pokud pozdější řádek list ještě upravuje
    const fresh = await draw.close(strict.at(line).on, laterSheetEdit(prog.ops, line) ? deferredSheetIssue : undefined);
    return stopOn(fresh, line);
  };
  /**
   * přísný režim: první záznam ⚠/✗ mezi `fresh` na řádku s přísným režimem → STOP (hlavička, ■ v konzoli); `line` =
   * řádek operace pro záznamy bez řádku (`null` = po posledním řádku skriptu – stav přísného režimu na konci)
   */
  const stopOn: StopOn = (fresh, line) => {
    if (rb.stopped) return true;
    const hit = strict.hit(fresh, line);
    if (!hit) return false;
    rb.stop(hit.line ?? (line || null), hit.code ?? "msg.error");
    log.tailLine(line === null ? stopEndLine(hit) : stopLine(hit, line || undefined));
    return true;
  };
  /** přísný běh od začátku: dokumenty otevřené volajícím (`--open`) se ověří hned – chybný dokument = STOP před skriptem */
  const strictPreloaded = async (): Promise<boolean> => {
    if (!o.preloaded?.length || !strict.at(1).on) return false;
    const before = rb.entries.length;
    for (const p of o.preloaded) await verify.verifyDoc(p.key);
    return stopOn(rb.entries.slice(before), 0);
  };
  try {
    // přísný úsek: chyba nebo varování rozboru zastaví běh dřív, než se cokoli provede (vypíšou se všechny)
    const pre = [...rb.entries].sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
    if (stopOn(pre, 0) || (await strictPreloaded())) {
      /* STOP před během – nic se neprovede */
    } else if (!(prog.errors.length && hooks.stopAfter?.(rb.entries, 0))) {
      // dokumenty otevřené volajícím (--open): délka pružin z dosedacích ploch, rozpor ⚠ spring.stale (vlna 22, bod 7)
      const b0 = rb.entries.length;
      if (o.preloaded?.length) await freshenRunDoc(ctx, null);
      for (const op of stopOn(rb.entries.slice(b0), 0) ? [] : prog.ops) {
        if (o.signal?.aborted) throw new CadCancelled(); // zrušený běh: další řádky se neprovedou
        // konec bloku příkazů výkresu (jiný příkaz nebo přepnutí listu): nálezy bloku na jeho řádky
        // kolo 13 (msg4): `kóta aN …` blok výkresu neuzavře – stav listu se posoudí po celém bloku (w25msg4/open-point.ts);
        // kolo 14 (drw5): ani `zadání` / `přísně` – nemění model ani list
        if (draw.open && (op.k !== "drawingCmd" || op.cmd.k === "sheet") && !sheetDimOp(op) && !blockNeutralOp(op) && (await closeBlock())) break;
        const label = opLabel(op);
        const before = rb.entries.length;
        const addedBefore = run.added.length;
        const docBefore = run.doc; // vlastnosti dílu před operací – změna čísla / materiálu / druhu vloženého dílu = ⚠ (bod 22g)
        const keyBefore = verifyKey(ctx);
        // otisk modelu před operací: pozná i změnu na místě (stavba ověřuje jen stav po POSLEDNÍ změně – engine/verify.ts)
        const sigBefore = GEOMETRY_OPS.has(op.k) ? modelSig(run.doc) : null;
        run.touched = [];
        hooks.opStart?.(op.line, label);
        const t0 = now();
        await autoRefresh(op, ctx, (o2) => runEngineOp(o2, ctx)); // MG27-05: sestava obnovit samo ano
        staleGuard(op, ctx); // kolo 17 (asm, S17-01): kolize / vazby / export sestavy ze zastaralé kopie dílu = ⚠ na řádku příkazu
        let failed = false;
        try {
          if (!(await runEngineOp(op, ctx))) {
            log.coded(op.line, "host.app-only", { args: [label], doc: run.doc.name });
            rb.op(op.line, label, now() - t0);
          }
        } catch (e) {
          if (isCancelled(e)) throw e;
          failed = true;
          log.error(op.line, errMessage(e), { code: errorCode(e), ...(op.k === "library" && runOf(ctx).doc.kind !== "assembly" ? {} : { doc: runOf(ctx).doc.name }), ...(e instanceof CodedError && e.level ? { level: e.level } : {}) });
        }
        const added = run.added.slice(addedBefore);
        for (const f of added) if (!featureLine.has(f.id)) featureLine.set(f.id, op.line);
        // 5.2 č. 19 / vlna 22 bod 22g: díl změněný po vložení do sestavy (prvek, číslo, materiál, druh) – komponenta je kopie,
        // změna se do sestavy sama nepromítne; rada = jedna funkce obnovy `sestava obnovit` (asm-refresh.ts)
        // REG4-1-2 (vlna 24, kolo 6): kopie z řádku vložení, jejíž otisk přesně odpovídá JINÉMU otevřenému dílu téhož názvu
        // (druhé soukolí „Pastorek m2 z20“), patří tomu dílu – změna tohoto dílu ji nezastará; pak rozhodne sestava (asmWithCopy)
        const self = run.openNew && !run.tabbed ? undefined : ws.tabs().find((t) => t.active)?.id;
        const ins0 = run.inserted?.get(run.doc.name.trim().toLowerCase());
        const ins = ins0 && !ownedElsewhere(ws, run.doc.name, ins0.origin, self) ? ins0.line : undefined;
        const metaChanged = docBefore === run.doc ? [] : partMetaChange(docBefore, run.doc);
        // kolo 17 (asm, S17-01): úprava existujícího prvku (`upravit "Díra 1" diameter=15`) je změna geometrie, i když prvek
        // přidal tentýž běh (není v `added` znovu)
        const geoEdit = !added.length && sigBefore !== null && verifyKey(ctx) === keyBefore && modelSig(run.doc) !== sigBefore && geoCopyDiffers(ws, run.doc);
        if ((added.length || geoEdit || metaChanged.length) && run.doc.kind !== "assembly" && run.doc.kind !== "draft" && !ws.asm.stack.length) {
          const what = [...(added.length || geoEdit ? [tr("geometrie")] : []), ...metaChanged].join(", ");
          // vložený tímto během (řádek vložení), jinak díl, jehož kopie je v otevřené sestavě (dřívější běh, konzole, --resume)
          const asmName = ins === undefined ? asmWithCopy(ws, run.doc.name, self) : undefined;
          const once = !rb.entries.some((e) => e.code === "asm.stale-copy" && e.doc === run.doc.name);
          if (once && ins !== undefined) log.coded(op.line, "asm.stale-copy", { doc: run.doc.name, text: tr("díl „{0}“ je v sestavě vložený na řádku {1} jako kopie – v sestavě: sestava obnovit \"{0}\"; změna ({2}) se do sestavy sama nepromítne", run.doc.name, ins, what) });
          else if (once && asmName) log.coded(op.line, "asm.stale-copy", { doc: run.doc.name, text: tr("díl „{0}“ je v sestavě „{1}“ jako kopie – v sestavě: sestava obnovit \"{0}\"; změna ({2}) se do sestavy sama nepromítne", run.doc.name, asmName, what) });
          if (ins !== undefined) run.inserted!.delete(run.doc.name.trim().toLowerCase());
        }
        // přímo upravené prvky (i ty, které běh sám přidal) a místo v historii, od kterého operace model změnila: výsledek
        // prvku pak jde na řádek poslední operace, která změnila jeho nebo cokoli před ním (22i)
        const touched = run.touched?.length ? run.doc.features.filter((f) => run.touched!.includes(f.id) && !added.some((x) => x.id === f.id)) : [];
        const key = verifyKey(ctx);
        const sameDoc = key === keyBefore;
        verify.note([...added, ...touched], op.line, sameDoc ? changedFrom(docBefore, run.doc, { names: false }) : null, sameDoc && sigBefore !== null && modelSig(run.doc) !== sigBefore);
        // dokument, ze kterého běh odešel (nový díl, záložka, normálie), se postaví hned – jeho prvky se neohlásí bez stavby
        // JSON dokument / otevřený soubor: ověří se jako celek (prvky bez ✓) a výsledek jde na řádek načtení
        const opened = op.k === "open" && !failed;
        if (op.k === "doc" || opened) verify.loaded(key, run.doc, op.line);
        const left = verify.switched();
        if (left) await verify.verifyDoc(left);
        // Přísné otevření musí znát výsledek celé stavby včetně platnosti tělesa, než smyčka pustí další příkaz.
        if (opened && strict.on) await verify.verifyDoc(key, op.line);
        // prvky dílu upraveného v kontextu, které selhaly při `sestava hotovo`: ohlásilo je ověření dílu, jinak řádek operace
        for (const x of run.partFailures?.splice(0) ?? []) if (!verify.hasFailure(x.doc, x.name)) log.coded(op.line, "feature.failed", { doc: x.doc, args: [x.name, x.error] });
        // přísný režim: model se postaví po každé operaci, která ho změnila (bez sítě, přírůstkově) – stop na řádku prvku
        if (strict.on && GEOMETRY_OPS.has(op.k)) await verify.strictCheck(op.line).catch((e) => {
          if (isCancelled(e)) throw e;
          rb.code("build.failed", { line: op.line, doc: run.doc.name, args: [errMessage(e)] });
        });
        // popis plochy / oblastní úprava v modelu (vlna 23) mění list výkresu a JSON dokument s listy je přináší – list se
        // vyhodnotí jako po příkazu výkresu (pravidla poznámek, R7)
        if (op.k === "drawingCmd" || (draw.open && sheetDimOp(op)) || ((op.k === "doc" || op.k === "open") && !!runOf(ctx).doc.drawings?.length) || (op.k === "functional" && (op.cmd.kind === "cond" || op.cmd.kind === "condClear" || op.cmd.kind === "note" || op.cmd.kind === "treatment" || (op.cmd.kind === "clear" && (op.cmd.what === "note" || op.cmd.what === "treatment"))) && !!runOf(ctx).doc.drawings?.length)) draw.add(op.line);
        hooks.opEnd?.(op.line, label, now() - t0, { doc: runOf(ctx).doc, tab: runOf(ctx).openNew && !runOf(ctx).tabbed ? null : (ctx.ws.tabs().find((t) => t.active)?.id ?? null), hold: !!runOf(ctx).currentBody || ctx.ws.asm.stack.length > 0 });
        const fresh = rb.entries.slice(before);
        if (stopOn(fresh, op.line)) break;
        if (hooks.stopAfter?.(fresh, op.line)) break;
      }
      if (o.signal?.aborted) throw new CadCancelled();
      if (draw.open && !rb.stopped) await closeBlock();
      // listy, které běh měnil, v konečném stavu (normální režim jednou na konci, přísný doplní změny po bloku)
      if (!rb.stopped) stopOn(await draw.finish((k) => verify.docOf(k)), null);
    }
    askAfterStop(ctx, prog.ops);
    const text = await finishRun(ctx, featureLine, now, verify, stopOn);
    // deník zakázky (vlna 25 – engine/job-run.ts): řádek za každý příkaz běhu do zakázky aktivního dokumentu
    // zamítnuté změny výkresu zůstanou otevřeným bodem i v dalším běhu (AU26-03, w26menu/refused-sheet.ts)
    saveRefused(ws, rb, ws.tabs().map((t) => ws.docOf?.(t.id)), ws.present(), srcLines);
    const rows = journalRows(prog.ops, rb.entries, srcLines, new Date(now()).toISOString(), rb.stopped ?? null);
    recordRunJournal(ws.present(), rows, runStartIso, jobStartLine(prog.ops));
    if (auto) autoLog?.recordAutoJournal(ws, auto, rows);
    return text;
  } catch (e) {
    if (!isCancelled(e)) throw e;
    // zrušeno tlačítkem Zrušit: rozpracovaný dokument se nezapíše; jádro se znovu připraví nad dosavadním dokumentem
    host.ui?.restoreKernel?.();
    // vlna 22, bod 12: co běh zapsal už před zrušením (přechod na jiný dokument – `nový díl`, `záložka` …), se nezamlčí:
    // záložky, které běh založil, se zavřou (zrušený běh = nic nového); kroky historie dřívějších záložek se vyjmenují
    // záložka, ke které patří rozpracovaný dokument běhu (nový dokument bez záložky nemá kam – zahodí se celý)
    const workTab = run.openNew && !run.tabbed ? undefined : ws.tabs().find((t) => t.active)?.id;
    const { closed, kept, restored } = await rollbackRun(ws, run);
    // záznamy exportů z rozpracovaného dokumentu (kolo 7, bod 22h po oponentuře): soubor, který běh zapsal, i neúspěšný /
    // zrušený export jsou záznam skutečnosti – zrušení je nesmí zahodit s rozpracovaným modelem (model se nezapíše, záznam ano)
    const logged = await keepRunRecords(ws, run, workTab);
    if (!kept.length) rb.code("run.cancelled");
    else rb.code("run.cancelled-partial", { args: [kept.map((n) => `„${n}“`).join(", ")] });
    const present = ws.present();
    const head = kept.length ? tr("✗ Výpočet zrušen – rozpracovaný dokument se nezapsal, ale změny zapsané před zrušením zůstaly v {0} (Zpět je vrátí).", kept.map((n) => `„${n}“`).join(", ")) : tr("✗ Výpočet zrušen – dokument zůstal beze změny.");
    const back = restored.length ? " " + tr("Změny, které běh zapsal do {0}, se vrátily.", restored.map((n) => `„${n}“`).join(", ")) : "";
    const rec = logged ? " " + tr("Záznam exportu z tohoto běhu (i neúspěšného nebo zrušeného) zůstal v „{0}“ – výpis `exporty`.", logged) : "";
    log.tailLine(head + back + rec + (closed.length ? " " + tr("Dokumenty založené během ({0}) se zahodily.", closed.map((n) => `„${n}“`).join(", ")) : ""), "", docStatusText(present, null, present.kind === "assembly" ? asmStatusOf(ws, present, ws.docKey()) : undefined));
    return log.text();
  }
}

/**
 * Zrušený běh (vlna 22, bod 12): záložky, které běh založil před zrušením, se zavřou a znovu se aktivuje záložka, ve které
 * běh začal; dokumenty zapsané krokem historie do dřívějších záložek zůstanou (`kept` – hláška je vyjmenuje, Zpět je vrátí).
 */
async function rollbackRun(ws: Workspace, run: EngineRun): Promise<{ closed: string[]; kept: string[]; restored: string[] }> {
  const w = run.wrote;
  if (!w) return { closed: [], kept: [], restored: [] };
  const closed: string[] = [];
  for (const t of [...w.opened].reverse()) {
    if (!ws.tabs().some((x) => x.id === t.id)) continue;
    try {
      if (t.prev) {
        // znovu použitá prázdná úvodní záložka: vrátit do stavu před během (zavřít ji by vzalo i úvodní záložku aplikace)
        await ws.activate(t.id);
        ws.commit(t.prev);
      } else await ws.close(t.id);
      closed.push(t.name);
    } catch {
      w.committed.push(t.name); // záložku nešlo zavřít – zůstala, hláška ji vyjmenuje
    }
  }
  // dřívější záložky, do kterých běh zapsal (kolo 7, bod 12 – dřív jen vyjmenované): vrátit stav před prvním zápisem běhu.
  // Jen když záložku od posledního zápisu běhu nikdo nezměnil (otisk CELÉHO dokumentu = poslední zápis – revize geometrie
  // nestačí, změnu výkresu / vazby / razítka by nepoznala a vrácení by ji zahodilo); záznamy exportů a neúspěšných
  // exportů zůstanou (soubor na disku zrušení nesmaže – history-outputs.ts). Jinak zůstane vyjmenovaná v ✗ run.cancelled-partial.
  const restored: string[] = [];
  for (const x of [...(w.restore ?? [])].reverse()) {
    if (!ws.tabs().some((t) => t.id === x.id)) continue;
    try {
      await ws.activate(x.id);
      const cur = ws.present();
      if (docSig(cur) !== x.lastSig) continue;
      ws.commit(carryOutputs(x.prev, cur));
      restored.push(x.name);
    } catch (bug0) {
      noteBug(bug0, "run.rollbackRun");
      /* záložku nešlo vrátit – zůstane vyjmenovaná */
    }
  }
  if (run.startTab && ws.tabs().some((x) => x.id === run.startTab) && !ws.tabs().find((x) => x.id === run.startTab)?.active) await ws.activate(run.startTab).catch((bug0) => quiet(bug0, "run.rollbackRun.2", undefined));
  const back = new Set(restored);
  return { closed: closed.reverse(), kept: [...new Set(w.committed)].filter((n) => !back.has(n)), restored: [...new Set(restored)].reverse() };
}

/**
 * Zrušený běh (kolo 7, bod 22h): záznamy exportů a neúspěšných exportů, které běh zapsal do rozpracovaného dokumentu záložky
 * `tab`, se přenesou do jejího zapsaného stavu (`carryOutputs` – stejné pravidlo jako krok Zpět). Model se nemění. Vrátí název
 * dokumentu, do kterého se něco zapsalo (jinak null). Záložka, kterou běh založil a zrušení zavřelo, záznam nedostane.
 */
async function keepRunRecords(ws: Workspace, run: EngineRun, tab: string | undefined): Promise<string | null> {
  if (!tab || !ws.tabs().some((t) => t.id === tab) || run.wrote?.opened.some((x) => x.id === tab)) return null;
  const wasActive = ws.tabs().find((t) => t.active)?.id;
  try {
    if (wasActive !== tab) await ws.activate(tab);
    const cur = ws.present();
    const next = carryOutputs(cur, run.doc);
    if (next === cur) return null;
    ws.commit(next);
    return cur.name;
  } catch (bug0) {
    noteBug(bug0, "run.keepRunRecords");
    return null;
  } finally {
    if (wasActive && wasActive !== tab && ws.tabs().some((t) => t.id === wasActive)) await ws.activate(wasActive).catch((bug0) => quiet(bug0, "run.keepRunRecords.2", undefined));
  }
}

/** hloubka vnoření podsestav (sestava bez podsestav = 1); hlubší než `MAX_DEPTH` se při stavbě vynechají (5.2 č. 29) */
function asmDepth(d: CadDoc, level = 1): number {
  if (level > MAX_DEPTH + 1) return level;
  let max = level;
  for (const c of d.components ?? []) if (c.source.kind === "asm") max = Math.max(max, asmDepth(c.source.doc, level + 1));
  return max;
}

/** operace, po kterých přísný režim model ověří stavbou (přidané / upravené prvky, skica, zpět) */
const GEOMETRY_OPS = new Set<AgentOp["k"]>(["feature", "features", "select", "sketchOn", "entities", "constraints", "dims", "edit", "pop", "surf", "body", "doc"]);

/** řádek konzole po zastavení přísným režimem */
const stopLine = (e: Entry, line?: number) => tr("■ přísný režim: zastaveno na řádku {0} ({1}) – další řádky se neprovedly", e.line ?? line ?? "-", e.code ?? "msg.error");
/** řádek konzole po zastavení přísným režimem až po posledním řádku (závěrečná stavba, listy výkresu v konečném stavu) */
const stopEndLine = (e: Entry) => tr("■ přísný režim: STOP – {0} na řádku {1} (všechny řádky skriptu se provedly)", e.code ?? "msg.error", e.line ?? "-");

/** rozhodnutí přísného režimu nad novými záznamy (true = STOP) */
type StopOn = (fresh: readonly Entry[], line: number | null) => boolean;

/** ověřovací stavba, zápis dokumentu, výsledky přidaných prvků a stav dokumentu (konec smyčky) */
async function colorsToModel(ctx: OpCtx): Promise<void> {
  const [{ settleColors }, { mbdGeo }] = await Promise.all([import("../w28bezvykresu/op"), import("./ops/functional")]);
  await settleColors(ctx, mbdGeo(ctx)).catch((e) => {
    if (isCancelled(e)) throw e;
    noteBug(e, "engine.colorsToModel");
  });
}

async function finishRun(ctx: OpCtx, featureLine: Map<string, number>, now: () => number, verify: RunVerifier, stopOn: StopOn): Promise<string> {
  const { ws, host, report: rb } = ctx;
  const log = ctx.log!;
  const r = runOf(ctx);
  void featureLine;
  /** skript doběhl (přísný režim nezastavil) – „stav“ na konci se provedl */
  const ranAll = !rb.stopped;
  const beforeFinal = rb.entries.length;
  // dokumenty, ze kterých běh odešel a které se od té doby změnily (prvky bez výsledku), i načtené dokumenty (JSON,
  // --open), které ještě ověřené nejsou – postavit a ohlásit dřív
  const curKey = verifyKey(ctx);
  // závěrečné stavby jsou operace „build“ bez řádku (CLI: hlídač zná operaci, na které vypršel --timeout – ✗ L- run.timeout)
  const hooks = (ctx.opts as EngineRunOptions).hooks ?? {};
  if ((ctx.opts as EngineRunOptions).signal?.aborted) throw new CadCancelled(); // zrušeno před závěrečnou stavbou
  const tFinal = now();
  hooks.opStart?.(null, "build");
  await warmDoc(r.doc); // velká sestava: otisky po kouscích, dál se už berou z paměti (VE28-02)
  for (const k of verify.pendingKeys()) if (k !== curKey) await verify.verifyDoc(k);
  if (ranAll && r.doc.mbd?.on) await colorsToModel(ctx); // BD28: zapnuté barvy podle tolerancí po změně tvaru
  // Ověřovací stavba PŘED zápisem do dokumentu: zrušený výpočet tak dokument vůbec nezmění. Aplikace pak tentýž dokument
  // staví znovu už z mezipaměti jádra (bez výpočtu).
  const tBuild = now();
  const d = r.doc;
  const res =
    d.kind === "draft"
      ? null
      : await host.kernel.build(d).catch((e) => {
          // 2D výkres se v jádře nestaví
          if (isCancelled(e)) throw e;
          return null;
        });
  // R4O2-13 (vlna 24 r6): rozpracovaný dokument běhu jako po každé operaci – `--live` jinak poslal stav záložky PŘED během
  // (zápis do záložky je až flush níž) a hostitel na chvíli / natrvalo viděl změnu vrácenou
  hooks.opEnd?.(null, "build", now() - tFinal, { doc: r.doc, tab: r.openNew && !r.tabbed ? null : (ctx.ws.tabs().find((t) => t.active)?.id ?? null) });
  if (r.changed) {
    try {
      await flush(ctx);
      await ws.settle?.(); // aplikace: další volání API hned za sebou musí vidět tento dokument (vlna 15)
    } catch (e) {
      // výjimka s kódem z hostitele (✗ tab.settle-timeout aplikace) – zápis se nepovedl, nikdy tiše
      if (!(e instanceof CodedError)) throw e;
      log.coded(null, e.code, { doc: r.doc.name, args: e.args });
    }
    host.ui?.afterRun?.();
  } else if (r.wrote) {
    // dokument zapsal už příkaz uprostřed běhu (`výkres`, `uložit`…): aplikace i tak zavře úvodní obrazovku a počká na záložku
    await ws.settle?.();
    host.ui?.afterRun?.();
  }
  // výkres dostal jiný dokument běhu a běh skončil v sestavě bez výkresu: okno výkresu by jí samo založilo nechtěný list (vlna 28)
  const endDoc = ws.present();
  if (r.openDrawingAfter) {
    if (endDoc.drawings?.length || r.openDrawingOf === endDoc.name) host.ui?.openDrawing?.();
  } else if (r.closeDrawingAfter) host.ui?.closeDrawing?.(); // VY-010
  if (res) {
    // výsledek až po výpočtu: ✓ = platné těleso a operace se projevila, ⚠ = zpracováno s výhradou, ✗ = selhalo; u delších prvků
    // čas výpočtu; prvek bez výsledku stavby = ⚠ feature.unverified (nikdy ✓); prvky jiných dokumentů běhu ohlásil `verify` výš
    // (prvky, které běh nepřidal – načtený JSON / --open, relace – hlásí jen ⚠/✗: na řádku poslední úpravy, jinak načtení)
    verify.report(curKey, d, res.status, { final: true, took: true });
    if (res.metrics?.approx) log.coded(null, "geom.approx", { doc: d.name });
    if (d.kind === "assembly" && asmDepth(d) > MAX_DEPTH) log.coded(null, "asm.depth", { doc: d.name, args: [MAX_DEPTH] });
    if (res.metrics?.volumeFailed) log.coded(null, "geom.volume-failed", { doc: d.name });
    const total = now() - tBuild;
    if (total >= 2000) log.tailLine(tr("Výpočet modelu: {0} s", fmtNum(total / 1000, 1)));
  } else if (verify.pending(curKey).length) {
    const names = verify.pending(curKey).map((x) => x.f.name).join(", ");
    verify.drop(curKey);
    log.tailLine(tr("✗ stavba selhala – prvky {0} nebyly ověřeny", names));
    rb.code("build.failed", { doc: d.name, args: [names] });
  }
  await breathe();
  reportStaleSheets(ctx, d, { end: true }); // vydaný list, který změna modelu v běhu zneplatnila – ⚠ drawing.stale (bod 20)
  await reportOutdated(ctx, d); // výkres, tolerance a soubory starší než model – ℹ outputs.outdated (BD28-18)
  await reportStaleLink(ctx, d); // odkaz z běhu, který změny po sdílení předběhly – ⚠ share.stale (vlna 24, R20)
  reportLostRefs(ctx, d, { end: true, statusLine: r.lastOp?.k === "status" ? r.lastOp.line : null }); // načtený / změněný dokument se ztracenou referencí vazby – ⚠ mate.lost (bod 20, kolo 6)
  // načtený / změněný dokument s vazbou v konfliktu (Drážka F9+F9 …) – ⚠ mate.in-conflict s důvodem (VER6-SLOT-NACTENI, kolo 10)
  if (d.kind === "assembly" && d.mates?.length) reportMateConflicts(ctx, d, await docMateConflicts(ctx, d).catch((bug0) => quiet(bug0, "run.finishRun", [])), { end: true, statusLine: r.lastOp?.k === "status" ? r.lastOp.line : null });
  if (r.lastOp?.k === "status" && ranAll) reportMaterialConflicts(ctx, d, { end: true, statusLine: r.lastOp.line }); // `stav` na konci: ⚠ material.class-conflict jako `stav` uprostřed (VER-M1-doc)
  // přísný režim i po posledním řádku: ✗/⚠ závěrečné stavby (bez řádku = stav na konci skriptu) zastaví – v konzoli
  // prohlížeče stejně jako v CLI (pojistka cli/job.ts se ptá téže funkce)
  if (ranAll) stopOn(rb.entries.slice(beforeFinal), null);
  // stav i u sestavy vytvořené tímto během: díly se postaví (ensureLeaves), stav vazeb a kolize pod klíčem dokumentu
  // restart jádra zjištěný až závěrečným stavem: na řádku „stav“, je-li posledním příkazem, jinak bez řádku (L-)
  const restarted = () => {
    const line = r.lastOp?.k === "status" ? r.lastOp.line : null;
    rb.code("asm.kernel-restarted", { line, doc: d.name });
    const text = codeText("asm.kernel-restarted");
    log.tailLine(`ℹ ${line ? tr("řádek {0}: {1}", line, text) : text}`);
  };
  // obálka sestavy přesně (engine/asm-box.ts) – stejně jako `stav` uprostřed skriptu a řádek D v CLI
  const asm = await asmStatus(ws, host.kernel, d, { key: docKeyOf(ctx), onRestart: restarted, onParts: () => host.ui?.partsLoaded?.() });
  await breathe();
  const stale = staleNotes(ws, d, docKeyOf(ctx)); // měření / porovnání z dřívější revize dokumentu (engine/result-key.ts)
  const valid = withValidity(ws, docKeyOf(ctx), d, res); // přesná kontrola téže geometrie (kontrola přesně / export – 22a)
  // kolo 19 (pravda, N19-15): přesné měření téže revize má přednost před odhadem ze sítě (w25pravda19/exact-measure.ts)
  const { res: shown, src } = em.withExactMeasure(ws, docKeyOf(ctx), d, valid);
  const status = [docStatusText(d, shown, asm, stale), em.measureSrcText(src)].filter(Boolean).join("\n");
  log.tailLine("", status);
  // „stav“ jako poslední příkaz: vyžádaný výpis = závěrečný stav (strojová část stejná v cs/en/de, text v `detail`);
  // po STOP přísného režimu se poslední řádek neprovedl – výpis „=“ se nepíše (konzole stav dokumentu ukáže dál)
  await featureAdvices(ctx, [d, ...ws.tabs().flatMap((t) => ws.docOf?.(t.id) ?? [])]); // ZV28-09: největší hodnota, která projde, a hrany, které překážejí
  await showErrors(ctx); // ZV28-08: místa chyb běhu (ukázat chybu)
  if (r.lastOp?.k === "status" && ranAll) rb.measure(r.lastOp.line, "status", [statusKv(d, shown, asm, stale), em.measureSrcKv(src)].filter(Boolean).join(" "), { doc: d.name, detail: status });
  return log.text();
}

/**
 * Změněné vlastnosti dílu do kusovníku mezi dvěma stavy téhož dílu (číslo, třída a označení materiálu, druh) – jen pro
 * ⚠ asm.stale-copy u dílu vloženého tímto během (vlna 22, bod 22g). Jiný dokument (přepnutí záložky) = žádná změna.
 */
function partMetaChange(a: import("../types").CadDoc, b: import("../types").CadDoc): string[] {
  if (a.name !== b.name || a.kind !== b.kind) return [];
  const out: string[] = [];
  if ((a.props?.number ?? "").trim() !== (b.props?.number ?? "").trim()) out.push(tr("číslo"));
  if (a.material !== b.material || (a.materialName ?? "").trim() !== (b.materialName ?? "").trim() || massSig(a) !== massSig(b)) out.push(tr("materiál"));
  if ((a.supply?.kind ?? "") !== (b.supply?.kind ?? "")) out.push(tr("druh"));
  return out;
}

/**
 * REG4-1-2 (vlna 24, kolo 6): kopie s otiskem `o` patří jinému otevřenému dílu téhož názvu – jeho záložka (ne `self`, záložka
 * měněného dílu; nový dokument běhu bez záložky = žádná) má přesně tentýž otisk. Obsah záložky `self` se neporovnává: dokument
 * běhu bývá novější než záložka (zápis až při přechodu, run-doc.ts flush) a prvek se do něj přidává na místě.
 */
function ownedElsewhere(ws: Workspace, name: string, o: CopyOrigin, self: string | undefined): boolean {
  const key = name.trim().toLowerCase();
  return ws.tabs().some((t) => {
    if (t.kind !== "part" || t.id === self || t.title.trim().toLowerCase() !== key) return false;
    const p = ws.docOf?.(t.id);
    return !!p && sameOrigin(o, p);
  });
}

/**
 * Otevřená sestava, ve které je kopie dílu `name` (komponenta s otiskem / zdrojem téhož názvu) – ⚠ asm.stale-copy (bod 22g).
 * Kopie jiného stejnojmenného dílu (`ownedElsewhere`, druhé soukolí „Pastorek m2 z20“) se nepočítá (REG4-1-2).
 */
function asmWithCopy(ws: Workspace, name: string, self: string | undefined): string | undefined {
  const key = name.trim().toLowerCase();
  for (const t of ws.tabs()) {
    if (t.kind !== "assembly") continue;
    const d = ws.docOf?.(t.id);
    if (d?.components?.some((c) => c.source.kind === "part" && (c.origin?.part ?? c.source.doc.name).trim().toLowerCase() === key && !(c.origin && ownedElsewhere(ws, name, c.origin, self)))) return d.name;
  }
  return undefined;
}
