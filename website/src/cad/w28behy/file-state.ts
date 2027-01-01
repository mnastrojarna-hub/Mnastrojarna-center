/**
 * AU28-02: jeden neúspěch v dávce nezakryje platné soubory. `run=fail` dál říká, že běh jako celek neprošel; `own` řekne stav
 * samotného souboru: `ok` = soubor prošel svou kontrolou a jeho dokument nemá v běhu žádné ✗, `open` = soubor je zapsaný, ale
 * jeho dokument má ✗, `fail` = soubor sám kontrolou neprošel. Když ✗ nejde přiřadit dokumentu, stav se neuvádí (nic se netvrdí).
 * Vyžádaný soubor, který kvůli ✗ nevznikl, zůstává v soupisu (`unwritten`, řádek F `written=no`).
 */
import type { AgentOp } from "../agent";
import type { DocSummary, Entry, OutFile, RunReport } from "../engine/protocol-types";

/** zásahy do běhu (paměť, čas, zrušení) neříkají nic o souboru, který už je zapsaný a zkontrolovaný */
const STOPPED = /^run\./;
const same = (a: string | undefined, b: string | undefined): boolean => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/** který dokument byl na řádku aktivní (podle `nový díl`, `nová sestava`, `záložka "…"`); undefined = nejde určit */
export function docAt(ops: readonly AgentOp[], line: number | null | undefined): string | undefined {
  let name: string | undefined;
  if (!line) return undefined;
  for (const op of ops) {
    if (op.line > line) break;
    if (op.k === "new") name = op.name;
    else if (op.k === "open" || op.k === "doc") name = undefined;
    else if (op.k === "asm" && (op.cmd.k === "tab" || op.cmd.k === "open" || op.cmd.k === "closeTab")) name = op.cmd.k === "tab" && typeof op.cmd.target === "string" ? op.cmd.target : undefined;
  }
  return name;
}

export function ownState(f: OutFile, entries: readonly Entry[], ops: readonly AgentOp[] = [], docs: readonly Pick<DocSummary, "name" | "kind">[] = []): OutFile["own"] {
  if (f.check && !f.check.ok && !f.check.unchecked) return "fail";
  const errs = entries.filter((e) => e.level === "error" && !STOPPED.test(e.code ?? "")).map((e) => ({ doc: e.doc ?? docAt(ops, e.line) })); // ✗ zápisu dokument nenese – patří tomu, do kterého řádek psal
  if (errs.some((e) => same(e.doc, f.doc))) return "open";
  if (!f.doc || errs.some((e) => !e.doc)) return undefined;
  // sestava může díl s ✗ obsahovat – bez ✗ jinde je v pořádku, jinak se nic netvrdí; totéž dokument neznámého druhu
  if (errs.length && !docs.some((d) => same(d.name, f.doc) && d.kind !== "assembly")) return undefined;
  return f.check?.unchecked ? undefined : "ok";
}

/** doplní souborům neúspěšného běhu jejich vlastní stav (na místě – tytéž záznamy vrací i HTTP); úspěšný běh se nemění */
export function withFileStates(files: OutFile[], entries: readonly Entry[], ops: readonly AgentOp[] = [], docs: readonly Pick<DocSummary, "name" | "kind">[] = []): OutFile[] {
  for (const f of files) {
    const own = f.run === "fail" ? ownState(f, entries, ops, docs) : undefined;
    if (own) f.own = own;
  }
  return files;
}

export type Unwritten = { name: string; format: string; doc?: string; line: number; code?: string };
type OutCmd = { kind: string; format?: string; name?: string };

/** soubory vyžádané skriptem, které kvůli ✗ na svém řádku nevznikly */
export function unwrittenOf(ops: readonly AgentOp[], r: Pick<RunReport, "entries" | "files">): Unwritten[] {
  const out: Unwritten[] = [];
  for (const op of ops) {
    if (op.k !== "out") continue;
    const cmd = op.cmd as OutCmd;
    if (!["export", "drawing", "save"].includes(cmd.kind)) continue;
    const err = r.entries.find((e) => e.level === "error" && (e.lines?.length ? e.lines : [e.line]).includes(op.line));
    if (!err) continue;
    const format = cmd.format ?? "mcad";
    const name = cmd.name ?? `${err.doc ?? "-"}.${format}`;
    if (r.files.some((f) => same(f.name, name) || (!cmd.name && f.format === format && same(f.doc, err.doc)))) continue;
    out.push({ name, format, ...(err.doc ? { doc: err.doc } : {}), line: op.line, ...(err.code ? { code: err.code } : {}) });
  }
  return out;
}
