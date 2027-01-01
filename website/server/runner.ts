/**
 * Jedno spuštění úlohy (SV28-01, SV28-02): připraví složku v paměti, spustí v uzavřeném prostředí stejný program jako příkazová
 * řádka `mcad`, hlídá paměť, čas a objem výstupů, průběžně ukládá stav (po výpadku se pokračuje od něj) a výsledky zašifruje.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { StoredResult, TaskState } from "../src/cad/w28uloha/store";
import { DONE_MARK, PREVIEW_FILE } from "../src/cad/w28server/preview-name";
import type { RunReport } from "../src/cad/engine/protocol-types";
import { listFiles, pack, readInside, unpack, type Found } from "./files";
import { killTree, launch, usage, type Isolation, type JailConfig } from "./jail";
import type { Job, OutFile, Progress, Reason, Store } from "./store";

const OUT = "vysledky";
/** soubory výpočetního programu; stejné názvy hlídá test, import by do serveru vtáhl celý CAD */
export const PACKAGE_FILE = "balik.json";
export const CONTINUE_FILE = ".mcad-pokracovani.json";
export const TASKS_DIR = ".ulohy";
const IN = "vstup";
const STDOUT_MAX = 64 * 1048576;
/** soubory MCADu pro pokračování a původ – člověku se nenabízejí */
const INNER = /(?:^|\/)(?:\.[^/]*|session\.mcad-ws|mcad-reports\.json|protocol-full\.txt)(?:\/|$)/;

export type Stop = "cancel" | "pause" | "time" | "memory" | "disk";
export type End = { stop?: Stop; ok: boolean; reason?: Reason; code: number | null; signal: string | null; text: string; result: Record<string, unknown>; outs: OutFile[]; sec: number; cpuSec: number; peakMB: number; /** neodeslaná hlášení z běhu */ reports: unknown[]; /** poslední známá operace (jen druh) */ op: string; /** posunul se výpočet proti minulému spuštění? */ moved: boolean };
export type RunLimits = { memMB: number; sec: number; outMB: number };
export type RunOpts = { jail: JailConfig; isolation: Isolation; limits: RunLimits; snapMs: number; onProgress(p: Progress): void };

const json = <T>(s: string): T | null => {
  try {
    return JSON.parse(s) as T;
  } catch {
    return null;
  }
};
const readText = (root: string, rel: string, max = 8 * 1048576): string | null => {
  try {
    const parts: Buffer[] = [];
    let n = 0;
    for (const p of readInside(root, rel)) {
      n += p.length;
      if (n > max) return null;
      parts.push(p);
    }
    return Buffer.concat(parts).toString();
  } catch {
    return null;
  }
};
const readJson = <T>(root: string, rel: string): T | null => json<T>(readText(root, rel) ?? "");
const FORMAT: Record<string, string> = { stp: "step", jpeg: "jpg", htm: "html" };
const formatOf = (name: string) => {
  const e = path.extname(name).slice(1).toLowerCase();
  return FORMAT[e] ?? (e || "bin");
};

export class Run {
  readonly dir: string;
  private readonly out: string;
  private proc: ReturnType<typeof launch> | null = null;
  private stopped: Stop | null = null;
  rssMB = 0;
  peakMB = 0;
  cpuSec = 0;
  private op = "start";

  constructor(private readonly store: Store, readonly job: Job, private readonly o: RunOpts) {
    this.dir = path.join(o.jail.workDir, job.id);
    this.out = path.join(this.dir, OUT);
  }

  stop(why: Stop): void {
    this.stopped ??= why;
    if (this.proc) killTree(this.proc);
  }

