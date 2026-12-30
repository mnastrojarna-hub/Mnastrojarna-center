/**
 * Dlouhé úlohy v příkazové řádce (vlna 28, AG28-06). Příkaz sám čeká do konce; když ho hostitel mezitím ukončí, úloha počítá dál
 * a `mcad stav <číslo>` vrátí průběh nebo výsledek. `--wait N` = odpovědět nejpozději za N s, kód 7 = ještě běží.
 */
import fs from "node:fs";
import path from "node:path";
import { DEFAULTS, type McpArgs, type TaskArgs } from "../cli/args";
import { prepareOutDir } from "../cli/file-sink";
import type { Io } from "../cli/main";
import { tr } from "../i18n";
import type { OutcomeTool } from "../w28agenti/names";
import { canDetach, resultOf, runningJson, runningText, stopTask, waitTask } from "./run";
import { createTask, listTasks, readState, taskDir, type TaskState } from "./store";

export const EXIT_RUNNING = 7;
type Opts = { json: boolean; wait?: number; out: string };

const how = (s: TaskState, o: Opts) => tr("Zeptej se znovu: mcad stav {0} – vrátí průběh, nebo hotový výsledek. Zadání znovu neposílej.", `${s.id}${o.out === DEFAULTS.out ? "" : ` --out "${o.out}"`}`);

async function follow(dir: string, io: Io, o: Opts): Promise<number> {
  let shown = Date.now() - 25_000; // číslo úlohy vypíše už po 5 s, dál každých 30 s
  let stop = false;
  // Ctrl+C = člověk výpočet nechce; jiný signál posílá hostitel po svém limitu a úloha běží dál
  const off = io.onSignal?.((sig) => (sig === "SIGINT" ? (stop = true) : process.exit(EXIT_RUNNING)));
  let s = await waitTask(dir, io, o.wait ?? Infinity, (x) => {
    if (Date.now() - shown > 30_000) {
      shown = Date.now();
      io.stderr(runningText(x, how(x, o)));
    }
    return !stop;
  });
  if (stop) s = await stopTask(dir, io);
  off?.();
  if (!s) return 3;
  if (s.status === "running") {
    io.stdout(o.json ? JSON.stringify(runningJson(s, { command: `mcad stav ${s.id}` })) : runningText(s, how(s, o)));
    return EXIT_RUNNING;
  }
  const r = resultOf(dir, s);
  io.stdout(o.json ? JSON.stringify(r.structured) : r.text);
  if (s.status !== "done") return stop ? 130 : 1;
  return r.task ? (r.task === "done" ? 0 : r.task === "needs_confirmation" ? 2 : 1) : r.isError ? 1 : 0;
}

/** nástroj podle výsledku jako úloha; null = tady vlastní proces spustit nejde */
export async function outcomeTask(tool: OutcomeTool, input: Record<string, unknown>, args: McpArgs, io: Io, o: Opts): Promise<number | null> {
  if (!canDetach(io.entry)) return null;
  const out = prepareOutDir(path.resolve(io.cwd, args.out));
  const t = createTask(out, { tool, input, cwd: io.cwd, args }, tool === "repair_drawing" ? path.resolve(io.cwd, typeof input.dir === "string" ? input.dir : args.out) : null);
  if ("busy" in t) {
    io.stderr(tr("Na této zakázce právě pracuje úloha {0} – počkej na její výsledek: mcad stav {0} (zrušit: mcad stav {0} --stop).", t.busy));
    return 3;
  }
  return follow(t.dir, io, o);
}

/** `mcad stav [číslo] [--wait N] [--stop]` */
export async function cmdTask(a: TaskArgs, io: Io): Promise<number> {
  const out = path.resolve(io.cwd, a.out);
  const dir = a.id ? taskDir(out, a.id) : (listTasks(out)[0]?.dir ?? null);
  if (!dir || !fs.existsSync(dir) || !readState(dir)) {
    io.stderr(a.id ? tr("Úloha „{0}“ ve složce {1} není{2}", a.id, out, "") : tr("Ve složce {0} žádná úloha není.", out));
    return 3;
  }
  if (a.stop) await stopTask(dir, io);
  return follow(dir, io, { json: a.json, out: a.out, ...(a.wait !== undefined ? { wait: a.wait } : {}) });
}
