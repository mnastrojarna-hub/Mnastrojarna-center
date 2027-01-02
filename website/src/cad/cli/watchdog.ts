/**
 * Hlídač vlákna běhu (CAD-HEADLESS-NAVRH.md kap. 2.2, 3.1, 3.2): hlavní vlákno nečeká na nic z vlákna běhu – časový
 * limit, limit paměti, Ctrl+C a pád řeší `worker.terminate()`, který přeruší i synchronní volání WASM (P8: 33–37 ms).
 *
 * Vlákno po každé operaci posílá průběžný stav (`op-end`: nové záznamy, nové soubory, paměť); hlídač si ho skládá.
 * Při zásahu složí `RunReport` z posledního známého stavu a doplní ✗ `run.timeout` / `run.memory` / `run.crash` /
 * `run.interrupted` na řádek rozpracované operace (`L-`, když rozpracovaná operace řádek skriptu nemá – otevření,
 * závěrečná stavba, výstupy). Kód ukončení nastavuje jen hlavní vlákno (`exitCodeFor` → `process.exitCode`).
 *
 * Paměť: vlákno hlásí po každé operaci haldu WASM (`HEAPU8`/`wasmMemory`), haldu JS vlákna a RSS procesu. Během
 * dlouhého volání jádra hlídač každých 200 ms čte velikost haldy WASM ze sdílené paměti (háček `grow` ve vlákně,
 * `node-shims.ts`) a v `mcad run` (jedno vlákno) i RSS procesu; nad `--max-mem` → `run.memory`. V `mcad serve` (víc
 * vláken v jednom procesu) se limit vztahuje na vlákno: halda WASM + halda JS vlákna; halda JS má navíc V8
 * `resourceLimits` (přetečení = `ERR_WORKER_OUT_OF_MEMORY` → `run.memory`).
 */
import { Worker } from "node:worker_threads";
import { setLang, type CadLang } from "../i18n";
import type { Code } from "../engine/codes";
import { ReportBuilder } from "../engine/protocol";
import type { Entry, OutFile, RunReport } from "../engine/protocol-types";
import type { StrictOpt } from "./args";
import { stopEntry } from "../engine/strict";
import { codeText } from "../engine/codes";
import { tr } from "../i18n";
import { EXPORT_PHASES, exportPhaseText } from "../engine/export-phases";
import type { DoneFile, FromJob, JobInit, JobRequest, Mem, SelftestResult, ToJob } from "./job";
import type { RunStamp } from "../engine/run-queue";
import { interruptedState, type RunSnap } from "../w25cli16/run-snapshot";
import { retryMemoryHint } from "../w25vykres19/mem-budget";
import { freeMemoryMB, machineStarved } from "../w26pohyb/mem-start";
import { savedBefore } from "../w28behy/early";
import { stallDetail } from "../w25pravda19/timeout-detail";
import { nextDeadline } from "../w27limity/auto-limits";
import { noteBug, quiet } from "../w28hlaseni/quiet";

/** počet řádků skriptu (koncový konec řádku netvoří další řádek) */
export const scriptLines = (text: string): number => (text ? text.replace(/\r?\n$/, "").split(/\r?\n/).length : 0);

/** značka vlákna běhu ve `workerData` (shodně s `JobInit["mcad"]`) */
export const JOB_TAG: JobInit["mcad"] = "mcad-job";

/** zásah hlídače; `cancelled` = zrušení úlohy `mcad serve` (`DELETE /run/<id>`, vlna 22 bod 12) */
export type Interruption = "timeout" | "memory" | "crash" | "interrupted" | "cancelled";
export type Outcome =
  | { kind: "done"; report: RunReport; files: DoneFile[]; session?: Uint8Array }
  | { kind: Interruption; report: RunReport; detail: string; session?: Uint8Array }
  /** vlákno požadavek odmítlo (neplatná relace, nepoužitelná výstupní složka) – chyba souboru, kód 3 */
  | { kind: "failed"; error: string };

