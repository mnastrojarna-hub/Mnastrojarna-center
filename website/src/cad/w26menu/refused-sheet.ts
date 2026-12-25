/**
 * Vlna 26 (stopa menu, AU26-03): JEDEN PRAVDIVÝ VERDIKT LISTU.
 *
 * Zamítnutý příkaz výkresu (✗ – razítko, tolerance, kóta …) list nezmění, takže brána výstupu ho viděla jako list bez vady
 * a napsala „HOTOVO pro výrobu – audit bez ✗“ vedle ✗ téhož běhu na témže listu: údaj, který zadavatel chtěl, na výkresu
 * chybí. Tady se zamítnuté změny listu evidují po celý běh a jdou do otevřených bodů VŠECH cest k souboru výkresu
 * (`výkres export`, `výkres ověřit výstup`, `předat`, soubory konce běhu `--formats`, HTTP, MCP, konzole aplikace).
 * Bod zmizí, jakmile tutéž věc zapíše pozdější příkaz běhu. Příkazy, které list jen čtou (stav, kontrola, export), se
 * nepočítají – jejich nález list nemění a hlásí ho sám list.
 */
import type { AgentOp } from "../agent";
import type { DrawingCmd } from "../agent-drawing";
import type { CadDoc } from "../types";
import { tr } from "../i18n";

type Refused = { keys: string[]; line: number; doc: string; sheet: string | null; cmd: string; why: string };
type Run = { report: object; list: Refused[]; /** poslední úspěšný příkaz výkresu podle slova za „výkres“ */ okWords: Map<string, number>; src?: readonly string[] };
const RUNS = new WeakMap<object, Run>();

const READ_ONLY = new Set<DrawingCmd["k"]>(["status", "export", "tolcheck", "dimcheck", "close"]);

/** co příkaz na listu zapisuje (klíče); null = list nemění */
export function sheetWriteKeys(op: AgentOp): string[] | null {
  if (op.k === "meta") {
    const p = (op as unknown as { patch?: Record<string, unknown> }).patch;
    return p && "materialName" in p ? ["title:material"] : null;
  }
  if (op.k !== "drawingCmd") return null;
  const c = op.cmd;
  if (READ_ONLY.has(c.k)) return null;
  if (c.k === "title") {
    const f = Object.keys(c.fields);
    return f.length ? f.map((x) => `title:${x}`) : null; // prázdné = výpis razítka
  }
  if (c.k === "meta") return [`title:${c.field}`];
  if (c.k === "tol") return [`tol:${c.target}`];
  if (c.k === "sheet" || c.k === "drawings") return c.op === "list" ? null : [`${c.k}:${c.op}`];
  if (c.k === "mark") return [`mark:${(c.mark as { type?: string }).type ?? ""}`];
  if (c.k === "rev") return [`rev:${c.rev}`];
  return [c.k];
}

function runOfReport(ws: object, report: object): Run {
  let r = RUNS.get(ws);
  if (!r || r.report !== report) RUNS.set(ws, (r = { report, list: [], okWords: new Map() }));
  return r;
}

/** nový běh (jiný report) začíná bez bodů minulého běhu */
export function beginSheetRun(ws: object | undefined, report: object): void {
  if (ws) runOfReport(ws, report);
}

const DRAW_WORD = /^\s*(?:výkres|vykres|drawing|zeichnung)\s+(\S+)/i;
const word = (src: string | undefined): string | null => DRAW_WORD.exec(src ?? "")?.[1].toLowerCase().slice(0, 5) ?? null;

export type OpOutcome = { ws: object; report: object & { entries: readonly { level: string; code?: string; text: string; line: number | null }[] }; line: number; srcLines?: readonly string[]; doc: Pick<CadDoc, "name" | "drawings">; sheet: string | null; error?: unknown };

/** zapíše výsledek operace (volá runEngineOp): ✗ = zamítnutá změna listu, úspěch = tatáž věc je zapsaná */
export function noteSheetOp(op: AgentOp, o: OpOutcome): void {
  const run = runOfReport(o.ws, o.report);
  if (o.srcLines) run.src = o.srcLines;
  const keys = sheetWriteKeys(op);
  if (!keys) return;
  const src = (o.srcLines?.[o.line - 1] ?? "").trim();
  // ✗ bez výjimky: jen zamítnutí s vlastním kódem na řádku; vyhodnocení listu (řez mimo těleso …) nese list sám
  if (o.error === undefined) {
    const done = new Set(keys);
    run.list = run.list.map((x) => (x.doc === o.doc.name ? { ...x, keys: x.keys.filter((k) => !done.has(k)) } : x)).filter((x) => x.keys.length);
    const w = word(src);
    if (w) run.okWords.set(w, o.line);
    return;
  }
  // materiál se do razítka tiskne jen u dokumentu s výkresem
  if (op.k === "meta" && !o.doc.drawings?.length) return;
  const why = o.error instanceof Error ? o.error.message : String(o.error);
  run.list.push({ keys, line: o.line, doc: o.doc.name, sheet: o.sheet, cmd: src.slice(0, 80) || `L${o.line}`, why: why.slice(0, 160) });
}

/**
 * Otevřené body listů dokumentu `d` ze zamítnutých změn běhu (`ids` = exportované listy, prázdné = všechny): zamítnuté
 * příkazy a řádky `výkres …`, kterým zápis nerozuměl (✗ parse.error).
 */
export function refusedSheetPoints(ws: object, d: Pick<CadDoc, "name" | "drawings">, ids: readonly string[] = []): string[] {
  const run = RUNS.get(ws);
  if (!run) return [];
  const text = (line: number, cmd: string, why: string) => tr("zamítnutá změna výkresu není na listu (řádek {0}: {1}) – {2}; oprav ji a zadej znovu", line, `„${cmd}“`, why);
  const out = run.list
    .filter((x) => x.doc === d.name && (!ids.length || x.sheet === null || ids.includes(x.sheet) || !d.drawings?.some((s) => s.id === x.sheet)))
    .map((x) => text(x.line, x.cmd, x.why));
  for (const e of (run.report as OpOutcome["report"]).entries) {
    if (e.level !== "error" || !e.code?.startsWith("parse.") || e.line === null) continue;
    const src = run.src?.[e.line - 1]?.trim();
    const w = word(src);
    if (w && !((run.okWords.get(w) ?? 0) > e.line)) out.push(text(e.line, src!.slice(0, 80), e.text.slice(0, 160)));
  }
  return [...new Set(out)];
}
