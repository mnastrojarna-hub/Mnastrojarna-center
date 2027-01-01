/**
 * Výpočetní služba (SV28-01, SV28-02): přijme úlohu, zařadí ji do spravedlivé fronty, spustí, po pádu nebo restartu pokračuje
 * a po lhůtě vše smaže. Protokol HTTP i MCP jsou nad ní jen tenká vrstva.
 */
import fs from "node:fs";
import path from "node:path";
import { isOutcomeTool, outcomeSchema } from "../src/cad/w28agenti/names";
import type { Auth, Denied, Who } from "./auth";
import { AuthDown } from "./auth";
import type { Config } from "./config";
import { writeAtomic, type SealWriter } from "./crypt";
import type { Isolation, JailConfig } from "./jail";
import { Load } from "./load";
import { next, type Turns } from "./queue";
import type { Reports } from "./reports";
import { Run, SNAP_MS, type End } from "./runner";
import { JOB_ID, Store, UPLOAD_ID, type InFile, type Job, type JobSpec, type Upload } from "./store";

export type Fault = "login" | "firm" | "off" | "minutes" | "input" | "name" | "size" | "queue" | "gone" | "state" | "busy" | "db" | "closing";
export class Refused extends Error {
  constructor(readonly code: Fault, readonly detail = "") {
    super(code);
  }
}
/** vstupní soubor: obsah, dřív nahraný soubor, nebo výstup hotové úlohy */
export type FileRef = { name?: string; data?: Uint8Array; upload?: string; job?: string; file?: string };
export type Submit = { spec: JobSpec; files: FileRef[]; after?: string; minutes?: number };
export type Log = (ev: string, data?: Record<string, string | number | boolean | undefined>) => void;

const MB = 1048576;
const UPLOAD_MS = 3_600_000;
const CRASHES = 2;
const LANGS = ["cs", "en", "de"] as const;
const FORMATS = /^(?:auto|none|(?:step|pdf|dxf|dwg|svg|stl|csv|mcad)(?:,(?:step|pdf|dxf|dwg|svg|stl|csv|mcad))*)$/;
const SCRIPT_MAX = 2_000_000;

/** jméno souboru bez cesty; jiné by mohlo mířit mimo složku úlohy */
export function safeName(s: unknown): string {
  // eslint-disable-next-line no-control-regex
  if (typeof s !== "string" || !s || s.length > 120 || /[\\/\u0000-\u001f\u007f]/.test(s) || s.startsWith(".") || s.startsWith("-") || Buffer.byteLength(s) > 200) throw new Refused("name");
  return s.normalize("NFC");
}

/** zadání z požadavku → ověřené zadání */
export function specOf(b: Record<string, unknown>): JobSpec {
  const lang = (LANGS as readonly unknown[]).includes(b.lang) ? (b.lang as JobSpec["lang"]) : "cs";
  if (typeof b.tool === "string") {
    const input = (b.input ?? {}) as Record<string, unknown>;
    if (!isOutcomeTool(b.tool) || typeof input !== "object" || Array.isArray(input)) throw new Refused("input", "tool, input");
    const known = Object.keys(outcomeSchema(b.tool).properties as object);
    const bad = Object.keys(input).find((k) => !known.includes(k));
    if (bad) throw new Refused("input", bad.slice(0, 40));
    if (JSON.stringify(input).length > SCRIPT_MAX) throw new Refused("size");
    return { kind: "tool", tool: b.tool, input: plainPaths(input), lang };
  }
  if (typeof b.script !== "string" || !b.script.trim()) throw new Refused("input", "script");
  if (b.script.length > SCRIPT_MAX) throw new Refused("size");
  const formats = b.formats === undefined ? "auto" : Array.isArray(b.formats) ? b.formats.join(",") || "none" : b.formats;
  if (typeof formats !== "string" || !FORMATS.test(formats)) throw new Refused("input", "formats");
  return { kind: "script", script: b.script, formats, strict: b.strict === true, lang };
}
/** soubor je vždy ve vstupní složce úlohy, výstup vždy v její výstupní složce – cesty od klienta neplatí */
function plainPaths(input: Record<string, unknown>): Record<string, unknown> {
  const { out: _out, dir: _dir, file, ...rest } = input;
  return { ...rest, ...(file !== undefined && file !== null ? { file: `vstup/${safeName(file)}` } : {}) };
}

