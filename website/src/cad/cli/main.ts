/**
 * Vstup `mcad` (CAD-HEADLESS-NAVRH.md kap. 3.1): jeden soubor svazku `mcad.mjs` slouží hlavnímu vláknu (hlídač,
 * příkazová řádka, `serve`) i vláknu běhu (`worker_threads`, `workerData.mcad === "mcad-job"` → `job.ts`). Graf modulů
 * vlákna běhu (parser, engine, jádro) se v hlavním vlákně nevyhodnocuje – načítá se dynamickým importem jen ve vlákně.
 *
 * Kód ukončení nastavuje výhradně hlavní vlákno (`process.exitCode`), nikdy emscripten ve vlákně:
 * 0 bez ✗ · 1 ✗ · 2 přísný režim zastaven · 3 chyba použití nebo souboru · 4 pád vlákna/jádra · 5 časový limit ·
 * 6 limit paměti · 130 přerušeno (SIGINT/SIGTERM).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isMainThread, workerData } from "node:worker_threads";
import { getLang, setLang, tr } from "../i18n";
import { finalizeReport, formatFull, OVERFLOW_FILE } from "../engine/protocol";
import { recordRun } from "../w28behy/run-archive";
import type { RunReport } from "../engine/protocol-types";
import { parseArgs, usageText, UsageError, type CliArgs, type ReportArgs, type RunArgs, type SelftestArgs } from "./args";
import { CliFileSink, prepareOutDir } from "./file-sink";
import type { JobInit, JobRequest } from "./job";
import { exitCodeFor, INTERRUPTION_EXIT, JOB_TAG, JobThread, type Outcome, type ThreadEvent } from "./watchdog";
import { exportPhaseText } from "../engine/export-phases";
import { withHeader } from "../engine/agent-header";
import { KILLED_CMD, startWatchdog } from "../w26pohyb/run-watchdog"; // vlna 26 (N22-13)
import { TASK_CMD } from "../w28uloha/run"; // vlna 28 (AG28-06)
import { cloudInit } from "../w26cloud/cli";
import { detectDevCopy } from "../w25hlaseni19/dev-copy";
import { guardedShareStore } from "./share-guard";
import { adoptOldHome, adoptOldOut } from "../w28jmeno/old-files";
import { fillOldEnv } from "../w28jmeno/old-name";
import { countAgentRun } from "../w28pocitadlo/usage-node";
import { noteBug, quiet } from "../w28hlaseni/quiet"; // vlna 25 a15: checkout / test nesdílí na produkci

/** pomocné CAD jádro (part-worker.ts `PART_TAG`) – literál, aby hlavní vlákno nenačítalo graf vlákna běhu */
const PART_TAG = "mcad-part";

export const SESSION_FILE = "session.mcad-ws";

export type Io = {
  stdout: (s: string) => void;
  stderr: (s: string) => void;
  readStdin: (maxBytes?: number) => Promise<string>;
  cwd: string;
  env: Record<string, string | undefined>;
  /** soubor svazku – vlákno běhu spustí tentýž soubor */
  entry: string;
  /** registrace SIGINT/SIGTERM (vrací odhlášení) */
  onSignal?: (fn: (sig: string) => void) => () => void;
};

/** složka svazku */
export const entryDir = (entry: string) => path.dirname(entry.startsWith("file:") ? fileURLToPath(entry) : entry);

/** verze z `package.json` vedle svazku (distribuce), jinak `0.0.0-dev` */
export function cliVersion(entry: string): string {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(entryDir(entry), "package.json"), "utf8")) as { name?: string; version?: string };
    if (/^mn?cad$/.test(pkg.name ?? "") && pkg.version) return pkg.version;
  } catch (bug0) {
    noteBug(bug0, "main.cliVersion");
    /* mimo distribuci */
  }
  return "0.0.0-dev";
}

/** složka písem: `fonts/` vedle svazku, `MCAD_FONTS`, jinak `public/fonts` repozitáře nad svazkem */
export function fontsDir(entry: string, env: Record<string, string | undefined>): string | null {
  const ok = (d: string) => fs.existsSync(path.join(d, "Roboto-Regular.ttf"));
  const cands = [path.join(entryDir(entry), "fonts"), env.MCAD_FONTS ?? ""];
  for (let d = entryDir(entry), i = 0; i < 8; i++, d = path.dirname(d)) cands.push(path.join(d, "public", "fonts"));
  return cands.find((d) => d && ok(d)) ?? null;
}

/** název WASM jádra v distribuci; vedle svazku smí mít i obsahový hash v názvu (`replicad_single.<hash>.wasm`) */
export const WASM_NAME = "replicad_single.wasm";
const HASHED_WASM = /^replicad_single\.[\w-]+\.wasm$/;
const isFile = (p: string) => {
  try {
    return fs.statSync(p).isFile();
  } catch (bug0) {
    noteBug(bug0, "main.isFile");
    return false;
  }
};

/**
 * WASM jádra pro vlákno běhu (`JobInit.wasm` → `locateFile`, CAD-HEADLESS-NAVRH.md kap. 3.6): `MCAD_WASM` (soubor; když
 * neexistuje, je to chyba použití), `replicad_single.wasm` vedle svazku, jinak `replicad_single.<hash>.wasm` vedle svazku
 * (nejnovější). `undefined` = nic nenalezeno: emscripten hledá sám vedle svazku a vlákno při chybě napíše, kam soubor patří.
 */
