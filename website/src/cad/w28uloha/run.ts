/** Spuštění, hlídání a čekání na dlouhou úlohu (vlna 28, AG28-06). Úloha běží v odděleném procesu, konec volajícího ji nezastaví. */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Io } from "../cli/main";
import { tr } from "../i18n";
import { pidSpace } from "../w26pohyb/run-alive";
import { noteBug } from "../w28hlaseni/quiet";
import { workJson, workLine, workText } from "../w28vazba/prubeh";
import { alive, claim, readResult, readState, stopAsked, sweep, writeJson, writeState, type StoredResult, type TaskState } from "./store";

/** vnitřní příkaz pracovního procesu: `mcad __uloha <složka> <pokus>` */
export const TASK_CMD = "__uloha";
/** kolik pokusů za sebou smí skončit, aniž by se úloha pohnula */
const MAX_STUCK = 4;
/** úlohu ve vlastním procesu umí jen hotový svazek CLI (ne zdroje v testech) */
export const canDetach = (entry: string): boolean => /\.mjs$/.test(entry);

/** další pokus, pokud žádný neběží */
function ensureRunning(dir: string, io: Pick<Io, "entry" | "env">): void {
  const s = readState(dir);
  if (!s || s.status !== "running" || (s.attempt > 0 && alive(s))) return;
  if (stopAsked(dir)) return end(dir, s, "cancelled", { text: tr("Úloha {0} je zrušená, nic hotového nevydala.", s.id), isError: true });
  if (s.stuck >= MAX_STUCK) {
    const text = tr("Úloha {0} se nedokončila: její proces {1}× po sobě skončil dřív, než dopočítal další krok. Zadání zmenši nebo rozděl, případně spusť mcad v terminálu, který dlouhé procesy neukončuje.", s.id, s.stuck);
    return end(dir, s, "failed", { text, isError: true, structured: { status: "failed" } });
  }
  const n = s.attempt + 1;
  if (!claim(dir, n)) return;
  writeState(dir, { ...s, attempt: n, pid: 0, space: pidSpace(), at: new Date().toISOString() });
  const log = fs.openSync(path.join(dir, "beh.log"), "a");
  const entry = io.entry.startsWith("file:") ? fileURLToPath(io.entry) : io.entry;
  const c = spawn(process.execPath, [entry, TASK_CMD, dir, String(n)], { detached: true, stdio: ["ignore", log, log], windowsHide: true, env: io.env as NodeJS.ProcessEnv });
  c.on("error", (e) => noteBug(e, "w28uloha.spawn"));
  c.unref();
  fs.closeSync(log);
}

/** konec úlohy: nejdřív celý výsledek, teprve potom stav */
export function end(dir: string, s: TaskState, status: Exclude<TaskState["status"], "running">, r: StoredResult): void {
  writeJson(path.join(dir, "vysledek.json"), r);
  writeState(dir, { ...s, status, ended: new Date().toISOString(), pid: 0 });
  sweep(dir);
}

/** čeká na konec nejdéle `sec` (Infinity = do konce); mrtvý proces mezitím nechá pokračovat */
export async function waitTask(dir: string, io: Pick<Io, "entry" | "env">, sec: number, each?: (s: TaskState) => boolean | void): Promise<TaskState | null> {
  const until = Date.now() + sec * 1000;
  for (;;) {
    ensureRunning(dir, io);
    const s = readState(dir);
    if (!s || s.status !== "running" || Date.now() >= until || each?.(s) === false) return s;
    await new Promise((r) => setTimeout(r, Math.min(250, Math.max(1, until - Date.now()))));
  }
}

/** zruší úlohu; hotovou nechá být */
export async function stopTask(dir: string, io: Pick<Io, "entry" | "env">): Promise<TaskState | null> {
  const s = readState(dir);
  if (!s || s.status !== "running") return s;
  fs.writeFileSync(path.join(dir, "stop"), "");
  if (s.pid > 0 && s.space === pidSpace() && alive(s)) {
    try {
      process.kill(s.pid, "SIGTERM");
    } catch (bug0) {
      noteBug(bug0, "w28uloha.stop"); // skončil mezitím sám
    }
  }
  return waitTask(dir, io, 10);
}

const secs = (iso: string) => Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
/** odpověď na běžící úlohu: vždy výslovně NENÍ HOTOVO; `how` = čím se zeptat znovu */
export function runningText(s: TaskState, how: string): string {
  const at = s.lines ? tr("řádek {0} z {1}", s.line ?? 0, s.lines) + (s.what ? `: ${s.what}` : "") : tr("příprava");
  return [
    tr("Úloha {0} ({1}) ještě běží – NENÍ HOTOVO, zatím nic nepředávej.", s.id, s.tool),
    ...(s.work ? [workText(s.work), workLine(s.work)] : []),
    tr("Průběh: {0} hotových kroků, teď {1}; běží {2} s, poslední posun před {3} s.", s.steps, at, secs(s.created), secs(s.moved)) + (s.attempt > 1 ? ` ${tr("Po výpadku navázala ({0}. pokus).", s.attempt)}` : ""),
    ...(s.ready?.length ? [tr("Hotovo už teď (úloha dál kontroluje a počítá):"), ...s.ready.map((x) => `  ✓ ${x}`)] : []),
    how,
  ].join("\n");
}
export const runningJson = (s: TaskState, next?: Record<string, unknown>): Record<string, unknown> => ({
  status: "running",
  finished: false,
  task: { id: s.id, tool: s.tool, steps_done: s.steps, ...(s.lines ? { line: s.line ?? 0, lines: s.lines, ...(s.what ? { command: s.what } : {}) } : {}), elapsed_s: secs(s.created), last_progress_s: secs(s.moved), attempt: s.attempt },
  ...(s.work ? { progress: workJson(s.work) } : {}),
  ...(s.ready?.length ? { ready: s.ready } : {}),
  ...(next ? { next } : {}),
});

/** výsledek hotové úlohy; bez souboru výsledku se nic hotového netvrdí */
export function resultOf(dir: string, s: TaskState): StoredResult {
  const r = readResult(dir);
  if (!r) return { text: tr("Úloha {0} nemá uložený výsledek – spusť zadání znovu.", s.id), isError: true, structured: { status: "failed" } };
  return { ...r, structured: { ...(r.structured ?? {}), ...(s.status === "cancelled" ? { status: "cancelled" } : {}), task: { id: s.id, tool: s.tool, elapsed_s: Math.round((Date.parse(s.ended ?? s.at) - Date.parse(s.created)) / 1000), attempts: s.attempt } } };
}