export class Service {
  readonly jobs = new Map<string, Job>();
  private readonly uploads = new Map<string, Upload>();
  private readonly running = new Map<string, Run>();
  private readonly turns: Turns = new Map();
  private readonly waiters = new Map<string, Set<() => void>>();
  /** minuty, které databáze ještě nepotvrdila: číslo úlohy → spotřeba */
  private unsettled: Record<string, number> = {};
  private readonly unsettledFile: string;
  private timers: ReturnType<typeof setInterval>[] = [];
  private closing = false;
  readonly store: Store;
  readonly load: Load;
  readonly started = Date.now();

  constructor(readonly c: Config, readonly auth: Auth, private readonly reports: Reports, readonly isolation: Isolation, private readonly jail: JailConfig, private readonly log: Log, private readonly snapMs = SNAP_MS, private readonly pushLoad?: (row: unknown) => Promise<void>) {
    this.store = new Store(c.masterKey, c.dataDir);
    this.load = new Load(path.join(c.dataDir, "zatez"), c.memoryMB, c.workDir);
    this.unsettledFile = path.join(c.dataDir, "k-vyuctovani.json");
    if (fs.existsSync(this.unsettledFile)) this.unsettled = JSON.parse(fs.readFileSync(this.unsettledFile, "utf8")) as typeof this.unsettled;
  }

  /** po startu: nedokončené úlohy se vrátí do fronty a pokračují od posledního bodu */
  start(): void {
    const { jobs, uploads, broken } = this.store.load();
    for (const u of uploads) this.uploads.set(u.id, u);
    let back = 0;
    for (const j of jobs) {
      this.jobs.set(j.id, j);
      if (j.status === "running") {
        j.status = "queued";
        this.store.save(j);
        back++;
      }
    }
    this.log("start", { jobs: jobs.length, resumed: back, broken, isolation: this.isolation });
    this.timers = [setInterval(() => this.safely("tick", () => this.tick()), 1000), setInterval(() => this.safely("minute", () => this.minute()), 60_000)];
    this.sweep();
    this.tick();
  }
  private safely(where: string, f: () => unknown): void {
    Promise.resolve()
      .then(f)
      .catch((e) => this.crash(where, e));
  }
  crash(where: string, e: unknown): void {
    this.log("chyba", { where, kind: (e as Error)?.name ?? "?" });
    this.reports.crash(`server ${where}`, e);
  }
  private minute(): void {
    const s = this.load.sample(this.now(), true);
    if (s.alert.length) this.log("zatez", { alert: s.alert.join(","), running: s.running, waiting: s.waiting, cpu: s.cpu_pct, mem: s.mem_mb });
    if (this.pushLoad) this.safely("zatez", () => this.pushLoad!(s).catch((e) => (e instanceof AuthDown ? undefined : Promise.reject(e))));
    this.sweep();
    this.safely("minuty", () => this.settleAll());
    void this.reports.flush();
  }
  now() {
    const waiting = [...this.jobs.values()].filter((j) => j.status === "queued");
    return { running: this.running.size, waiting: waiting.length, oldest: waiting.length ? Math.min(...waiting.map((j) => j.created)) : null };
  }

  /* ───────── kdo ───────── */
  async who(token: string | null): Promise<Who> {
    if (!token) throw new Refused("login");
    try {
      const w = await this.auth.who(token);
      if ("denied" in w) throw new Refused(w.denied);
      return w;
    } catch (e) {
      if (e instanceof AuthDown) throw new Refused("db");
      throw e;
    }
  }
  /** úloha přihlášeného; cizí a neexistující odpovídá stejně, aby se číslo nedalo zkoušet */
  find(w: Who, id: string): Job {
    const j = JOB_ID.test(id) ? this.jobs.get(id) : undefined;
    if (!j || j.firm !== w.firm || j.user !== w.user) throw new Refused("gone");
    return j;
  }
  list(w: Who): Job[] {
    return [...this.jobs.values()].filter((j) => j.firm === w.firm && j.user === w.user).sort((a, b) => b.created - a.created);
  }