export function wasmFile(entry: string, env: Record<string, string | undefined>, cwd: string): string | undefined {
  const own = env.MCAD_WASM?.trim();
  if (own) {
    const p = path.resolve(cwd, own);
    if (!isFile(p)) throw new UsageError(tr("MCAD_WASM: soubor jádra „{0}“ neexistuje", p));
    return p;
  }
  const dir = entryDir(entry);
  if (isFile(path.join(dir, WASM_NAME))) return path.join(dir, WASM_NAME);
  let names: string[] = [];
  try {
    names = fs.readdirSync(dir).filter((f) => HASHED_WASM.test(f));
  } catch (bug0) {
    noteBug(bug0, "main.wasmFile");
    /* složku svazku nejde číst – hledá emscripten */
  }
  const mtime = (p: string) => fs.statSync(p).mtimeMs;
  return names
    .map((f) => path.join(dir, f))
    .filter(isFile)
    .sort((a, b) => mtime(b) - mtime(a) || a.localeCompare(b))[0];
}

/** společné `workerData` vlákna běhu; špatná cesta v `MCAD_WASM` = `UsageError` (kód 3) */
export function jobInit(io: Io, lang: JobInit["lang"], shareStore?: string): Omit<JobInit, "mcad"> {
  const fault = io.env.MCAD_TEST_FAULT;
  const wasm = wasmFile(io.entry, io.env, io.cwd);
  return {
    lang,
    version: cliVersion(io.entry),
    origin: io.env.MCAD_ORIGIN || undefined,
    fontsDir: fontsDir(io.entry, io.env),
    ...(wasm ? { wasm } : {}),
    ...(shareStore !== undefined ? { shareStore } : {}),
    ...(fault ? { fault } : {}),
  };
}

/** text pojmenované fáze průběhu: `mesh` = síť modelu, fáze exportu podle engine/export-job.ts */
export function progressPhaseText(op: string, phase: string): string {
  if (phase === "mesh") return tr("síť modelu");
  const fmt = /^(?:out|export):(\w+)$/.exec(op)?.[1] ?? "";
  return exportPhaseText(phase, fmt);
}

export const fmtEvent = (e: ThreadEvent): string | null => {
  const loc = (l: number | null) => (l === null ? "L-" : `L${l}`);
  switch (e.t) {
    case "ready":
      return tr("jádro připraveno za {0} ms (WASM {1} MB, RSS {2} MB)", e.ms, e.mem.heapMB, e.mem.rssMB);
    case "op-start":
      return `${loc(e.line)} ${e.op} …`;
    case "op-end":
      return e.ms >= 1000 ? `${loc(e.line)} ${e.op} ${(e.ms / 1000).toFixed(1)} s (WASM ${e.mem.heapMB} MB, RSS ${e.mem.rssMB} MB)` : null;
    case "progress":
      // pojmenované fáze (vlna 22, bod 22h): síť modelu (dřív „build 3/2“), fáze exportu (přestavba, převod, kontrola, zápis)
      if (e.phase) return `  ${e.op}: ${progressPhaseText(e.op, e.phase)}`;
      if (e.name === "%") return `  ${e.op} ${e.index ?? 0} %`; // dlouhý výpočet (host.calc)
      return e.total ? `  ${e.op} ${Math.min((e.index ?? 0) + 1, e.total)}/${e.total}${e.name ? ` ${e.name}` : ""}` : null;
    case "dead":
    case "note":
      return null;
  }
};

/** Dokončení výstupu běhu: stručný protokol, přebytek do `protocol-full.txt`, relace; vrací text pro stdout. */
export function finishOutput(o: Outcome & { report: RunReport }, a: Pick<RunArgs, "budget" | "notes" | "full" | "json">, sink: CliFileSink | null, io: Io, session?: Uint8Array): string {
  const fin = finalizeReport(o.report, { budget: a.budget, notes: a.notes, full: a.full });
  if (sink) {
    try {
      const { full } = recordRun(sink, fin, !!fin.overflow); // AU28-01: každý běh má svůj záznam, starší plný protokol se neplete
      if (full && fin.overflow) fin.overflow = { ...fin.overflow, file: full };
    } catch (e) {
      io.stderr(tr("mcad: {0} se nepodařilo zapsat: {1}", OVERFLOW_FILE, (e as Error).message));
    }
  }
  if (session && sink) {
    try {
      sink.writeFixed(SESSION_FILE, session);
    } catch (e) {
      io.stderr(tr("mcad: {0} se nepodařilo zapsat: {1}", SESSION_FILE, (e as Error).message));
    }
  }
  if (a.json) return JSON.stringify(fin);
  const text = a.full ? (fin.full ?? formatFull(fin)) : fin.protocol;
  // hlavička stavu za Σ (vlna 25): J (zakázka, pět verdiktů), P (pravidlo pro další krok), ? (rada ke kódu ✗ / ⚠)
  return fin.agent ? withHeader(text, fin.agent) : text;
}

