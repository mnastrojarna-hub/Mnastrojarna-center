/** Dlouhé úlohy v místním MCP (vlna 28, AG28-06): nástroj podle výsledku odpoví včas, na zbytek se ptá nástroj `stav`. */
import path from "node:path";
import type { McpArgs } from "../cli/args";
import type { McpEngine, ToolResult } from "../cli/mcp";
import { NodeMcpEngine } from "../cli/mcp";
import type { AgentState } from "../engine/agent-state";
import { tr } from "../i18n";
import type { OutcomeTool } from "../w28agenti/names";
import { packIo } from "../w28agenti/task-run";
import { canDetach, resultOf, runningJson, runningText, stopTask, waitTask } from "./run";
import { createTask, listTasks, readState, taskDir, type TaskState } from "./store";

type Json = Record<string, unknown>;
type Res = ToolResult & { next?: McpEngine };
/** klienti MCP čekají na nástroj nejméně 60 s */
export const WAIT_SEC = 45;
/** běhy zakázky, když úloha začala: hotový balík se stane aktuální zakázkou, jen když se mezitím nedělalo nic jiného */
const usedAt = new Map<string, number>();

/** nástroj nad rozdělanou zakázkou serveru (bez souboru, složky a zadání) */
const onCurrent = (n: OutcomeTool, a: Json): boolean => {
  const has = (k: string) => a[k] !== undefined && a[k] !== null && a[k] !== "";
  if (n === "inspect_step_file" || n === "create_3d_cad_model") return false;
  if (n === "repair_drawing") return !has("dir");
  if (n === "check_interferences" || n === "simulate_mechanism") return !has("file");
  return !["file", "brief", "part", "parts", "script"].some(has);
};

function answer(dir: string, s: TaskState, root: NodeMcpEngine, a: McpArgs, current: McpEngine): Res {
  if (s.status === "running") return { text: runningText(s, tr("Zeptej se znovu nástrojem stav s task=\"{0}\" – vrátí průběh, nebo hotový výsledek. Zadání znovu neposílej.", s.id)), structured: runningJson(s, { tool: "stav", arguments: { task: s.id } }) };
  const { adopt, images, agent, task: _task, ...r } = resultOf(dir, s);
  const cur = current instanceof NodeMcpEngine ? current : null;
  const next = adopt && cur && cur.outDir !== adopt && cur.used === (usedAt.get(s.id) ?? 0) ? new NodeMcpEngine(packIo(root.io, adopt), { ...a, out: "." }, { reload: true, store: root.outDir }) : undefined;
  return { ...r, agent: (agent as AgentState | null) ?? null, ...(images ? { images: images.map((b) => Buffer.from(b, "base64")) } : {}), ...(next ? { next } : {}) };
}

/** po dobu čekání ukazuje oznámení klientovi průběh úlohy (ZV28-04) */
async function watched<T>(root: NodeMcpEngine, f: () => Promise<T>): Promise<T> {
  try {
    return await f();
  } finally {
    root.taskWork = null;
  }
}

/** null = proces úlohy tu spustit nejde (zdroje v testech), nástroj se provede na místě */
export async function startTask(root: NodeMcpEngine, a: McpArgs, tool: OutcomeTool, input: Json, current: McpEngine): Promise<Res | null> {
  if (!canDetach(root.io.entry)) return null;
  const cur = current instanceof NodeMcpEngine ? current : root;
  const on = onCurrent(tool, input);
  const holds = on ? cur.outDir : tool === "repair_drawing" && typeof input.dir === "string" ? path.resolve(root.io.cwd, input.dir) : null;
  const t = createTask(root.outDir, { tool, input, cwd: root.io.cwd, args: a, ...(on ? { current: { cwd: cur.io.cwd, out: cur.outDir, ...(cur.io.env.CLAUDE_PROJECT_DIR ? { project: cur.io.env.CLAUDE_PROJECT_DIR } : {}) } } : {}) }, holds);
  if ("busy" in t) return { text: tr("Na této zakázce právě pracuje úloha {0} – nejdřív počkej na její výsledek: nástroj stav, task=\"{0}\" (zrušit: stop=true).", t.busy), isError: true };
  if (on && !t.joined) await cur.release();
  if (!t.joined) usedAt.set(t.state.id, cur.used);
  const s = await watched(root, () => waitTask(t.dir, root.io, a.wait ?? WAIT_SEC, (x) => void (root.taskWork = x.work ?? null)));
  return answer(t.dir, s ?? t.state, root, a, current);
}

/** nástroj `stav`: úloha podle čísla, jinak ta, která právě běží; null = zakázka stav */
export async function askTask(root: NodeMcpEngine, a: McpArgs, q: { task?: string; wait?: number; stop?: boolean }, current: McpEngine): Promise<Res | null> {
  const last = listTasks(root.outDir)[0];
  const dir = q.task ? taskDir(root.outDir, q.task.trim()) : last?.state.status === "running" ? last.dir : null;
  if (!q.task && !dir) return null;
  const s0 = dir && readState(dir);
  if (!dir || !s0) return { text: tr("Úloha „{0}“ ve složce {1} není{2}", q.task ?? "", root.outDir, last ? tr("; poslední je {0}", last.state.id) : ""), isError: true };
  const s = q.stop ? await stopTask(dir, root.io) : await watched(root, () => waitTask(dir, root.io, Math.min(q.wait ?? a.wait ?? WAIT_SEC, 600), (x) => void (root.taskWork = x.work ?? null)));
  return answer(dir, s ?? s0, root, a, current);
}
