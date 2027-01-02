/**
 * Dlouhá úloha (vlna 28, AG28-06): záznam na disku. Nástroj podle výsledku může počítat déle, než cizí agent na jednu odpověď
 * čeká – počítá ho proto vlastní proces a odpověď nese číslo úlohy. Kdokoli se stejnou výstupní složkou (další volání, nový
 * proces po pádu) úlohu podle čísla najde, dočká se jí, nebo ji po výpadku nechá pokračovat.
 *
 * `<out>/.ulohy/<číslo>/`: `zadani.json` (nemění se) · `stav.json` (píše jen platný pokus) · `pokus-N` (kdo pokus smí spustit)
 * · `denik.jsonl` + `relace-N` (hotové kroky a stav dokumentu po nich, journal.ts) · `vysledek.json` · `beh.log`.
 * Úloha je hotová, jedině když je `vysledek.json` celý na disku a stav to říká – nic jiného se za hotové nevydá.
 */
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { McpArgs } from "../cli/args";
import { pidSpace, runAlive } from "../w26pohyb/run-alive";
import type { OutcomeTool } from "../w28agenti/names";
import { noteBug } from "../w28hlaseni/quiet";
import type { WorkState } from "../w28vazba/prubeh";

export const TASKS_DIR = ".ulohy";
/** tep pracovního procesu a doba, po které se bez tepu bere za mrtvý (i zombie a jiný proces se stejným číslem) */
export const BEAT_MS = 2000;
const STALE = 30_000;
/** spuštěný proces se musí ozvat do */
const BIRTH = 20_000;
/** dokončené úlohy se drží týden */
const KEEP = 7 * 86_400_000;

export type TaskRequest = { v: 1; id: string; tool: OutcomeTool; input: Record<string, unknown>; key: string; cwd: string; args: McpArgs; /** rozdělaná zakázka serveru MCP, nad kterou nástroj pracuje */ current?: { cwd: string; out: string; project?: string } };
export type TaskState = {
  id: string;
  tool: OutcomeTool;
  status: "running" | "done" | "failed" | "cancelled";
  created: string;
  ended?: string;
  attempt: number;
  /** pokusy za sebou, které nedošly dál než ten předchozí */
  stuck: number;
  reached: number;
  pid: number;
  space: string;
  at: string;
  /** poslední posun výpočtu */
  moved: string;
  /** dokončené kroky a právě běžící řádek kroku */
  steps: number;
  line?: number;
  lines?: number;
  what?: string;
  /** ZV28-03: průběh právě běžící operace v době `at` (w28vazba/prubeh.ts) */
  work?: WorkState;
  /** hotové soubory a odkazy, než úloha skončí (AU28-11) */
  ready?: string[];
  /** složka, do které úloha píše (nikdo jiný do ní zatím nesmí) */
  dir: string | null;
};
export type StoredResult = { text: string; isError?: boolean; agent?: unknown; pLine?: string; structured?: Record<string, unknown>; images?: string[]; task?: string; /** složka balíku, který se má stát zakázkou serveru */ adopt?: string };

export const tasksRoot = (out: string): string => path.join(out, TASKS_DIR);
export const taskDir = (out: string, id: string): string | null => (/^U-[0-9a-z-]{4,40}$/i.test(id) ? path.join(tasksRoot(out), id) : null);

export function writeJson(file: string, v: unknown): void {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(v), { mode: 0o600 });
  fs.renameSync(tmp, file);
}
function readJson<T>(file: string): T | null {
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch (bug0) {
    noteBug(bug0, "w28uloha.readJson");
    return null;
  }
}
export const readRequest = (dir: string) => readJson<TaskRequest>(path.join(dir, "zadani.json"));
export const readState = (dir: string) => readJson<TaskState>(path.join(dir, "stav.json"));
export const readResult = (dir: string) => readJson<StoredResult>(path.join(dir, "vysledek.json"));
export const writeState = (dir: string, s: TaskState) => writeJson(path.join(dir, "stav.json"), s);
export const stopAsked = (dir: string) => fs.existsSync(path.join(dir, "stop"));

export function alive(s: TaskState, now = Date.now()): boolean {
  const age = now - Date.parse(s.at);
  if (s.pid === 0) return age < BIRTH;
  return age < STALE && runAlive(s, now);
}

/** úlohy složky, nejnovější první */
export function listTasks(out: string): { dir: string; state: TaskState }[] {
  const root = tasksRoot(out);
  if (!fs.existsSync(root)) return [];
  return fs
    .readdirSync(root)
    .flatMap((id) => {
      const dir = taskDir(out, id);
      const state = dir && readState(dir);
      return state ? [{ dir, state }] : [];
    })
    .sort((a, b) => b.state.created.localeCompare(a.state.created));
}

/** běžící úloha, která právě píše do složky `dir` */
export const taskHolding = (out: string, dir: string): TaskState | null => listTasks(out).find((t) => t.state.status === "running" && t.state.dir === path.resolve(dir))?.state ?? null;

export function createTask(out: string, r: Omit<TaskRequest, "v" | "id" | "key">, holds: string | null): { dir: string; state: TaskState; joined: boolean } | { busy: string } {
  const key = createHash("sha256").update(JSON.stringify([r.tool, r.input, r.cwd, r.current ?? null])).digest("hex");
  const all = listTasks(out);
  // stejné volání znovu (klient odpověď nedostal) = připojit se k běžící úloze, ne počítat dvakrát
  const same = all.find((t) => t.state.status === "running" && readRequest(t.dir)?.key === key);
  if (same) return { ...same, joined: true };
  const other = holds && all.find((t) => t.state.status === "running" && t.state.dir === path.resolve(holds));
  if (other) return { busy: other.state.id };
  // čerstvě založená úloha tep ještě nemá – rozhoduje i čas založení
  for (const t of all) if (Date.now() - Math.max(Date.parse(t.state.created), Date.parse(t.state.ended ?? t.state.at)) > KEEP) fs.rmSync(t.dir, { recursive: true, force: true });
  const now = new Date().toISOString();
  const id = `U-${now.slice(5, 16).replace(/\D/g, "")}-${randomBytes(3).toString("hex")}`;
  const dir = taskDir(out, id)!;
  fs.mkdirSync(dir, { recursive: true });
  writeJson(path.join(dir, "zadani.json"), { v: 1, id, key, ...r } satisfies TaskRequest);
  const state: TaskState = { id, tool: r.tool, status: "running", created: now, attempt: 0, stuck: 0, reached: -1, pid: 0, space: pidSpace(), at: new Date(0).toISOString(), moved: now, steps: 0, dir: holds && path.resolve(holds) };
  writeState(dir, state);
  return { dir, state, joined: false };
}

/** právo spustit pokus `n` dostane jen jeden z těch, kdo se na úlohu ptají */
export function claim(dir: string, n: number): boolean {
  try {
    fs.closeSync(fs.openSync(path.join(dir, `pokus-${n}`), "wx"));
    return true;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
    return false;
  }
}

/** po konci zůstane jen zadání, stav a výsledek */
export function sweep(dir: string): void {
  for (const n of fs.readdirSync(dir)) if (/^(?:pokus-|relace-|denik\.|stop$)/.test(n) || n.endsWith(".tmp")) fs.rmSync(path.join(dir, n), { force: true });
}