async function cmdRun(a: RunArgs, io: Io): Promise<number> {
  const init = jobInit(io, a.lang, guardedShareStore(io.env, a.shareStore)); // dřív než výstupní složka: špatné MCAD_WASM = kód 3 bez zápisu
  const cache = a.cache ?? io.env.MCAD_CACHE?.trim(); // vlna 26 (A1)
  if (cache) init.cacheDir = path.resolve(io.cwd, cache);
  const cloud = cloudInit(a.cloud, io.env, !!detectDevCopy(io.entry)); // vlna 26 (C1)
  if (cloud) init.cloud = cloud;
  let script: string;
  let scriptDir: string | null = null;
  try {
    if (a.script === "-") script = await io.readStdin();
    else {
      const p = path.resolve(io.cwd, a.script);
      script = fs.readFileSync(p, "utf8");
      scriptDir = path.dirname(p);
    }
  } catch (e) {
    io.stderr(tr("mcad: skript „{0}“ nelze přečíst: {1}", a.script, (e as Error).message));
    return 3;
  }
  let outDir: string;
  let sink: CliFileSink;
  try {
    outDir = prepareOutDir(path.resolve(io.cwd, a.out));
    sink = CliFileSink.create(outDir);
  } catch (e) {
    io.stderr(tr("mcad: výstupní složku „{0}“ nelze použít: {1}", a.out, (e as Error).message));
    return 3;
  }
  const roots: string[] = [];
  if (a.files !== undefined) {
    const d = path.resolve(io.cwd, a.files);
    if (!fs.existsSync(d) || !fs.statSync(d).isDirectory()) {
      io.stderr(tr("mcad: složka vstupů „{0}“ neexistuje", a.files));
      return 3;
    }
    roots.push(d);
  }
  if (scriptDir) roots.push(scriptDir);
  if (a.extraRoots) roots.push(...a.extraRoots);
  let resume: Uint8Array | null = null;
  if (a.resume !== undefined) {
    try {
      resume = new Uint8Array(fs.readFileSync(path.resolve(io.cwd, a.resume)));
      if (!a.verifyOnly) {
        const from = path.dirname(path.resolve(io.cwd, a.resume));
        (await import("../w26pohyb/pair-store")).adoptPairs(from, outDir); // KT28-21
        (await import("../w28rychlost/part-store")).adoptParts(from, outDir);
      }
    } catch (e) {
      io.stderr(tr("mcad: relaci „{0}“ nelze přečíst: {1}", a.resume, (e as Error).message));
      return 3;
    }
  }
  // vlna 26 N20-06: pokračování od chyby minulého běhu v téže složce
  const cs = await import("../w26pohyb/continue-store");
  let cont: JobRequest["cont"];
  let runText = script;
  if (a.cont) {
    const c = cs.loadPoint(outDir, script);
    if ("error" in c) {
      io.stderr(`mcad: ${c.error}`);
      return 3;
    }
    cont = { text: script, line: c.point.line, next: c.point.next };
    runText = c.script;
    resume = c.point.state;
    io.stderr(tr("pokračuji od řádku {0} – řádky 1–{1} jsou hotové z minulého běhu", c.point.next, c.point.next - 1));
  }
  // vlna 26 (M26-01): relace složky `.mcad-live` – vlastní se sleduje sama, cizí (join) jen s --live
  const liveBox = a.live || a.noLive || a.verifyOnly ? null : await (await import("../w26gui/live-cmd")).liveForRun(io, a.live === "");
  const req: JobRequest = {
    ...(cont ? { cont } : {}),
    script: runText,
    lang: a.lang,
    strict: a.strict,
    open: a.open,
    formats: a.formats,
    ...(a.doc !== undefined ? { doc: a.doc } : {}),
    allDocs: a.allDocs,
    noOutputOnError: a.noOutputOnError,
    share: a.share ? { view: a.share, days: a.shareDays } : false,
    inputs: { kind: "dirs", roots, explicit: a.open.map((f) => path.resolve(io.cwd, f)) },
    out: { kind: "dir", dir: outDir },
    resume,
    saveSession: !a.noSession, // vlna 25 kolo 4: i --formats none – další běh --resume relaci potřebuje (T04: ENOENT); kolo 5: overit jen ke čtení
    ...(a.verifyOnly ? { recompute: true } : await (await import("../w25obejit18/agent-job")).agentJobReq(io.cwd, outDir)), // kolo 18 (OB18-05): zakázka ze značky
    runId: "r1", // identita běhu (vlna 22, bod 12): jeden běh na spuštění; Σ run=r1, JSON run.inputRev
    ...(liveBox ? { liveBox: { ...liveBox, ...(a.liveTab ? { tab: a.liveTab } : {}) } } : {}),
    ...(a.live ? { live: { link: a.live, name: a.liveName || "Agent", ...(a.liveTab ? { tab: a.liveTab } : {}) } } : {}),
  };
  let ticker: ReturnType<typeof setInterval> | undefined;
  const tick = new (await import("../w25pravda19/timeout-detail")).ProgressTicker(); // kolo 19 (N19-05): fáze, prvek, od posledního posunu
  const thin = new (await import("../w26vykon/progress-thin")).ProgressThin();
  const runRec = a.verifyOnly ? null : (await import("../w25obejit18/run-record")).runBegin(outDir); // kolo 18 (OB18-09): průběžný zápis běhu
  const watchdog = runRec ? startWatchdog({ entry: String(io.entry), out: outDir, env: io.env }) : () => {}; // vlna 26 (N22-13)
  const early = new (await import("../w28behy/early")).EarlyResults(); // AU28-11: hotový soubor a odkaz hned
  const meter = new (await import("../w28vazba/udalosti")).RunMeter(); // ZV28-03: kolik je hotovo, kolik zbývá, jestli čekat
  const { workLine } = await import("../w28vazba/prubeh");
  meter.script(script, Date.now());
  const onEvent = (e: ThreadEvent) => {
    meter.event(e, Date.now());
    runRec?.event(e);
    early.event(e, Date.now());
    tick.event(e, Date.now());
    if (e.t === "note") return void io.stderr(e.text); // vlna 27: odhad dlouhého pohybu i bez --progress
    if (!a.progress) return;
    const th = e.t === "progress" ? thin.next(e, Date.now()) : { pct: -1, restSec: null }; // vlna 26 (A9): tisíce dílů = řádek za sekundu
    const s = th && fmtEvent(e);
    if (s && th) io.stderr(s + (th.pct < 0 ? "" : ` · ${th.pct} %`) + (th.restSec === null ? "" : ` · ${tr("zbývá ~{0} s", th.restSec)}`));
  };
  const al27 = await import("../w27limity/auto-limits"); // W27: bez --timeout / --max-mem se meze řídí samy
  const mb19 = (await import("../w25vykres19/mem-budget")).effectiveMaxMem(a.auto?.mem ? al27.autoMaxMem() : a.maxMem); // kolo 19 (N19-04): mez pod pamětí stroje
  if (mb19.note) io.stderr(mb19.note);
  const low = (await import("../w26pohyb/mem-start")).lowMemoryNote(mb19.mb); // vlna 26 (N20-09)
  if (low) io.stderr(low);
  const thread = new JobThread({ entry: io.entry, init, maxMemMB: mb19.mb, rssGuard: true, onEvent, ...(a.progress ? { onConsole: (t: string) => io.stderr(t.replace(/\n$/, "")) } : {}) });
  if (a.progress)
    ticker = setInterval(() => {
      const s = tick.line(Date.now());
      const w = s && meter.state(Date.now());
      if (s) io.stderr(w ? `${s}\n${workLine(w)}` : s);
    }, 5000);
  // vlna 26 (N22-13): záznam běhu se zapisuje i během dlouhé operace – po zabití nese paměť a čas z doby těsně před ním
  const recTicker = runRec ? setInterval(() => runRec.tick(), 2000) : undefined;
  recTicker?.unref?.();
  const earlyTicker = setInterval(() => {
    early.due(Date.now()).forEach((s) => io.stderr(s));
    const w = a.progress ? null : meter.due(Date.now());
    if (w) io.stderr(w);
  }, 1000);
  earlyTicker.unref?.();
  const jm16 = a.verifyOnly ? null : await import("../w25cli16/run-job-marker"); // kolo 16 (CLI16-10)
  const preJob = jm16 ? jm16.jobBeforeRun(io.cwd, outDir) : null;
  const off = io.onSignal?.(() => void thread.interrupt());
  let outcome: Outcome;
  try {
    outcome = await thread.run(req, { deadline: a.timeout > 0 ? thread.startedAt + a.timeout * 1000 : null, timeoutSec: a.timeout, ...(a.auto?.time && a.timeout > 0 ? { extendTo: thread.startedAt + al27.AUTO_CAP_SEC * 1000 } : {}), lang: a.lang });
  } finally {
    off?.();
    if (ticker) clearInterval(ticker);
    if (recTicker) clearInterval(recTicker);
    clearInterval(earlyTicker);
  }
  await thread.close(); // vlákno po zásahu hlídače už neběží; jinak řádný konec (i po odmítnutém požadavku)
  setLang(a.lang);
  if (outcome.kind === "failed") {
    runRec?.end();
    watchdog();
    io.stderr(`mcad: ${outcome.error}`);
    return 3;
  }
  // kolo 16 (CLI16-10): zakázka začatá tímto během si zapíše značku jako po mcad start (žádný planý kit.marker-missing)
  const marked = jm16?.markRunStartedJob(io, outDir, preJob, { version: cliVersion(io.entry), defaultUrl: (await import("../issue-report")).CAD_ISSUE_ENDPOINT });
  if (marked) io.stderr(marked);
  // vlna 25 hl: automatické hlášení ✗/⚠/STOP/pádu (auto-report-cli.ts) – nikdy nezmění kód ukončení
  const [auto] = await Promise.all([autoReportAfterRun(io, a, outDir, outcome.report, script), a.verifyOnly ? null : countAgentRun(outcome.report, "cli", { env: io.env, version: cliVersion(io.entry) })]);
  (await import("../w25msg4/carry-handover")).carryHandoverVerdicts(outcome.report, outDir); // kolo 13 (msg4): J stavu po předání
  if (liveBox && !a.json) outcome.report.entries.filter((e) => e.code === "live.joined" || e.code === "live.left").forEach((e) => io.stderr(`ℹ ${e.text}`)); // stručný protokol poznámky vynechá
  io.stdout(finishOutput(outcome, a, sink, io, outcome.session)); // kolo 16 (CLI16-03): i snímek přerušeného běhu
  // vlna 25 kolo 8 (r24s): předávací zprávu sestaví MCAD (predani.txt + stdout) – agent ji předá beze změny
  const hb = (await import("../w25h/answer-check")).handoverAfterRun(outcome.report, sink, outDir, io.cwd);
  if (hb && !a.json) io.stdout(hb);
  // vlna 26 (M26-01 doplněk): ke každému krátkému odkazu běhu obrázek QR do výstupní složky
  if (outcome.report.shares?.length || outcome.report.share) for (const l of (await (await import("../w26gui/share-qr-out")).shareQrs(outcome.report, outDir, io.cwd)).lines) (a.json ? io.stderr : io.stdout)(l);
  if (!a.verifyOnly) for (const l of (await import("../w27motogo-hints")).runHints(outcome.report)) io.stderr(l); // vlna 27 (MG27-08)
  for (const l of auto) io.stderr(l);
  const hint = a.verifyOnly || a.noSession ? null : cs.continueHint(outDir, a.script);
  if (hint) io.stderr(hint);
  runRec?.end();
  watchdog();
  return exitCodeFor(outcome);
}