  /* ───────── příjem ───────── */
  private limitMB(w: Who): number {
    return Math.min(this.c.uploadMB, w.fileMB ?? Infinity);
  }
  async upload(w: Who, name: string, body: AsyncIterable<Uint8Array>): Promise<Upload> {
    const n = safeName(name);
    const tag = this.store.tag(w.firm);
    if ([...this.uploads.values()].filter((u) => u.tag === tag).length >= this.c.queueMax) throw new Refused("queue");
    const id = this.store.newUpload(tag);
    const out = this.store.writer({ tag, id }, "vstup-0");
    try {
      for await (const p of body) {
        out.write(p);
        if (out.total > this.limitMB(w) * MB) throw new Refused("size");
      }
      out.end();
    } catch (e) {
      out.abort();
      this.store.remove({ tag, id });
      throw e;
    }
    const u: Upload = { id, tag, user: w.user, name: n, bytes: out.total, expires: Date.now() + UPLOAD_MS };
    this.store.saveUpload(u);
    this.uploads.set(id, u);
    return u;
  }

  private source(w: Who, f: FileRef): { name: string; bytes: number; parts: () => Iterable<Uint8Array> } {
    if (f.data) return { name: safeName(f.name), bytes: f.data.length, parts: () => [f.data!] };
    if (typeof f.upload === "string") {
      const u = UPLOAD_ID.test(f.upload) ? this.uploads.get(f.upload) : undefined;
      if (!u || u.tag !== this.store.tag(w.firm) || u.user !== w.user) throw new Refused("gone", "upload");
      return { name: f.name ? safeName(f.name) : u.name, bytes: u.bytes, parts: () => this.store.parts(u, "vstup-0") };
    }
    if (typeof f.job === "string") {
      const j = this.find(w, f.job);
      const i = j.outs.findIndex((o) => o.name === f.file && !o.inner);
      if (i < 0) throw new Refused("gone", "file");
      return { name: safeName(f.name ?? path.posix.basename(j.outs[i].name)), bytes: j.outs[i].bytes, parts: () => this.store.parts(j, `vystup-${i}`) };
    }
    throw new Refused("input", "files");
  }

  async submit(token: string, w: Who, s: Submit): Promise<Job> {
    if (this.closing) throw new Refused("closing");
    const firmJobs = [...this.jobs.values()].filter((j) => j.firm === w.firm && j.status === "queued");
    if (firmJobs.length >= this.c.queueMax) throw new Refused("queue");
    if (s.after !== undefined) {
      const a = this.find(w, s.after);
      if (a.status === "queued" || a.status === "running") throw new Refused("state");
    }
    if (s.spec.kind === "tool" && s.spec.tool === "repair_drawing" && !s.after) throw new Refused("input", "after");
    if (s.files.length > 50) throw new Refused("input", "files");
    const src = s.files.map((f) => this.source(w, f));
    if (new Set(src.map((x) => x.name.toLowerCase())).size !== src.length) throw new Refused("name");
    if (src.reduce((n, x) => n + x.bytes, 0) > this.limitMB(w) * MB) throw new Refused("size");
    const files: InFile[] = src.map((x) => ({ name: x.name, bytes: x.bytes }));
    const job = this.store.create(w, s.spec, files, s.after);
    let taken = 0;
    try {
      for (const [i, x] of src.entries()) await this.copy(x.parts(), this.store.writer(job, `vstup-${i}`));
      const want = Math.max(1, Math.min(this.c.jobMinutes, Math.ceil(s.minutes ?? this.c.jobMinutes)));
      let got: number | Denied;
      try {
        got = await this.auth.take(token, w, job.id, want);
      } catch (e) {
        if (e instanceof AuthDown) throw new Refused("db");
        throw e;
      }
      if (typeof got !== "number") throw new Refused(got.denied);
      job.minutes = taken = got;
      this.store.save(job);
    } catch (e) {
      this.store.remove(job);
      if (taken) this.settle(job.id, 0);
      throw e;
    }
    this.jobs.set(job.id, job);
    this.load.active(w.user, w.firm);
    this.log("prijato", { job: job.id, kind: s.spec.kind === "tool" ? s.spec.tool : "script", files: files.length, mb: Math.round(files.reduce((n, f) => n + f.bytes, 0) / MB), minutes: job.minutes });
    this.tick();
    return job;
  }
  private async copy(parts: Iterable<Uint8Array>, w: SealWriter): Promise<void> {
    try {
      for (const p of parts) {
        w.write(p);
        await new Promise<void>((r) => setImmediate(r));
      }
      w.end();
    } catch (e) {
      w.abort();
      throw e;
    }
  }