export const INTERRUPTION_CODE: Record<Interruption, Code> = { timeout: "run.timeout", memory: "run.memory", crash: "run.crash", interrupted: "run.interrupted", cancelled: "run.cancelled" };
/** kód ukončení zásahu hlídače (i `mcad selftest`) */
export const INTERRUPTION_EXIT: Record<Interruption, number> = { crash: 4, timeout: 5, memory: 6, interrupted: 130, cancelled: 130 };

/**
 * první záznam, který v přísném režimu (volba běhu `strict`, bez řádků `přísně`) zastaví běh: ⚠/✗ s kódem mimo výjimky
 * (kód nebo předpona `hole.` – engine/strict.ts `excepted`); ℹ nikdy. Po skriptu rozhoduje `StrictState.hit` (úseky řádků).
 */
export function strictStopper(entries: readonly Entry[], strict: StrictOpt): Entry | undefined {
  if (!strict) return undefined;
  return stopEntry(entries, typeof strict === "object" ? strict.except : []);
}

/**
 * Kód ukončení (kap. 3.1): 0 OK (v přísném režimu i bez ⚠) · 1 ✗ · 2 přísný STOP · 3 použití/soubor · 4 pád · 5 limit
 * času · 6 limit paměti · 130 přerušeno. O STOP rozhoduje vlákno běhu (`report.stopped`) – zná úseky `přísně` /
 * `přísně vyp` skriptu; hlavní vlákno záznamy znovu neposuzuje (stejný skript = stejný výsledek v CLI i v prohlížeči).
 */
export function exitCodeFor(o: Outcome): number {
  switch (o.kind) {
    case "done":
      if (o.report.stopped) return 2;
      return o.report.counts.errors > 0 ? 1 : 0;
    case "failed":
      return 3;
    default:
      return INTERRUPTION_EXIT[o.kind];
  }
}

/** HTTP stav odpovědi `POST /run` (kap. 3.2): 200 i při ✗; 504 limit času, 507 paměť, 500 pád */
export function httpStatusFor(o: Outcome): number {
  switch (o.kind) {
    case "done":
      return 200;
    case "failed":
      return 400;
    case "timeout":
      return 504;
    case "memory":
      return 507;
    case "crash":
    case "interrupted":
      return 500;
    // zrušení požádal klient (`DELETE /run/<id>`) – odpověď je protokol ✗ run.cancelled jako každý jiný běh s ✗
    case "cancelled":
      return 200;
  }
}

export type ThreadEvent =
  | { t: "ready"; ms: number; mem: Mem }
  | { t: "op-start"; line: number | null; op: string; at: number }
  | { t: "op-end"; line: number | null; op: string; ms: number; mem: Mem; /** AU28-11: soubory zapsané operací */ files?: readonly OutFile[]; /** kolo 18 (obejit, OB18-09): nové záznamy operace – průběžný zápis běhu */ entries?: readonly { level: string; code?: string; line: number | null; text: string; data?: unknown }[] }
  | { t: "progress"; op: string; index?: number; total?: number; name?: string; phase?: string }
  | { t: "note"; text: string }
  | { t: "dead"; reason: string };

export type ThreadOptions = {
  /** soubor svazku (`import.meta.url` v `mcad.mjs`) – vlákno spustí tentýž soubor */
  entry: string | URL;
  init: Omit<JobInit, "mcad">;
  /** limit paměti MB (0 = bez limitu) */
  maxMemMB: number;
  /** `mcad run`: hlídat i RSS celého procesu (jediné vlákno) */
  rssGuard?: boolean;
  onEvent?: (e: ThreadEvent) => void;
  /** volná paměť stroje (MB) – v testech podvržená */
  freeMB?: () => number;
  /** interval čtení RSS (ms) */
  pollMs?: number;
  /**
   * výstup vlákna na konzoli (knihovny, emscripten): stdout CLI patří jen protokolu / JSON, proto se výpisy vlákna nikdy
   * nemíchají do stdout – bez obsluhy se zahodí, `mcad run --progress` je pošle na stderr
   */
  onConsole?: (text: string) => void;
};