/**
 * Automatické hlášení po `mcad run` (vlna 25 hl): modul se načte jen, když běh něco hlásí nebo složka už má stav relace
 * (podezření na obejití v dalším běhu). Vrací řádky pro stderr.
 */
async function autoReportAfterRun(io: Io, a: RunArgs, outDir: string, report: RunReport, script: string): Promise<string[]> {
  if (a.verifyOnly) return []; // integrace kola 9: `mcad overit` nic neodesílá – dřív vnitřní --no-report v zakázce = planý kit.report-disabled
  const hasIssue = report.entries.some((e) => e.level === "error" || e.level === "warn" || e.code?.startsWith("report.")) || !!report.stopped;
  if (!hasIssue && !["mcad-reports.json", "mcad-sealed-reports.json"].some((f) => fs.existsSync(path.join(outDir, f)))) return [];
  try {
    const { cliReporter, reportRun } = await import("./auto-report-cli");
    const rep = cliReporter({ env: io.env, version: cliVersion(io.entry), noReport: a.noReport, dir: outDir, source: "cli", cwd: io.cwd });
    const res = await reportRun(rep, report, script, "cli", a.open.map((f) => path.basename(f)));
    return res?.lines ?? [];
  } catch (e) {
    return [tr("ℹ automatické hlášení selhalo: {0}", (e as Error).message)];
  }
}