  private async prepare(after: Job | null): Promise<string[]> {
    const { job, store } = this;
    fs.rmSync(this.dir, { recursive: true, force: true });
    fs.mkdirSync(path.join(this.dir, IN), { recursive: true, mode: 0o700 });
    fs.mkdirSync(this.out, { mode: 0o700 });
    for (const [i, f] of job.files.entries()) await this.write(store.parts(job, `vstup-${i}`), path.join(this.dir, IN, f.name));
    const again = store.has(job, "bod");
    if (again) {
      await unpack(store.parts(job, "bod"), this.out);
      // proces zapsaný v záznamu patří minulému spuštění: bez tohoto by se čekalo, jestli se neozve
      for (const id of this.tasks()) {
        const s = readJson<TaskState>(this.out, `${TASKS_DIR}/${id}/stav.json`);
        if (s?.status === "running") fs.writeFileSync(path.join(this.out, TASKS_DIR, id, "stav.json"), JSON.stringify({ ...s, pid: 0, space: "", at: new Date(0).toISOString() }));
      }
    } else if (after) for (const [i, f] of after.outs.entries()) if (!f.preview) await this.write(store.parts(after, `vystup-${i}`), path.join(this.out, f.name));
    const lim = ["--timeout", String(Math.max(1, Math.ceil(this.o.limits.sec))), "--max-mem", String(Math.floor(this.o.limits.memMB)), "--lang", job.spec.lang];
    if (job.spec.kind === "script") {
      fs.writeFileSync(path.join(this.dir, "skript.txt"), job.spec.script, { mode: 0o600 });
      const resumable = fs.existsSync(path.join(this.out, CONTINUE_FILE));
      const prev = after && !again && fs.existsSync(path.join(this.out, "session.mcad-ws"));
      return ["run", "skript.txt", "--out", OUT, "--files", IN, "--formats", job.spec.formats, ...(job.spec.strict ? ["--strict"] : []), ...(again && resumable ? ["--continue"] : prev ? ["--resume", `${OUT}/session.mcad-ws`] : []), "--json", "--progress", ...lim];
    }
    fs.writeFileSync(path.join(this.dir, "zadani.json"), JSON.stringify({ ...job.spec.input, ...(job.spec.tool === "repair_drawing" ? { dir: this.packDir() } : {}) }), { mode: 0o600 });
    return [job.spec.tool, "--input", "zadani.json", "--json", "--out", OUT, ...lim];
  }
  /** balík předchozí úlohy, který se má opravit */
  private packDir(): string {
    const f = listFiles(this.out).find((x) => path.posix.basename(x.rel) === PACKAGE_FILE);
    return f ? path.posix.join(OUT, path.posix.dirname(f.rel)) : OUT;
  }
  private async write(parts: Iterable<Buffer>, file: string): Promise<void> {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    const fd = fs.openSync(file, "w", 0o600);
    try {
      for (const p of parts) {
        fs.writeSync(fd, p);
        await new Promise<void>((r) => setImmediate(r));
      }
    } finally {
      fs.closeSync(fd);
    }
  }
  private tasks(): string[] {
    try {
      return fs.readdirSync(path.join(this.out, TASKS_DIR)).filter((x) => /^U-[0-9a-z-]{4,40}$/i.test(x)).sort();
    } catch {
      return [];
    }
  }

  /** otisk stavu, od kterého jde pokračovat (null = zatím žádný) */
  private point(list: readonly Found[]): string | null {
    const mark = list.filter((f) => f.rel === CONTINUE_FILE || f.rel.startsWith(`${TASKS_DIR}/`) || f.rel.endsWith(`/${CONTINUE_FILE}`)).filter((f) => !/\/(?:stav\.json|beh\.log)$/.test(f.rel));
    return mark.length ? mark.map((f) => `${f.rel}|${f.bytes}|${f.mtime}`).join("\n") : null;
  }
  private lastPoint = "";
  /** uloží složku výstupů, jen když se během čtení nezměnil bod pokračování (jinak by k němu soubory nepatřily) */
  private async snapshot(): Promise<void> {
    const list = listFiles(this.out);
    const at = this.point(list);
    if (!at || at === this.lastPoint) return;
    const w = this.store.writer(this.job, "bod");
    try {
      await pack(this.out, list.filter((f) => !f.rel.endsWith(".tmp")), w);
      if (this.point(listFiles(this.out)) !== at) return w.abort();
      w.end();
      this.lastPoint = at;
    } catch {
      w.abort(); // výpočet soubor právě přepsal; zkusí se znovu za chvíli
    }
  }