export type RunCall = {
  /** absolutní čas vypršení (ms od epochy), null = bez limitu */
  deadline: number | null;
  /** limit v sekundách pro text hlášky */
  timeoutSec: number;
  /** W27: mez bez volby `--timeout` se posouvá, dokud výpočet postupuje (poslední posun < timeoutSec); nejpozdější konec (ms od epochy) */
  extendTo?: number;
  /** jazyk hlášek hlídače */
  lang: CadLang;
};

export type Current = {
  id: number;
  req: JobRequest;
  call: RunCall;
  entries: Entry[];
  files: OutFile[];
  ops: { line: number; op: string; ms: number }[];
  inFlight: { line: number | null; op: string; at: number } | null;
  /**
   * poslední hlášená fáze a průběh rozpracované operace (vlna 22 kolo 6, bod 22h): `phase` = model | convert | verify | write
   * (průběh stavby bez pojmenované fáze = model), `progress` = „build 2/2 Tažení po šroubovici“ – do ✗ run.timeout / memory / cancelled
   */
  phase?: { op: string; phase: string };
  progress?: { op: string; index?: number; total?: number; name?: string; mesh?: boolean };
  /** kolo 19 (N19-05): čas posledního posunu průběhu – do ✗ zásahu „od posledního posunu průběhu N s“ */
  progressAt?: number;
  /** W27: poslední známka postupu (začátek nebo konec operace, posun průběhu) – řídí prodloužení meze */
  movedAt?: number;
  peak: number;
  t0: number;
  /** identita běhu z vlákna (id + revize vstupu) – i do protokolu přerušeného běhu */
  run?: RunStamp;
  /** kolo 16 (CLI16-03): poslední snímek relace z vlákna (po dokončeném řádku) */
  snap?: RunSnap;
  settle: (o: Outcome) => void;
  timer?: ReturnType<typeof setTimeout>;
};

let seq = 0;

/** průběh z vlákna: fáze exportu (model / convert / verify / write) nahradí předchozí a vynuluje průběh; průběh stavby
 * (build i/n, síť) bez pojmenované fáze = přestavba modelu */
export function trackProgress(c: Pick<Current, "phase" | "progress">, m: { op: string; index?: number; total?: number; name?: string; phase?: string }): void {
  if (m.phase && (EXPORT_PHASES as readonly string[]).includes(m.phase)) {
    c.phase = { op: m.op, phase: m.phase };
    c.progress = undefined;
    return;
  }
  if (!c.phase) c.phase = { op: m.op, phase: "model" };
  // vlna 27: dvojice jedné polohy nepřepíšou, kolikátá poloha pohybu se počítá
  if (c.progress?.op === "asm:motion" && /^(?:interference|clearance|clashDetail|process)$/.test(m.op)) return;
  c.progress = { op: m.op, index: m.index, total: m.total, name: m.name, ...(m.phase === "mesh" ? { mesh: true } : {}) };
}

/**
 * Fáze a průběh rozpracované operace pro ✗ zásahu hlídače: `phase` (model | convert | verify | write), `progress`
 * („build 2/2 Tažení po šroubovici“, „build: mesh“) a text „ (ve fázi: přestavba modelu, 2/2)“. Bez hlášené fáze null.
 */