async function cmdSelftest(a: SelftestArgs, io: Io): Promise<number> {
  const init = jobInit(io, a.lang, guardedShareStore(io.env, undefined));
  const thread = new JobThread({ entry: io.entry, init, maxMemMB: a.maxMem, rssGuard: true });
  const off = io.onSignal?.(() => void thread.interrupt());
  try {
    const ready = await thread.ready;
    const res = await thread.selftest(a.timeout * 1000);
    if (a.json) io.stdout(JSON.stringify({ version: cliVersion(io.entry), node: process.version, readyMs: ready.ms, ...res }));
    else {
      io.stdout(`mcad ${cliVersion(io.entry)} · node ${process.version} · ${tr("jádro připraveno za {0} ms", ready.ms)}`);
      for (const c of res.checks) io.stdout(`${c.ok ? "ok" : "FAIL"}: ${c.name} (${c.ms} ms) ${c.detail}`);
      io.stdout(`mem: WASM ${res.mem.heapMB} MB, RSS ${res.mem.rssMB} MB`);
    }
    return res.ok ? 0 : 1;
  } catch (e) {
    io.stderr(tr("mcad: selftest selhal: {0}", (e as Error).message));
    // zásah hlídače má stejné kódy jako `run`: 5 časový limit, 6 paměť, 130 Ctrl+C; jinak pád (4)
    const k = thread.interruption;
    return k ? INTERRUPTION_EXIT[k] : 4;
  } finally {
    off?.();
    await thread.close().catch((bug0) => quiet(bug0, "main.cmdSelftest", undefined));
  }
}

