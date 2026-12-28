/**
 * Vlna 25 kolo 18 (stopa obejit, OB18-09): tvrdě ukončený běh (SIGKILL, OOM, časový limit hostitele) už neztratí ✗ ani
 * zádrhel. `mncad run` průběžně zapisuje rozběhnutý běh (PID, poslední řádek a operaci, kódy ✗ a texty `nahlásit`) –
 * v zakázce do schránky mimo složku agenta (`vault.ts` → `runs`), mimo zakázku do `<out>/.mncad-beh.json`. Řádný konec
 * záznam smaže. Další volání `mncad` (run, report, end, overit…) najde záznam s mrtvým procesem a zařadí `run.killed`
 * (poslední řádek, operace, kódy ✗) a zádrhele jako `report.friction` – stejnou frontou jako ostatní hlášení.
 */
import fs from "node:fs";
import path from "node:path";
import { fingerprint } from "../auto-report";
import { tr } from "../i18n";
import { CAD_ISSUE_LIMITS, type CadIssueReport } from "../issue-report";
import { redactSentence } from "../w25hlas16/redact";
import { fpKey, jobForOut, readVault, updateVault, type VaultRun } from "./vault";
import { pidSpace, runAlive } from "../w26pohyb/run-alive";
import { killedMemoryHint } from "../w25vykres19/mem-budget";
import { noteBug } from "../w28hlaseni/quiet"; // kolo 19 (N19-04)

export const RUN_KILLED = "run.killed";
export const RUN_FILE = ".mncad-beh.json";

type Ev = { t: string; line?: number | null; op?: string; phase?: string; index?: number; total?: number; entries?: readonly { level: string; code?: string; line: number | null; text: string; data?: unknown }[] };

/** kolik posledních řádků výsledků dokončených operací záznam drží (jen místně, pro výpis po zabití běhu) */
export const TAIL_LINES = 40;
const TAIL_CHARS = 300;
const MARK: Record<string, string> = { ok: "✓", error: "✗", warn: "⚠", note: "ℹ", measure: "=" };

/** běží proces záznamu? (PID ve stejném prostoru procesů, jinak čerstvost značky – vlna 26 N20-07) */
const alive = runAlive;