export function phaseInfo(c: Pick<Current, "phase" | "progress">): { phase: string; progress?: string; text: string } | null {
  if (!c.phase) return null;
  const fmt = /^(?:out|export):(\w+)$/.exec(c.phase.op)?.[1] ?? "";
  const p = c.progress;
  const count = p?.total ? `${Math.min((p.index ?? 0) + 1, p.total)}/${p.total}` : "";
  const progress = p ? (p.mesh ? `${p.op}: mesh` : count ? `${p.op} ${count}${p.name ? ` ${p.name}` : ""}` : "") : "";
  if (p?.op === "asm:motion") return { phase: c.phase.phase, progress, text: tr(" ({0} {1})", p.name ?? "", count) };
  // vlna 26 N20-08: přesná kontrola tělesa hlásí prověřené plochy
  const exact = !!count && (p?.op === "validity" || p?.op === "exportStats");
  if (exact) return { phase: c.phase.phase, progress, text: tr(" (přesná kontrola: plocha {0})", count) };
  if (p?.name === "%") return { phase: c.phase.phase, progress, text: tr(" (výpočet hotov z {0} %)", p.index ?? 0) };
  // 3470b995: „přestavba modelu, 63/141“ u sestavy byly díly, ne kroky – říct, co se počítalo
  if (p?.op === "asmParts" && count) return { phase: c.phase.phase, progress, text: tr(" (ve fázi: stavba dílů sestavy, díl {0})", count) };
  if (p?.op === "interference" && count) return { phase: c.phase.phase, progress, text: tr(" (ve fázi: kontrola kolizí, dvojice {0})", count) };
  if ((p?.op === "strength" || p?.op === "heat") && p.name) return { phase: c.phase.phase, progress, text: ` (${p.name})` };
  const step = p?.mesh ? tr("síť modelu") : count;
  const what = exportPhaseText(c.phase.phase, fmt);
  return { phase: c.phase.phase, ...(progress ? { progress } : {}), text: tr(" (ve fázi: {0})", step ? `${what}, ${step}` : what) };
}

/**
 * Jedno vlákno běhu. `mcad run`: jedno vlákno, jeden běh, pak `close()`. `mcad serve`: vlákno připnuté k relaci, víc
 * běhů za sebou (MemoryWorkspace i mezipaměti jádra žijí ve vlákně), ukončí se po nečinnosti, limitu nebo pádu.
 */
export class JobThread {
  readonly worker: Worker;
  readonly startedAt = Date.now();
  readonly ready: Promise<{ ms: number; mem: Mem }>;
  lastMem: Mem = { heapMB: 0, jsMB: 0, rssMB: 0 };
  /** vlákno skončilo (pád, terminate, konec) – další běh v něm není možný */
  dead = false;
  deadReason = "";
  private cur: Current | null = null;
  private poll?: ReturnType<typeof setInterval>;
  private readyResolve!: (v: { ms: number; mem: Mem }) => void;
  private readyReject!: (e: Error) => void;
  private selftestWait = new Map<number, (r: SelftestResult | Error) => void>();
  private terminating: Interruption | null = null;
  /** pád vlákna hlášený událostí `error` – uzavře se až na `exit` (po doručení zpráv vlákna) */
  private fault: { kind: Interruption; detail: string } | null = null;
  /** sdílená paměť s vláknem: [0] = halda WASM v MB (háček `grow`, čte se i během dlouhého volání jádra) */
  private readonly memView = new Int32Array(new SharedArrayBuffer(8));