  async run(after: Job | null): Promise<End> {
    const t0 = Date.now();
    const sec = () => (Date.now() - t0) / 1000;
    const args = await this.prepare(after);
    const startPoint = this.point(listFiles(this.out));
    const chunks: Buffer[] = [];
    let size = 0;
    let doneCode: number | null = null;
    let errTail = "";
    let snapping: Promise<void> | null = null;
    const lines = this.job.spec.kind === "script" ? this.job.spec.script.split("\n").length : undefined;
    let code: number | null = null;
    let signal: string | null = null;
    if (!this.stopped) {
      const proc = (this.proc = launch(this.o.jail, this.o.isolation, this.dir, args));
      proc.stdout!.on("data", (b: Buffer) => {
        size += b.length;
        if (size <= STDOUT_MAX) chunks.push(b);
      });
      proc.stderr!.on("data", (b: Buffer) => {
        errTail = (errTail + b.toString()).slice(-16_000);
        // všechno je zapsané a odeslané; proces by ještě přes sekundu jen dokončoval odložený překlad WASM
        const end = new RegExp(`^${DONE_MARK} (\\d+)\\n$`, "m").exec(errTail);
        if (end && doneCode === null) {
          doneCode = Number(end[1]);
          errTail = errTail.replace(end[0], "");
          killTree(proc);
        }
        // „L12 feature:hole …“: řádek skriptu a druh operace
        for (const m of b.toString().matchAll(/^L(\d+) ([\w:-]+)/gm)) {
          this.op = m[2].slice(0, 40);
          this.o.onProgress({ line: Number(m[1]), ...(lines ? { lines } : {}), what: this.op, at: Date.now() });
        }
      });
      let lastSnap = Date.now();
      const look = () => {
        const u = proc.pid === undefined ? null : usage(proc.pid);
        if (u) {
          this.rssMB = u.rssMB;
          this.peakMB = Math.max(this.peakMB, u.rssMB);
          this.cpuSec = Math.max(this.cpuSec, u.cpuSec);
          if (u.rssMB > this.o.limits.memMB * 1.1 + 200) this.stop("memory"); // program má vlastní strop, tohle je pojistka zvenku
        }
        if (sec() > this.o.limits.sec + 15) this.stop("time");
        if (this.job.spec.kind === "tool") {
          const id = this.tasks()[0];
          const s = id ? readJson<TaskState>(this.out, `${TASKS_DIR}/${id}/stav.json`) : null;
          if (s) this.o.onProgress({ steps: s.steps, ...(s.line ? { line: s.line, lines: s.lines } : {}), at: Date.now() });
        }
        if (Date.now() - lastSnap >= this.o.snapMs && !snapping) {
          lastSnap = Date.now();
          if (listFiles(this.dir).reduce((n, f) => n + f.bytes, 0) > this.o.limits.outMB * 1048576) this.stop("disk");
          else snapping = this.snapshot().finally(() => (snapping = null));
        }
      };
      const watch = setInterval(look, 500);
      look();
      [code, signal] = await new Promise<[number | null, string | null]>((done) => {
        proc.once("error", () => done([null, "spawn"]));
        proc.once("close", (c, s) => done([c, s]));
      });
      clearInterval(watch);
      await snapping;
    }
    this.rssMB = 0;
    try {
      // přerušené a spadlé spuštění bude pokračovat od posledního bodu
      if (doneCode !== null && !this.stopped) [code, signal] = [doneCode, null];
      const said = json<Record<string, unknown>>(Buffer.concat(chunks).toString());
      // doběhnutý program vždy odpoví; kód 1 bez odpovědi je úloha zabitá zvenku (kód vrací obal prostředí)
      const crashed = !this.stopped && (code === null || code === 4 || code > 100 || (code <= 2 && !said));
      if (this.stopped === "pause" || crashed) await this.snapshot();
      return await this.finish(code, signal, crashed, said, errTail, sec(), startPoint);
    } finally {
      fs.rmSync(this.dir, { recursive: true, force: true });
    }
  }