  /* ───────── fronta a běh ───────── */
  private needMB(j: Job): number {
    // malý díl zabere kolem 600 MB, velký STEP roste zhruba s desetinásobkem souboru
    return Math.min(this.c.jobMemMB, Math.max(700, j.peakMB, 600 + (12 * j.files.reduce((n, f) => n + f.bytes, 0)) / MB));
  }
  private tick(): void {
    if (this.closing) return;
    for (;;) {
      const waiting = [...this.jobs.values()].filter((j) => j.status === "queued").map((j) => ({ id: j.id, firm: j.firm, user: j.user, created: j.created, priority: j.priority, needMB: this.needMB(j), ...(j.alone ? { alone: true } : {}) }));
      const running = [...this.running.values()].map((r) => ({ id: r.job.id, firm: r.job.firm, user: r.job.user, usedMB: Math.max(r.rssMB, this.needMB(r.job)), ...(r.job.alone ? { alone: true } : {}) }));
      const pick = next(waiting, running, { slots: this.c.slots, perFirm: this.c.perFirm, memoryMB: this.c.memoryMB }, this.turns);
      if (!pick) break;
      this.turns.set(pick.firm, Date.now());
      this.begin(this.jobs.get(pick.id)!);
    }
    this.relieve();
  }
  /** úlohy spotřebovaly víc, než se čekalo: nejmladší se odloží i s rozpracovaným stavem a doběhne sama */
  private relieve(): void {
    const all = [...this.running.values()];
    if (all.length < 2 || all.reduce((n, r) => n + r.rssMB, 0) <= this.c.memoryMB) return;
    const last = all.sort((a, b) => b.job.started! - a.job.started!)[0];
    last.job.alone = true;
    last.stop("pause");
  }
  private begin(j: Job): void {
    j.status = "running";
    j.started ??= Date.now();
    j.runs++;
    this.store.save(j);
    const left = Math.max(1, j.minutes * 60 - j.usedSec);
    const run = new Run(this.store, j, {
      jail: this.jail,
      isolation: this.isolation,
      limits: { memMB: this.c.jobMemMB, sec: left, outMB: this.c.jobOutMB },
      snapMs: this.snapMs,
      onProgress: (p) => void (j.progress = { ...j.progress, ...p }),
    });
    this.running.set(j.id, run);
    this.log("beh", { job: j.id, run: j.runs, mem_limit: this.c.jobMemMB, sec: Math.round(left) });
    run
      .run(j.after ? (this.jobs.get(j.after) ?? null) : null)
      .then((e) => this.ended(j, e))
      .catch((e) => {
        this.crash("beh", e);
        this.close(j, { status: "failed", reason: "server" }, 0);
      })
      .finally(() => {
        this.running.delete(j.id);
        this.tick();
      });
  }
  private ended(j: Job, e: End): void {
    j.usedSec += e.sec;
    j.cpuSec += e.cpuSec;
    j.peakMB = Math.max(j.peakMB, e.peakMB);
    this.reports.fromJob(e.reports);
    const kind = j.spec.kind === "tool" ? j.spec.tool : "script";
    this.log("konec-behu", { job: j.id, kind, code: e.code ?? undefined, signal: e.signal ?? undefined, stop: e.stop, reason: e.reason, ms: Math.round(e.sec * 1000), cpu_ms: Math.round(e.cpuSec * 1000), mem: e.peakMB });
    if (e.stop === "pause") {
      j.status = "queued";
      return this.store.save(j);
    }
    if (e.stop === "cancel") return this.close(j, { status: "cancelled" });
    if (e.reason === "crash") {
      j.crashes = e.moved ? 1 : j.crashes + 1;
      this.reports.note("bug", "server.job-crash", `server ${kind} ${e.op}`, "úloha doběhne", `kód ${e.code ?? "-"}, signál ${e.signal ?? "-"}, pokus ${j.crashes}`);
      if (j.crashes < CRASHES && j.usedSec < j.minutes * 60) {
        j.status = "queued";
        return this.store.save(j);
      }
      // pád je naše chyba: čas se firmě nepočítá
      return this.close(j, { status: "failed", reason: "crash" }, 0);
    }
    if (e.reason === "memory" || e.reason === "disk") this.reports.note("friction", `server.job-${e.reason}`, `server ${kind} ${e.op}`, "úloha se vejde do limitu", e.reason);
    j.outs = e.outs;
    j.text = e.text;
    j.result = e.result;
    j.ok = e.ok;
    this.close(j, e.reason ? { status: "failed", reason: e.reason } : { status: "done" });
  }
  private close(j: Job, r: Pick<Job, "status" | "reason">, charge = j.usedSec): void {
    Object.assign(j, r);
    j.ended = Date.now();
    j.expires = j.ended + this.c.keepHours * 3_600_000;
    this.store.drop(j, "bod");
    this.store.save(j);
    this.load.end({ sec: j.usedSec, wait: ((j.started ?? j.ended) - j.created) / 1000, memMB: j.peakMB, status: j.status as "done", crashed: j.reason === "crash" });
    this.settle(j.id, Math.min(j.minutes, Math.ceil(charge / 60)));
    this.log("hotovo", { job: j.id, status: j.status, reason: j.reason, files: j.outs.filter((o) => !o.inner).length });
    for (const f of this.waiters.get(j.id) ?? []) f();
  }