  constructor(private readonly o: ThreadOptions) {
    this.ready = new Promise((res, rej) => {
      this.readyResolve = res;
      this.readyReject = rej;
    });
    this.ready.catch((bug0) => quiet(bug0, "watchdog", undefined));
    const init: JobInit = { mcad: JOB_TAG, ...o.init, memSab: this.memView.buffer as SharedArrayBuffer, entry: String(o.entry), maxMemMB: o.maxMemMB };
    this.worker = new Worker(o.entry instanceof URL ? o.entry : new URL(o.entry), {
      workerData: init,
      // halda JS vlákna – přetečení je ERR_WORKER_OUT_OF_MEMORY (→ run.memory); WASM V8 limity nepokrývají
      ...(o.maxMemMB > 0 ? { resourceLimits: { maxOldGenerationSizeMb: Math.max(256, o.maxMemMB) } } : {}),
      stdout: true,
      stderr: true,
    });
    for (const st of [this.worker.stdout, this.worker.stderr]) {
      if (o.onConsole) st.on("data", (d: Buffer) => o.onConsole!(d.toString("utf8")));
      else st.resume();
    }
    this.worker.on("message", (m: FromJob) => this.onMessage(m));
    // vlna 25 kolo 14 (stab): událost `error` (nezachycená výjimka vlákna) může přijít DŘÍV než zprávy, které vlákno
    // poslalo před pádem (jiný kanál – změřeno ~3 % pádů: řádek rozpracované operace pak chyběl, `run.crash` na L-);
    // `exit` přichází až po doručení všech zpráv vlákna. Pád se proto jen zapamatuje a uzavře na `exit` (w25stab/watchdog-order).
    this.worker.on("error", (e: Error & { code?: string }) => {
      this.fault ??= { kind: e.code === "ERR_WORKER_OUT_OF_MEMORY" ? "memory" : "crash", detail: `${e.name}: ${e.message}` };
    });
    this.worker.on("exit", (code) => this.die(this.terminating ?? this.fault?.kind ?? "crash", this.terminating ? `exit code ${code}` : (this.fault?.detail ?? `exit code ${code}`)));
    // čtení paměti i během dlouhého volání jádra: halda WASM ze sdílené paměti (každé vlákno zvlášť), v `run` i RSS
    this.poll = setInterval(() => this.pollMem(), o.pollMs ?? 200);
    this.poll.unref?.();
  }

  /** halda WASM vlákna (MB) podle háčku `grow` – aktuální i uprostřed operace */
  get wasmMB(): number {
    return Atomics.load(this.memView, 0);
  }
  /** zásah hlídače, který vlákno ukončil (null = běží nebo skončilo řádně) */
  get interruption(): Interruption | null {
    return this.terminating;
  }

  private polls = 0;
  /** běh zastavila docházející paměť stroje, ne `--max-mem` */
  private starved: { freeMB: number; usedMB: number } | null = null;

  private pollMem() {
    if (this.dead) return;
    const wasm = this.wasmMB;
    const rss = this.o.rssGuard ? process.memoryUsage.rss() / 1048576 : 0;
    const used = this.o.rssGuard ? Math.max(rss, wasm) : wasm + this.lastMem.jsMB;
    if (this.cur) this.cur.peak = Math.max(this.cur.peak, used);
    // vlna 26 (M1, N19-04): paměť stroje berou i jiné programy – zastavit dřív, než běh zabije systém (kód 137, bez hlášky)
    if (this.o.rssGuard && this.cur && ++this.polls % 3 === 0) {
      const free = (this.o.freeMB ?? freeMemoryMB)();
      if (machineStarved(free, used)) {
        this.starved = { freeMB: free, usedMB: Math.round(used) };
        return void this.kill("memory", `rss ${Math.round(rss)} MB, machine free ${free} MB`);
      }
    }
    if (this.o.maxMemMB > 0 && used > this.o.maxMemMB) void this.kill("memory", this.o.rssGuard && rss >= wasm ? `rss ${Math.round(rss)} MB` : `wasm ${wasm} MB + js ${this.lastMem.jsMB} MB`);
  }

  get busy(): boolean {
    return !!this.cur;
  }