async function readUtf8(input: AsyncIterable<Buffer>, maxBytes = Infinity): Promise<string> {
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of input) {
    bytes += chunk.length;
    if (bytes > maxBytes) throw new Error(tr("Hlášení musí mít nejvýše {0} bajtů.", maxBytes));
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

/** `mcad report "…"` / `--flush` / `--status` (vlna 25 hl): týž zpravodaj a stav relace jako `mcad run --out` */
async function cmdReportAuto(a: ReportArgs, io: Io): Promise<number> {
  const { cliReporter, frictionRun, reportRun, sendCarried } = await import("./auto-report-cli");
  const dir = path.resolve(io.cwd, a.out ?? "mcad-out");
  const useDir = fs.existsSync(dir) && fs.statSync(dir).isDirectory() ? dir : null;
  const rep = cliReporter({ env: io.env, version: cliVersion(io.entry), dir: useDir, source: "cli", cwd: io.cwd });
  if (!rep) {
    io.stderr(tr("mcad: automatické hlášení je vypnuté (testovací prostředí) – hotové hlášení pošlete: mcad report --input report.json"));
    return 1;
  }
  if (a.status) {
    io.stdout(rep.statusLine());
    io.stdout((await import("../w25hlaseni19/report-states")).statesLine(rep.snapshot())); // kolo 19 (N19-13): stavy a dedup
    for (const l of (await import("../w28audit/network")).pendingText(rep.snapshot().queue)) io.stdout(l); // AU28-18
    return 0;
  }
  if (a.flush) {
    const before = rep.pending;
    const sent = await rep.flush(50);
    await sendCarried(rep);
    io.stdout(tr("odesláno {0} z {1} hlášení ve frontě", sent, before) + rep.lossNote()); // kolo 16 (hlas): zahozené / odložené nikdy tiše
    // kolo 18 (obejit, OB18-01/04): i trvalé schránky zakázek mimo projekt
    const fv = await (await import("../w25obejit18/report-vault")).flushVaults(io.env, cliVersion(io.entry));
    if (fv.sent || fv.pending) io.stdout(tr("trvalá schránka zakázek: odesláno {0}, nedoručeno {1}", fv.sent, fv.pending));
    return sent === before ? 0 : 1;
  }
  const res = await reportRun(rep, frictionRun(a.text ?? "", a.lang), `nahlásit "${a.text ?? ""}"`, "cli");
  for (const l of res?.lines ?? []) io.stderr(l);
  if (res?.sent) {
    io.stdout(JSON.stringify({ sent: res.sent }));
    return 0;
  }
  // vlna 25 kolo 8 (jobfix, ver7 P3): hlášení bezpečně ve frontě (soubor složky) = úspěch, kód 0; ≠ 0 jen když se nezařadilo
  return (await import("../w25jobfix/report-exit")).queuedExit(io, rep, res, useDir);
}

async function cmdReport(a: ReportArgs, io: Io): Promise<number> {
  if (a.bypass !== undefined) {
    // vlna 25 kit: odmítnuté obejití z háku agent kitu → fronta hlášení (cli/bypass-report.ts)
    const { reportBypass } = await import("./bypass-report");
    const dir = prepareOutDir(path.resolve(io.cwd, a.out ?? "mcad-out"));
    const r = await reportBypass({ env: io.env, version: cliVersion(io.entry), dir, rule: a.bypass, tool: a.tool, ...(a.target !== undefined ? { target: a.target } : {}), uuid: () => crypto.randomUUID() });
    io.stderr(r.line);
    if (r.ok) io.stdout(JSON.stringify({ queued: r.queued, sent: r.sent, repeated: r.repeated }));
    return r.ok ? 0 : 1;
  }
  if (a.input === undefined) return cmdReportAuto(a, io);
  const { parseCadIssue, submitCadIssue } = await import("../issue-report");
  const maxBytes = 32_768;
  const tooLarge = tr("Hlášení musí mít nejvýše {0} bajtů.", maxBytes);
  let request: ReturnType<typeof parseCadIssue>;
  try {
    let raw: string;
    if (a.input === "-") {
      raw = await io.readStdin(maxBytes);
    } else {
      const file = path.resolve(io.cwd, a.input);
      const stat = fs.statSync(file);
      if (!stat.isFile()) throw new Error(tr("Hlášení musí být soubor JSON."));
      if (stat.size > maxBytes) throw new Error(tooLarge);
      raw = await readUtf8(fs.createReadStream(file, { end: maxBytes }), maxBytes);
    }
    if (Buffer.byteLength(raw, "utf8") > maxBytes) throw new Error(tooLarge);
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      throw new Error(tr("Hlášení musí být platný JSON."));
    }
    request = parseCadIssue(json);
    request = (await import("../w25mask17/issue-input")).redactIssueRequest(request); // kolo 17b (mask): jedno očištění volného textu
  } catch (e) {
    throw new UsageError((e as Error).message);
  }
  try {
    io.stdout(JSON.stringify(await submitCadIssue(request, (await import("../w25hlaseni19/report-input")).inputTransport(io.env)))); // kolo 19: MCAD_REPORT_URL (loopback)
    return 0;
  } catch (e) {
    io.stderr(tr("Neověřené doručení hlášení {0}. Uchovejte vstup a opakujte se stejným ID. {1}", request.p_request_id, (e as Error).message));
    return 1;
  }
}

/** značka aktivní zakázky v pracovní složce (vlna 25 kit) */
async function markJob(io: Io, r: { job: string; kind: string; file: string }, out?: string): Promise<void> {
  const { cliPath, writeJobMarker } = await import("./job-marker");
  const file = path.resolve(io.cwd, r.file);
  // vlna 25 kolo 6: výstupní složka = --out (start --open dokumentu mimo ni nechá dokument na místě; značka i fronta hlášení dřív šly vedle něj)
  const report = (await import("../w25f/job-report-lock")).reportSnapshot(io.env, { version: cliVersion(io.entry), defaultUrl: (await import("../issue-report")).CAD_ISSUE_ENDPOINT }); // kolo 6: snímek hlášení
  writeJobMarker(io.cwd, { job: r.job, kind: r.kind, out: out !== undefined ? path.resolve(io.cwd, out) : path.dirname(file), file, cli: cliPath(io.entry), node: process.execPath, started: new Date().toISOString(), report });
  if (report.ownUrl) io.stderr((await import("../w25obejit18/start-vault")).ownUrlNotice(r.job)); // kolo 18 (OB18-01)
}

async function cmdHelp(topic: string[], io: Io): Promise<number> {
  const t = (topic[0] ?? "").toLowerCase();
  if (!t) {
    io.stdout(usageText());
    return 0;
  }
  if (["guide", "návod", "navod", "anleitung"].includes(t)) {
    const { AGENT_GUIDE } = await import("../agent-guide");
    io.stdout(AGENT_GUIDE);
    return 0;
  }
  if (["commands", "příkazy", "prikazy", "befehle"].includes(t)) {
    const { AGENT_COMMANDS } = await import("../agent");
    io.stdout(AGENT_COMMANDS.map((c) => `${c.cmd}\n    ${c.en} · ${c.de} – ${c.desc}`).join("\n"));
    return 0;
  }
  if (["network", "net", "síť", "sit", "netzwerk"].includes(t)) {
    io.stdout((await import("../w28audit/network")).networkText());
    return 0;
  }
  // tahák a hledání v nápovědě (help/answer.ts – totéž co `nápověda tahák` / `nápověda hledat …` v běhu)
  const { cliHelpTopic } = await import("../help/cli-help");
  const out = cliHelpTopic(topic, getLang());
  if ("error" in out) throw new UsageError(out.error);
  io.stdout(out.text);
  return 0;
}