function readLocal(out: string): Record<string, VaultRun> {
  try {
    const v = JSON.parse(fs.readFileSync(path.join(out, RUN_FILE), "utf8")) as Record<string, VaultRun>;
    return v && typeof v === "object" ? v : {};
  } catch (bug0) {
    noteBug(bug0, "run-record.readLocal");
    return {};
  }
}
function writeLocal(out: string, runs: Record<string, VaultRun>): void {
  try {
    const f = path.join(out, RUN_FILE);
    if (!Object.keys(runs).length) return void fs.rmSync(f, { force: true });
    const tmp = `${f}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(runs) + "\n");
    fs.renameSync(tmp, f);
  } catch (bug0) {
    noteBug(bug0, "run-record.writeLocal");
    /* záznam běhu je pojistka */
  }
}

export type RunRecorder = { event(e: Ev): void; /** průběžný zápis během dlouhé operace (časovač hlavního vlákna): paměť a čas v okamžiku zabití */ tick(): void; end(): void };

/** záznam rozběhnutého běhu do výstupní složky `out` */
export function runBegin(out: string): RunRecorder {
  const job = jobForOut(out);
  const pid = String(process.pid);
  const rec: VaultRun = { pid: process.pid, space: pidSpace(), started: new Date().toISOString(), at: new Date().toISOString(), line: null, op: "start", errors: [], friction: [], out: path.resolve(out) };
  let last = 0;
  const flush = () => {
    rec.at = new Date().toISOString();
    rec.rssMB = Math.max(rec.rssMB ?? 0, Math.round(process.memoryUsage().rss / 1048576)); // kolo 19 (N19-04)
    if (job) updateVault(job, (v) => void (v.runs[pid] = { ...rec, errors: rec.errors.slice(-20), friction: rec.friction.slice(-10) }));
    else {
      const all = readLocal(out);
      all[pid] = rec;
      writeLocal(out, all);
    }
    last = Date.now();
  };
  flush();
  return {
    event(e) {
      let now = false;
      if (e.t === "op-start" || e.t === "op-end") {
        rec.line = e.line ?? rec.line;
        rec.op = String(e.op ?? rec.op).slice(0, 40);
      }
      // vlna 26 (N22-13): co přesně běželo a jak dlouho – fáze, posun průběhu, začátek operace, poslední dokončený řádek
      if (e.t === "op-start") {
        rec.opAt = new Date().toISOString();
        delete rec.phase;
        delete rec.item;
      } else if (e.t === "op-end") {
        delete rec.opAt;
        delete rec.phase;
        delete rec.item;
        rec.doneLine = e.line ?? rec.doneLine ?? null;
      } else if (e.t === "progress") {
        if (e.phase) rec.phase = String(e.phase).slice(0, 40);
        if (typeof e.index === "number" && typeof e.total === "number") rec.item = `${e.index}/${e.total}`;
      }
      // výsledky dokončených operací (konec výpisu) – po zabití je další volání vypíše, aby se neztratily
      for (const x of e.entries ?? []) {
        const t = `${MARK[x.level] ?? "·"} L${x.line ?? "-"}${x.code && x.level !== "ok" ? ` ${x.code}` : ""} ${String(x.text).split("\n")[0]}`;
        (rec.tail ??= []).push(t.length > TAIL_CHARS ? `${t.slice(0, TAIL_CHARS - 1)}…` : t);
        if (rec.tail.length > TAIL_LINES) rec.tail.splice(0, rec.tail.length - TAIL_LINES);
      }
      for (const x of e.entries ?? []) {
        if (x.level === "error") {
          rec.errors.push({ code: String(x.code ?? "msg.error").slice(0, 60), line: x.line });
          now = true;
        } else if (x.code === "report.friction") {
          rec.friction.push({ text: String((x.data as { text?: unknown } | undefined)?.text ?? x.text).slice(0, 400), line: x.line });
          now = true;
        }
      }
      if (now || Date.now() - last > 1000) flush();
    },
    tick() {
      if (Date.now() - last > 1000) flush();
    },
    end() {
      if (job) updateVault(job, (v) => void delete v.runs[pid]);
      const all = readLocal(out);
      if (all[pid]) {
        delete all[pid];
        writeLocal(out, all);
      }
    },
  };
}

const secBetween = (a: string | undefined, b: string | undefined): number | null => {
  const t0 = a ? Date.parse(a) : NaN;
  const t1 = b ? Date.parse(b) : NaN;
  return Number.isFinite(t0) && Number.isFinite(t1) ? Math.max(0, Math.round((t1 - t0) / 1000)) : null;
};

/**
 * Vlna 26 (N22-13): kde a jak dlouho běh stál, když ho hostitel zabil – fáze rozběhnuté operace, posun průběhu, čas
 * v operaci a čas běhu (po poslední zápis záznamu, tj. nejvýš ~2 s před zabitím) a poslední dokončený řádek. Bez toho
 * nešlo z hlášení `run.killed` rozlišit časový limit hostitele (kulatý čas, malá paměť) od vyčerpané paměti.
 */
export function killedWhere(r: VaultRun): string {
  const inOp = secBetween(r.opAt, r.at);
  const run = secBetween(r.started, r.at);
  return [r.phase ? `phase=${r.phase.replace(/[^\p{L}\p{N}:._-]+/gu, "-")}` : "", r.item ? `item=${r.item}` : "", inOp !== null ? `in-op=${inOp}s` : "", run !== null ? `run=${run}s` : "", r.doneLine ? `done=L${r.doneLine}` : ""].filter(Boolean).join(" · ");
}

export function killedIssue(r: VaultRun, version: string): CadIssueReport {
  const codes = [...new Set(r.errors.map((e) => `${e.code}@L${e.line ?? "-"}`))].slice(0, 8).join(",") || "-";
  const where = killedWhere(r);
  return {
    kind: "blocker",
    source: "cli",
    version: version.slice(0, CAD_ISSUE_LIMITS.version),
    operation: `mncad run killed · last op=${r.op.replace(/[^\p{L}\p{N}:._-]+/gu, "-")} · L${r.line ?? "-"}`,
    expected: "a run ends with a protocol (or ✗ run.timeout / run.interrupted) and its reports reach the queue",
    actual: `${RUN_KILLED} · process ended without a protocol (SIGKILL / OOM / host timeout) · errors=${r.errors.length} ${codes} · friction=${r.friction.length}${r.rssMB ? ` · rss=${r.rssMB}MB` : ""}${where ? ` · ${where}` : ""}`.slice(0, CAD_ISSUE_LIMITS.actual),
    code: RUN_KILLED,
    ...(r.line ? { step: Math.min(r.line, CAD_ISSUE_LIMITS.step) } : {}),
  };
}

function frictionIssue(f: { text: string; line: number | null }, version: string): CadIssueReport {
  const text = redactSentence(f.text, [], CAD_ISSUE_LIMITS.expected) || "-";
  return {
    kind: "friction",
    source: "cli",
    version: version.slice(0, CAD_ISSUE_LIMITS.version),
    operation: "nahlásit · path=cli · run killed",
    expected: text,
    actual: "agent friction · recovered after the run was killed",
    code: "report.friction",
    ...(f.line ? { step: Math.min(f.line, CAD_ISSUE_LIMITS.step) } : {}),
  };
}

/**
 * mrtvé běhy ve výstupních složkách `outs`; záznamy se odeberou. `keep` (hlídač pádu, vlna 26 N22-13) = záznam zůstane
 * s poznámkou `reported`, aby další volání `mncad` ještě vypsalo výsledky dokončených řádků – ale nehlásilo podruhé.
 */
export function takeKilledRuns(outs: string[], keep = false): VaultRun[] {
  const found: VaultRun[] = [];
  const sweep = (runs: Record<string, VaultRun>): boolean => {
    let changed = false;
    for (const [k, r] of Object.entries(runs)) {
      if (alive(r) || (keep && r.reported)) continue;
      found.push({ ...r });
      if (keep) r.reported = true;
      else delete runs[k];
      changed = true;
    }
    return changed;
  };
  for (const out of [...new Set(outs.map((o) => path.resolve(o)))]) {
    const job = jobForOut(out);
    if (job && Object.values(readVault(job)?.runs ?? {}).some((r) => !alive(r))) updateVault(job, (v) => void sweep(v.runs));
    const local = readLocal(out);
    if (sweep(local)) writeLocal(out, local);
  }
  return found;
}

/**
 * Vlna 26 (hlášení agenta o velké sestavě): výsledky dokončených řádků zabitého běhu se neztratí – další volání `mncad`
 * je vypíše (jen místně na stderr, do hlášení nejdou) s tím, kde běh stál.
 */
export function killedTailLines(r: VaultRun): string[] {
  const where = killedWhere(r);
  const head = tr("ℹ {0}: zabitý běh (PID {1}) stál na L{2} ({3}){4}", RUN_KILLED, r.pid, r.line ?? "-", r.op, where ? ` · ${where}` : "");
  if (!r.tail?.length) return [head];
  return [head, tr("ℹ {0}: výsledky jeho dokončených řádků (posledních {1}) – soubory zapsané těmito řádky jsou ve výstupní složce:", RUN_KILLED, r.tail.length), ...r.tail.map((t) => `  ${t}`)];
}

/** vlna 27: operace, jejichž hotové části jsou ve výstupní složce (w27hlaseni31/journal.ts) – jak pokračovat */
export const resumeHint = (op: string): string =>
  /^(?:asm:motion|clash|check|out|export)\b/.test(op) ? tr(" – hotové části (kolize po polohách, kontrola dílů velké sestavy) zůstaly ve výstupní složce: pusťte stejný příkaz se stejným --out, dopočítá se jen zbytek") : "";

/** po tvrdém ukončení: hlášení do fronty složky běhu; vrací řádky pro stderr */
export async function reportKilledRuns(o: { env: Record<string, string | undefined>; version: string; cwd: string; outs: string[]; /** volá hlídač pádu (N22-13) */ watchdog?: boolean }): Promise<string[]> {
  if (o.watchdog) {
    const { cliReporter } = await import("../cli/auto-report-cli");
    if (!cliReporter({ env: o.env, version: o.version, dir: o.outs[0], source: "cli", cwd: o.cwd })) return []; // hlášení vypnuté: záznam nechat dalšímu volání
  }
  const runs = takeKilledRuns(o.outs, o.watchdog);
  if (!runs.length) return [];
  const { cliReporter } = await import("../cli/auto-report-cli");
  const lines: string[] = [];
  for (const r of runs) {
    if (r.reported) {
      lines.push(...killedTailLines(r), tr("ℹ {0}: předchozí běh (PID {1}) skončil bez protokolu na L{2} ({3}) – nahlásil ho už hlídač běhu", RUN_KILLED, r.pid, r.line ?? "-", r.op) + resumeHint(r.op));
      continue;
    }
    const rep = cliReporter({ env: o.env, version: o.version, dir: r.out, source: "cli", cwd: o.cwd });
    if (!rep) {
      lines.push(...killedTailLines(r));
      lines.push(tr("⚠ {0}: předchozí běh (PID {1}) skončil bez protokolu na L{2} – automatické hlášení je vypnuté, nahlaste ručně: mncad report \"{0}\"", RUN_KILLED, r.pid, r.line ?? "-"));
      continue;
    }
    rep.note(fingerprint(RUN_KILLED, r.op, o.version, fpKey(`${r.pid}>${r.started}`)), killedIssue(r, o.version));
    for (const f of r.friction) rep.note(fingerprint("report.friction", "-", o.version, fpKey(`${r.pid}>${r.started}>${f.line}>${f.text}`)), frictionIssue(f, o.version));
    const sent = await rep.flush(10);
    lines.push(...killedTailLines(r));
    lines.push(tr("⚠ {0}: předchozí běh (PID {1}) skončil bez protokolu na L{2} ({3}) – {4} ✗ a {5} zádrhel(ů) z něj je nahlášeno (odesláno {6}, ve frontě {7})", RUN_KILLED, r.pid, r.line ?? "-", r.op, r.errors.length, r.friction.length, sent, rep.pending) + killedMemoryHint(r.rssMB) + resumeHint(r.op)); // kolo 19 (N19-04): paměť
  }
  return lines;
}