  private onMessage(m: FromJob) {
    const c = this.cur;
    switch (m.t) {
      case "ready":
        this.lastMem = m.mem;
        this.readyResolve({ ms: m.ms, mem: m.mem });
        this.o.onEvent?.({ t: "ready", ms: m.ms, mem: m.mem });
        this.checkMem(m.mem);
        return;
      case "fatal":
        this.readyReject(new Error(m.error));
        void this.kill("crash", m.error);
        return;
      case "selftest": {
        const w = this.selftestWait.get(m.id);
        this.selftestWait.delete(m.id);
        w?.(m.result);
        return;
      }
    }
    if (!c || ("id" in m && m.id !== c.id)) {
      if (m.t === "failed") this.selftestWait.get(m.id)?.(new Error(m.error));
      return;
    }
    if (m.t === "op-start" || m.t === "op-end" || m.t === "progress") c.movedAt = Date.now();
    switch (m.t) {
      case "op-start":
        c.inFlight = { line: m.line, op: m.op, at: Date.now() };
        c.phase = undefined;
        c.progress = undefined;
        c.progressAt = undefined;
        this.o.onEvent?.({ t: "op-start", line: m.line, op: m.op, at: c.inFlight.at });
        break;
      case "op-end":
        c.entries.push(...m.entries);
        for (const f of m.files) {
          const at = c.files.findIndex((x) => x.name === f.name);
          if (at < 0) c.files.push(f);
          else c.files[at] = f;
        }
        if (m.line !== null) c.ops.push({ line: m.line, op: m.op, ms: m.ms });
        c.inFlight = null;
        this.lastMem = m.mem;
        c.peak = Math.max(c.peak, m.mem.rssMB, m.mem.heapMB);
        this.o.onEvent?.({ t: "op-end", line: m.line, op: m.op, ms: m.ms, mem: m.mem, entries: m.entries, files: m.files });
        this.checkMem(m.mem);
        break;
      case "progress":
        trackProgress(c, m);
        c.progressAt = Date.now();
        if (m.note) this.o.onEvent?.({ t: "note", text: m.note });
        this.o.onEvent?.({ t: "progress", op: m.op, index: m.index, total: m.total, name: m.name, ...(m.phase ? { phase: m.phase } : {}) });
        break;
      case "snap":
        c.snap = { line: m.line, session: m.session, doc: m.doc };
        break;
      case "run":
        c.run = m.run;
        break;
      case "done":
        this.lastMem = m.mem;
        this.finish({ kind: "done", report: m.report, files: m.files, ...(m.session ? { session: m.session } : {}) });
        break;
      case "failed":
        this.finish({ kind: "failed", error: m.error });
        break;
    }
  }

  /** paměť po operaci: `run` = max(RSS procesu, halda WASM); `serve` = halda WASM + halda JS vlákna */
  private checkMem(mem: Mem) {
    if (!(this.o.maxMemMB > 0)) return;
    const used = this.o.rssGuard ? Math.max(mem.rssMB, mem.heapMB) : mem.heapMB + mem.jsMB;
    if (used > this.o.maxMemMB) void this.kill("memory", `${used} MB`);
  }

  private finish(o: Outcome) {
    const c = this.cur;
    if (!c) return;
    this.cur = null;
    if (c.timer) clearTimeout(c.timer);
    c.settle(o);
  }