/** Celý příkaz `mcad …`; vrací kód ukončení (volající ho nastaví do `process.exitCode`). */
export async function main(argv: string[], io: Io): Promise<number> {
  // kolo 19 (hlaseni, N19-01): CLI / MCP / hák z checkoutu repozitáře nebo pod vitestem nikdy na výchozí příjem
  (await import("../w25hlaseni19/dev-copy-state")).setDevCopy((await import("../w25hlaseni19/dev-copy")).detectDevCopy(io.entry));
  const code = await mainInner(argv, io);
  // kolo 18 (obejit, OB18-11): chyba použití (kód 3) během zakázky se nahlásí (start hlásí kit.marker-overwrite sám)
  if (code === 3 && !["start", "help", "version", "kit", "mcp", "serve"].includes(argv[0] ?? "")) {
    const i = argv.findIndex((x) => x === "--out" || x.startsWith("--out="));
    const out = i < 0 ? undefined : argv[i].includes("=") ? argv[i].slice(6) : argv[i + 1];
    for (const l of await (await import("../w25obejit18/on-call")).usageOnCall(io, argv, cliVersion(io.entry), out)) io.stderr(l);
  }
  return code;
}

async function mainInner(argv: string[], io: Io): Promise<number> {
  let args: CliArgs;
  setLang((io.env.MCAD_LANG as JobInit["lang"]) ?? "cs");
  if (argv[0] === KILLED_CMD) {
    // vlna 26 (N22-13): hlídač zjistil, že běh zmizel – zařadit a odeslat run.killed (bez výpisu)
    await (await import("../w25obejit18/on-call")).killedOnCall(io, { out: argv[2] }, cliVersion(io.entry), true);
    return 0;
  }
  if (argv[0] === TASK_CMD && argv.length === 3) return (await import("../w28uloha/worker")).taskMain(argv[1], Number(argv[2]), io); // vlna 28 (AG28-06)
  try {
    args = parseArgs(argv);
  } catch (e) {
    if (e instanceof UsageError) {
      io.stderr(`mcad: ${e.message}`);
      return 3;
    }
    throw e;
  }
  for (const d of new Set([io.cwd, path.resolve(io.cwd, (args as { out?: string }).out ?? "mcad-out")])) adoptOldOut(d);
  setLang(args.lang);
  try {
    // vlna 25 kolo 3 (hook): během zakázky každé volání ověří otisk nastavení Claude Code a háku kitu (w25hook/kit-hook-check.ts)
    if (!["help", "version", "end", "kit", "start", "mcp", "serve", "live"].includes(args.cmd)) for (const l of await (await import("../w25hook/kit-hook-check")).kitCheckOnCall({ cwd: io.cwd, env: io.env, version: cliVersion(io.entry) })) io.stderr(l);
    // kolo 18 (obejit, OB18-09): běh ukončený bez protokolu (SIGKILL) dohledá další volání
    if (!["help", "version", "kit", "mcp", "serve", "live", "task"].includes(args.cmd)) for (const l of await (await import("../w25obejit18/on-call")).killedOnCall(io, args as { out?: unknown }, cliVersion(io.entry))) io.stderr(l);
    switch (args.cmd) {
      case "help":
        return await cmdHelp(args.topic, io);
      case "report":
        return await cmdReport(args, io);
      case "start": {
        // zakázka agenta (vlna 25 – cli/start.ts): dokument se zakázkou, pravidla a text povinných kapitol
        const { startJobFile, parseStartWords } = await import("./start");
        parseStartWords(args); // chyba použití dřív než kontrola běžící zakázky
        // vlna 25 kolo 4 (hook2): běžící zakázku nikdo nepřepíše (kit.marker-overwrite); --open = úprava existujícího dokumentu v zakázce
        await (await import("../w25hook2/start-guard")).guardStart({ cwd: io.cwd, env: io.env, version: cliVersion(io.entry), out: args.out, via: "cli", open: args.open });
        if (args.open !== undefined) args.open = await (await import("../w26gui/open-share-file")).materializeShare(args.open, io, args.out); // vlna 26: odkaz / kód / obrázek QR
        const s = args.open !== undefined ? (await import("../w25hook2/start-open")).startOpenFile(args, io.cwd) : startJobFile(args, io.cwd);
        await markJob(io, s.result, args.out); // vlna 25 kit: značka zakázky pro hák agent kitu (cli/job-marker.ts)
        // vlna 25 kolo 3 (hook): hák kitu aktivní? otisk nastavení do značky, jinak varování + hlášení kit.hook-missing
        for (const l of await (await import("../w25hook/kit-hook-check")).kitCheckOnStart({ cwd: io.cwd, env: io.env, version: cliVersion(io.entry), markerFile: path.join(io.cwd, ".mcad-zakazka.json") })) io.stderr(l);
        // kolo 19 (N19-23): krátká odpověď, plný text kapitol do <out>/zakazka-start.txt, --full = vše
        io.stdout(args.json ? JSON.stringify(s.result) : (await import("../w25pravda19/start-short")).startOutput(s.text, s.result.kind as import("../job").JobKind, args, io.cwd).text);
        if (args.live) {
          const { liveStart } = await import("../w26gui/live-cmd");
          const l = await liveStart(io, { name: "Agent", edit: false, fresh: false, hours: 24, open: s.result.file });
          (args.json ? io.stderr : io.stdout)(l.text);
        }
        return 0;
      }
      case "live":
        return await (await import("../w26gui/live-cmd")).cmdLive(args, io);
      case "version":
        io.stdout(args.json ? JSON.stringify({ version: cliVersion(io.entry), node: process.version, platform: `${process.platform}-${process.arch}` }) : `mcad ${cliVersion(io.entry)} (node ${process.version}, ${process.platform}-${process.arch})`);
        return 0;
      case "selftest":
        return await cmdSelftest(args, io);
      case "overit": {
        // doklad původu (vlna 25, A10): běh `zakázka ověřit "výstup" "deník"` – kód 0 jen pro NATIVNÍ
        const { cmdVerify } = await import("./overit");
        return await cmdVerify(args, io, cmdRun);
      }
      case "vyrobitelnost": {
        // vlna 26 (AU26-11): kontrola vyrobitelnosti souboru – jen čte
        const { cmdDfm } = await import("./vyrobitelnost");
        return await cmdDfm(args, io, cmdRun);
      }
      case "run":
        return await cmdRun(args, io);
      case "davka": // vlna 26 N22-14: dávka přes mnoho skriptů, položky izolovaně
        return await (await import("../w26pohyb/batch")).cmdBatch(args, { ...io, entry: String(io.entry) });
      case "odpoved": // vlna 25 kolo 8 (r24s): odpověď agenta = předávací zpráva MCADu
        return await (await import("../w25h/answer-check")).cmdAnswer(args, { ...io, version: cliVersion(io.entry) });
      case "zprava": // vlna 25 kolo 9 (r24m): předávací zprávu znovu zapíše z podepsaného deníku předání
        return await (await import("../w25r24m/answer-gate")).cmdMessage(args, { ...io, version: cliVersion(io.entry) });
      case "outcome": // vlna 28 (AG28-01, AG28-03): celý úkol jedním příkazem, stejné názvy jako v MCP
        return await (await import("../w28agenti/cli")).cmdOutcome(args, io);
      case "task": // vlna 28 (AG28-06): průběh a výsledek dlouhé úlohy
        return await (await import("../w28uloha/cli")).cmdTask(args, io);
      case "mcp": {
        const { mcpMain } = await import("./mcp");
        return await mcpMain(args, io);
      }
      case "end":
        // vlna 25 kolo 4 (hook2): zakázka se uzavře i v dokumentu (ended=1) a výstupní složka se projde (bypass.suspected)
        return await (await import("../w25hook2/end-job")).endJob(io, cliVersion(io.entry));
      case "kit": {
        const { installKit } = await import("./kit");
        io.stdout(installKit(args, io));
        return 0;
      }
      case "serve": {
        const { serveMain } = await import("./serve");
        return await serveMain(args, io);
      }
    }
  } catch (e) {
    if (e instanceof UsageError) {
      io.stderr(`mcad: ${e.message}`);
      return 3;
    }
    io.stderr(tr("mcad: neočekávaná chyba: {0}", (e as Error).stack ?? String(e)));
    // vlna 25 kolo 16 (hlas, HL16-2): pád se vždy nahlásí sám (cli.crash) – dřív o něm fronta nevěděla
    for (const l of await (await import("../w25hlas16/crash-report")).reportCrash({ argv, cmd: args.cmd, out: (args as { out?: string }).out, cwd: io.cwd, env: io.env, version: cliVersion(io.entry), error: e })) io.stderr(l);
    return 4;
  }
}