  private async finish(code: number | null, signal: string | null, crashed: boolean, said: Record<string, unknown> | null, stderr: string, sec: number, startPoint: string | null): Promise<End> {
    const list = listFiles(this.out);
    const now = this.point(list);
    const base = { code, signal, sec, cpuSec: this.cpuSec, peakMB: Math.round(this.peakMB), op: this.op, reports: this.reports(list), moved: now !== null && now !== startPoint };
    const none = { text: "", result: {}, outs: [] };
    if (this.stopped === "cancel" || this.stopped === "pause") return { ...base, ...none, stop: this.stopped, ok: false };
    const reason: Reason | undefined = this.stopped ?? (crashed ? "crash" : code === 0 ? undefined : code === 1 ? "script" : code === 2 ? (this.job.spec.kind === "tool" ? undefined : "strict") : code === 3 ? "input" : code === 5 ? "time" : code === 6 ? "memory" : "crash");
    if (reason === "crash") return { ...base, ...none, ok: false, reason };
    let text: string;
    let result: Record<string, unknown>;
    if (this.job.spec.kind === "script") {
      const r = said as (RunReport & { agent?: { header?: string[] } }) | null;
      // zkrácený protokol ukazuje na úplný soubor; ten je ve výstupech
      text = r?.protocol ?? stderr.split("\n").filter((l) => l && !/^\s*(?:L[\d-]+ |build |export|jádro)/.test(l)).join("\n");
      result = r ? { ok: r.ok, counts: r.counts, docs: r.docs, entries: r.entries.filter((e) => e.level !== "ok").slice(0, 300), ...(r.stopped ? { stopped: r.stopped } : {}), ...(r.agent?.header ? { header: r.agent.header } : {}) } : {};
    } else {
      const id = this.tasks()[0];
      const r = id ? readJson<StoredResult>(this.out, `${TASKS_DIR}/${id}/vysledek.json`) : null;
      text = this.clean(r?.text ?? stderr.trim());
      result = json<Record<string, unknown>>(this.clean(JSON.stringify(r?.structured ?? said ?? {}))) ?? {};
    }
    return { ...base, ok: code === 0 && result.ok !== false, ...(reason ? { reason } : {}), text, result, outs: await this.keep(list) };
  }

  /** cesty uvnitř prostředí úlohy uživateli nic neřeknou */
  private clean(s: string): string {
    return s.replace(/\bdir=\\?"[^"]*"/g, (m) => m.replace(/dir=(\\?")[^"\\]*/, `after=$1${this.job.id}`)).replaceAll(`/job/${OUT}/`, "").replaceAll(`/job/${OUT}`, ".").replaceAll(`${this.out}/`, "").replaceAll(this.out, ".").replaceAll(`/job/${IN}/`, "").replaceAll(`${OUT}/`, "");
  }

  private reports(list: readonly Found[]): unknown[] {
    return list.filter((f) => path.basename(f.rel) === "mcad-reports.json").flatMap((f) => (readJson<{ queue?: { request?: unknown }[] }>(this.out, f.rel)?.queue ?? []).map((q) => q.request).filter(Boolean)).slice(0, 50);
  }

  /** zašifruje výsledky: nejdřív to, co patří člověku, za tím vnitřní soubory pro navazující úlohu */
  private async keep(list: readonly Found[]): Promise<OutFile[]> {
    const files = list.filter((f) => !f.rel.startsWith(`${TASKS_DIR}/`) && path.basename(f.rel) !== CONTINUE_FILE && !/\.tmp$|\.lock$/.test(f.rel));
    const inner = (f: Found) => INNER.test(f.rel);
    const outs: OutFile[] = [];
    const pic = listFiles(this.dir, 0).find((f) => f.rel === PREVIEW_FILE);
    const order = [...files.filter((x) => !inner(x)).map((f) => ({ f, root: this.out })), ...(pic ? [{ f: pic, root: this.dir }] : []), ...files.filter(inner).map((f) => ({ f, root: this.out }))];
    for (const { f, root } of order) {
      const w = this.store.writer(this.job, `vystup-${outs.length}`);
      const h = createHash("sha256");
      try {
        for (const p of readInside(root, f.rel)) {
          h.update(p);
          w.write(p);
          await new Promise<void>((r) => setImmediate(r));
        }
        w.end();
      } catch (e) {
        w.abort();
        throw e;
      }
      const preview = root === this.dir;
      outs.push({ name: f.rel, format: formatOf(f.rel), bytes: w.total, sha256: h.digest("hex"), ...(!preview && inner(f) ? { inner: true as const } : {}), ...(preview ? { preview: true as const } : {}) });
    }
    return outs;
  }
}