  /** složí protokol z posledního stavu, který vlákno poslalo, a doplní ✗ zásahu hlídače */
  compose(kind: Interruption, detail: string): RunReport | null {
    const c = this.cur;
    if (!c) return null;
    setLang(c.call.lang);
    const rb = new ReportBuilder({ lang: c.call.lang, lines: scriptLines(c.req.script), strict: !!c.req.strict });
    for (const e of c.entries) rb.add(e);
    for (const op of c.ops) rb.op(op.line, op.op, op.ms);
    const line = c.inFlight?.line ?? null;
    const starved = kind === "memory" ? this.starved : null;
    const head = starved ? tr("stroji docházela paměť (volných {0} MB, běh používal {1} MB) – běh se zastavil sám, jinak by ho ukončil systém bez hlášky (kód 137)", starved.freeMB, starved.usedMB) : null;
    const more = starved ? tr(" – ukončete jiné výpočty, pouštějte je po jednom (mcad davka) a běh zopakujte") : kind === "memory" && this.o.maxMemMB ? retryMemoryHint(this.o.maxMemMB, c.peak, freeMemoryMB()) : "";
    const args = kind === "timeout" ? [c.call.timeoutSec] : kind === "memory" ? [this.o.maxMemMB] : kind === "crash" ? [detail] : [];
    // poslední fáze a průběh rozpracované operace: „časový limit 10 s vypršel (ve fázi: přestavba modelu, 2/2)“ + data.phase /
    // data.progress (vlna 22 kolo 6, bod 22h – dřív jen op a detail, nebylo vidět, co běželo)
    const where = phaseInfo(c);
    const sess = c.req.out.kind === "dir" ? `${c.req.out.dir.replace(/[\\/]+$/, "")}/session.mcad-ws` : "session.mcad-ws";
    // kolo 19 (N19-05): poslední operace, čas v ní, od posledního posunu, poslední použitelný soubor
    const stall = kind === "crash" ? null : stallDetail(c, Date.now(), sess);
    const keeps = kind !== "crash" && c.progress?.op === "asmParts" && c.req.out.kind === "dir" && !c.req.recompute ? tr(" – hotové díly jsou uložené, další běh se stejnou výstupní složkou postaví jen zbytek") : "";
    const saved = savedBefore(c.files, c.entries); // AU28-11: co z běhu zůstalo platné
    rb.code(INTERRUPTION_CODE[kind], {
      line,
      args,
      ...(where || stall || more || saved || keeps ? { text: `${head ?? codeText(INTERRUPTION_CODE[kind], ...args)}${where?.text ?? ""}${keeps}${saved ? ` – ${saved.text}` : ""}${stall?.text ?? ""}${more}` } : {}),
      data: { op: c.inFlight?.op ?? null, detail, ...(where ? { phase: where.phase, ...(where.progress ? { progress: where.progress } : {}) } : {}), ...(stall ? { stall: stall.data } : {}), ...(saved ? { saved: saved.data } : {}) },
    });
    rb.memory(c.peak);
    // identita běhu: zrušený / přerušený běh = „zrušeno“, limit / pád = „chyba“ (vlna 22, bod 12)
    const runId = c.run?.id ?? c.req.runId;
    if (runId) rb.run = { id: runId, inputRev: c.run?.inputRev ?? "-", state: kind === "cancelled" || kind === "interrupted" ? "cancelled" : "error" };
    const files = c.files.map((f) => ({ ...f, run: "fail" as const }));
    // kolo 16 (CLI16-03): J a P i po zásahu (dokument ze snímku), Σ docs = dokument snímku, P = jak pokračovat (--resume)
    const docs = c.snap ? [{ ref: "d0", name: c.snap.doc.name, kind: c.snap.doc.kind ?? "part", main: true }] : [];
    return interruptedState(rb.finish({ docs, files, ms: Date.now() - c.t0 }), c.snap, c.req.script, !!c.req.resume, sess, kind === "crash");
  }

  /** zásah hlídače: ukončí vlákno (přeruší i běžící volání WASM) a uzavře běžící požadavek */
  async kill(kind: Interruption, detail: string): Promise<void> {
    if (this.dead || this.terminating) return;
    this.terminating = kind;
    const report = this.compose(kind, detail);
    if (report) this.finish({ kind, report, detail, ...(this.cur?.snap && this.cur.req.out.kind === "dir" ? { session: this.cur.snap.session } : {}) });
    this.readyReject(new Error(`${INTERRUPTION_CODE[kind]}: ${detail}`));
    // čekající selftest se dozví důvod zásahu (ne „exit code 1“ z terminate)
    for (const w of this.selftestWait.values()) w(new Error(`${INTERRUPTION_CODE[kind]}: ${detail}`));
    this.selftestWait.clear();
    await this.worker.terminate().catch((bug0) => quiet(bug0, "watchdog.kill", undefined));
  }

