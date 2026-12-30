/**
 * Provedení nástrojů z names.ts (vlna 28, AG28-03) – společné pro místní MCP i `mcad <název>`. Vstup kontroluje tady
 * (nástroj volá i cizí agent bez návodu): špatné pole = věta, co opravit, nikdy výjimka.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { NodeMcpEngine, ToolResult } from "../cli/mcp";
import { tr } from "../i18n";
import { outcomeSchema, type OutcomeTool } from "./names";
import type { TaskGoal, TaskInput } from "./plan";
import { runFileDrawing, runRepair, runTask, taskText, type TaskHost, type TaskResult } from "./task-run";
import type { PartSpec, PlacedPart } from "./task-spec";

type Json = Record<string, unknown>;
export type OutcomeResult = ToolResult & { task?: TaskResult };
const bad = (text: string): OutcomeResult => ({ text, isError: true });
const STR = ["brief", "script", "name", "author", "drawing_number", "out", "file", "dir", "commands"];

/** vstup → chyby první úrovně (rozměry dílu hlídá task-spec.ts) */
function wrong(n: OutcomeTool, a: Json): string | null {
  const props = outcomeSchema(n).properties as Json;
  for (const k of Object.keys(a)) if (!(k in props)) return tr("neznámé pole „{0}“ – {1} zná: {2}", k, n, Object.keys(props).join(", "));
  for (const k of STR) if (a[k] !== undefined && typeof a[k] !== "string") return tr("parametr „{0}“ musí být {1}", k, "string");
  if (a.part !== undefined && (!a.part || typeof a.part !== "object" || Array.isArray(a.part))) return tr("parametr „{0}“ musí být {1}", "part", "object");
  if (a.parts !== undefined && (!Array.isArray(a.parts) || a.parts.some((p) => !p || typeof p !== "object"))) return tr("parametr „{0}“ musí být {1}", "parts", "array");
  return null;
}

/** prázdné null hodnoty (klienti je posílají místo vynechání) se berou jako nezadané */
const clean = (a: Json): Json => Object.fromEntries(Object.entries(a).filter(([, v]) => v !== null && v !== ""));

/** jen čtení souboru: vlastní dočasný engine, žádná zakázka a žádný soubor u agenta */
async function readOnly(h: TaskHost, file: string, script: string[]): Promise<OutcomeResult> {
  const src = path.resolve(h.io.cwd, file);
  if (!fs.existsSync(src) || !fs.statSync(src).isFile()) return bad(tr("soubor „{0}“ neexistuje", file));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mcad-cteni-"));
  const { NodeMcpEngine } = await import("../cli/mcp");
  const e: NodeMcpEngine = new NodeMcpEngine({ ...h.io, cwd: dir }, { ...h.args, out: "." }, { ...h.x, roots: [path.dirname(src)] });
  try {
    const r = await e.exec([`otevřít "${path.basename(src)}"`, ...script].join("\n"), { strict: false, formats: "none", share: false, full: true });
    return { text: r.text, isError: r.isError, ...(r.structured ? { structured: r.structured } : {}) };
  } finally {
    await e.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const GOAL: Partial<Record<OutcomeTool, TaskGoal>> = { export_manufacturing_package: "package", create_3d_cad_model: "model", create_manufacturing_drawing: "drawing", create_assembly: "assembly" };

/** `current` = engine rozdělané zakázky (MCP); CLI ho nemá */
export async function runOutcome(n: OutcomeTool, raw: Json, h: TaskHost, current?: NodeMcpEngine): Promise<OutcomeResult> {
  const a = clean(raw);
  const w = wrong(n, a);
  if (w) return bad(w);
  const t = (k: string) => (a[k] === undefined ? undefined : (a[k] as string).trim());
  const file = t("file");
  const repairHow = tr("Pokračuj: oprav body příkazem repair_drawing (dir={0}, commands=…), stav zjistíš tamtéž.", '"{dir}"');
  const wrap = (r: TaskResult): OutcomeResult => {
    const { log, message: _m, agent, ...rest } = r;
    return { task: r, ...(agent ? { agent } : {}), text: `${taskText(r, h.io.cwd, repairHow)}${r.status === "blocked" && log && !r.message ? `\n\n${log.split("\n").slice(0, 30).join("\n")}` : ""}`, structured: rest as unknown as Json, isError: r.status === "blocked" || r.status === "needs_input" };
  };
  switch (n) {
    case "inspect_step_file":
      return file ? readOnly(h, file, ["stav", "měřit těleso", "kontrola přesně"]) : bad(tr("chybí pole „{0}“", "file"));
    case "check_interferences":
      if (file) return readOnly(h, file, ["kolize", "kolize seznam"]);
      return current ? current.exec("kolize\nkolize seznam", { strict: false, formats: "none", share: false }) : bad(tr("chybí pole „{0}“", "file"));
    case "simulate_mechanism": {
      const cmds = (t("commands") ?? "").split(/\r?\n/).filter((l) => l.trim());
      const script = [...cmds, "pohyb spustit", "pohyb ověřit"];
      if (file) return readOnly(h, file, script);
      return current ? current.exec(script.join("\n"), { strict: false, formats: "none", share: false, jobOutputs: true }) : bad(tr("chybí pole „{0}“", "file"));
    }
    case "repair_drawing":
      return wrap(await runRepair({ ...(t("dir") ? { dir: t("dir") } : {}), ...(t("commands") ? { commands: t("commands") } : {}) }, h, current));
  }
  const i: TaskInput = { goal: GOAL[n]!, ...(t("brief") ? { brief: t("brief") } : {}), ...(t("name") ? { name: t("name") } : {}), ...(a.part ? { part: a.part as PartSpec } : {}), ...(a.parts ? { parts: a.parts as PlacedPart[] } : {}), ...(t("script") ? { script: a.script as string } : {}), ...(t("author") ? { author: t("author") } : {}), ...(t("drawing_number") ? { drawing_number: t("drawing_number") } : {}), ...(t("out") ? { out: t("out") } : {}) };
  if (file) return wrap(await runFileDrawing({ ...i, file }, h));
  if ([i.part, i.parts, i.script].filter((x) => x !== undefined).length > 1) return bad(tr("pošli jen jedno z polí part, parts, script"));
  if (n === "create_assembly" && !i.parts && !i.script) return bad(tr("sestava potřebuje aspoň dva díly (parts)"));
  if (!i.brief && !i.part && !i.parts && !i.script) {
    // bez zadání = dokončit rozdělanou zakázku (model postavený nástrojem run)
    if (current && n !== "create_3d_cad_model") return wrap(await runRepair({}, h, current));
    return bad(tr("chybí zadání: vyplň brief (věta uživatele), nebo part / parts / script"));
  }
  return wrap(await runTask(i, h));
}