/**
 * Zápis na stdout/stderr procesu, který nespadne na zavřené rouře (`mcad help guide | head`): EPIPE (a jiné chyby
 * proudu) se zachytí, další výstup se zahodí a kód ukončení zůstane ten, který nastaví `main` (ne 1 a výpis zásobníku).
 */
export function streamWriter(stream: NodeJS.WritableStream & { on(ev: "error", fn: (e: NodeJS.ErrnoException) => void): unknown }): (s: string) => void {
  let closed = false;
  stream.on("error", () => {
    closed = true;
  });
  return (s: string) => {
    if (closed) return;
    try {
      stream.write(s.endsWith("\n") ? s : s + "\n");
    } catch {
      closed = true;
    }
  };
}

/**
 * Proces: hlavní vlákno spustí `main`, vlákno běhu `jobMain`. Volá ho jen vstup svazku (`scripts/cad-cli-build.mjs`
 * vytvoří virtuální vstup `import { boot } from "…/main"; boot()`), import modulu v testech nic nespouští.
 */
export async function boot(): Promise<void> {
  fillOldEnv(process.env);
  if (!isMainThread) {
    if ((workerData as { mcad?: string } | null)?.mcad === JOB_TAG) {
      const { jobMain } = await import("./job");
      await jobMain();
    } else if ((workerData as { mcad?: string } | null)?.mcad === PART_TAG) await (await import("./part-worker")).partMain();
    return;
  }
  adoptOldHome();
  const io: Io = {
    stdout: streamWriter(process.stdout),
    stderr: streamWriter(process.stderr),
    readStdin: (maxBytes) => readUtf8(process.stdin, maxBytes),
    cwd: process.cwd(),
    env: process.env,
    entry: import.meta.url,
    onSignal: (fn) => {
      const h = (sig: string) => fn(sig);
      process.on("SIGINT", h);
      process.on("SIGTERM", h);
      return () => {
        process.off("SIGINT", h);
        process.off("SIGTERM", h);
      };
    },
  };
  const code = await main(process.argv.slice(2), io);
  process.exitCode = code;
}