  private die(kind: Interruption, detail: string) {
    if (this.dead) return;
    this.dead = true;
    this.deadReason = detail;
    if (this.poll) clearInterval(this.poll);
    const report = this.compose(kind, detail);
    if (report) this.finish({ kind, report, detail, ...(this.cur?.snap && this.cur.req.out.kind === "dir" ? { session: this.cur.snap.session } : {}) });
    this.readyReject(new Error(detail));
    for (const w of this.selftestWait.values()) w(new Error(detail));
    this.selftestWait.clear();
    this.o.onEvent?.({ t: "dead", reason: detail });
  }

  /** Běh skriptu ve vlákně; vlákno musí být volné. Limit času běží od `call.deadline` (CLI: od startu vlákna). */
  run(req: JobRequest, call: RunCall): Promise<Outcome> {
    if (this.cur) throw new Error("JobThread: busy");
    return new Promise<Outcome>((settle) => {
      const c: Current = { id: ++seq, req, call, entries: [], files: [], ops: [], inFlight: { line: null, op: "init", at: Date.now() }, peak: this.lastMem.rssMB, t0: Date.now(), settle };
      this.cur = c;
      if (this.dead) {
        const report = this.compose(this.terminating ?? "crash", this.deadReason || "dead");
        this.finish({ kind: this.terminating ?? "crash", report: report!, detail: this.deadReason });
        return;
      }
      const arm = (at: number) => {
        c.timer = setTimeout(() => {
          const next = nextDeadline(call, Math.max(c.t0, c.movedAt ?? 0), Date.now());
          if (next !== null && this.cur === c) return arm(next);
          void this.kill("timeout", `${call.timeoutSec} s`);
        }, Math.max(0, at - Date.now()));
      };
      if (call.deadline !== null) arm(call.deadline);
      this.ready.then(
        () => {
          if (this.cur !== c) return;
          c.inFlight = null;
          const msg: ToJob = { t: "run", id: c.id, req: call.deadline !== null && call.extendTo === undefined ? { ...req, until: call.deadline } : req };
          this.worker.postMessage(msg);
        },
        (bug0) => quiet(bug0, "watchdog.run", undefined),
      );
    });
  }

  /** `mcad selftest` ve vlákně (jádro, písma, odkaz, smoke test příkladů); limit času = zásah hlídače (kód 5) */
  async selftest(timeoutMs: number): Promise<SelftestResult> {
    await this.ready;
    const id = ++seq;
    return new Promise<SelftestResult>((resolve, reject) => {
      const timer = timeoutMs > 0 ? setTimeout(() => void this.kill("timeout", `${Math.round(timeoutMs / 1000)} s`), timeoutMs) : null;
      this.selftestWait.set(id, (r) => {
        if (timer) clearTimeout(timer);
        if (r instanceof Error) reject(r);
        else resolve(r);
      });
      const msg: ToJob = { t: "selftest", id };
      this.worker.postMessage(msg);
    });
  }

  /** Ctrl+C / SIGTERM */
  interrupt(): Promise<void> {
    return this.kill("interrupted", "SIGINT");
  }

  /** zrušení běžící úlohy klientem (`mcad serve` `DELETE /run/<id>`): ✗ run.cancelled, vlákno se ukončí */
  cancel(): Promise<void> {
    return this.kill("cancelled", "cancel");
  }

  /** řádné ukončení volného vlákna */
  async close(): Promise<void> {
    if (this.dead) return;
    this.terminating = this.terminating ?? "interrupted";
    if (this.poll) clearInterval(this.poll);
    const done = new Promise<void>((res) => this.worker.once("exit", () => res()));
    try {
      const msg: ToJob = { t: "close" };
      this.worker.postMessage(msg);
    } catch (bug0) {
      noteBug(bug0, "watchdog.close");
      /* vlákno už neběží */
    }
    const t = setTimeout(() => void this.worker.terminate(), 2000);
    await done;
    clearTimeout(t);
  }
}