  cancel(j: Job): void {
    if (j.status === "running") this.running.get(j.id)?.stop("cancel");
    else if (j.status === "queued") this.close(j, { status: "cancelled" });
  }
  async remove(j: Job): Promise<void> {
    this.cancel(j);
    await this.wait(j, 30_000);
    this.forget(j);
  }
  private forget(j: Job): void {
    this.store.remove(j);
    this.jobs.delete(j.id);
  }
  /** počká na konec, nejdéle `ms` */
  wait(j: Job, ms: number, gone?: AbortSignal): Promise<void> {
    if (j.ended || ms <= 0 || gone?.aborted) return Promise.resolve();
    return new Promise((done) => {
      const set = this.waiters.get(j.id) ?? new Set();
      this.waiters.set(j.id, set);
      const end = () => {
        clearTimeout(t);
        set.delete(end);
        if (!set.size) this.waiters.delete(j.id);
        gone?.removeEventListener("abort", end);
        done();
      };
      const t = setTimeout(end, ms);
      set.add(end);
      gone?.addEventListener("abort", end);
    });
  }

  /* ───────── úklid a vyúčtování ───────── */
  sweep(now = Date.now()): void {
    for (const j of [...this.jobs.values()]) if (j.expires && j.expires <= now && ![...this.jobs.values()].some((x) => x.after === j.id && !x.ended)) this.forget(j);
    for (const u of [...this.uploads.values()])
      if (u.expires <= now) {
        this.store.remove(u);
        this.uploads.delete(u.id);
      }
  }
  private settle(id: string, used: number): void {
    this.unsettled[id] = used;
    writeAtomic(this.unsettledFile, Buffer.from(JSON.stringify(this.unsettled)));
    this.safely("minuty", () => this.settleAll());
  }
  private settling = false;
  private async settleAll(): Promise<void> {
    if (this.settling) return;
    this.settling = true;
    try {
      for (let ids = Object.keys(this.unsettled); ids.length; ids = Object.keys(this.unsettled)) {
        const id = ids[0];
        if (!(await this.auth.settle(id, this.unsettled[id]))) return; // databáze neodpovídá, zkusí se za minutu
        delete this.unsettled[id];
        writeAtomic(this.unsettledFile, Buffer.from(JSON.stringify(this.unsettled)));
      }
    } finally {
      this.settling = false;
    }
  }

  /** řádné vypnutí: rozběhnuté úlohy uloží stav a po startu pokračují */
  async stop(): Promise<void> {
    this.closing = true;
    this.timers.forEach(clearInterval);
    for (const r of this.running.values()) r.stop("pause");
    for (let i = 0; i < 300 && this.running.size; i++) await new Promise((r) => setTimeout(r, 100));
    await this.reports.flush();
  }
}
