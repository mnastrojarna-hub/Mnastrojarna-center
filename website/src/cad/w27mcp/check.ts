/**
 * Přesná kontrola zápisu skriptu bez geometrie (vlna 27, PL26-01): týž parser (`parseAgentText`) a týž předběžný rozbor
 * (`lintOp`) jako skutečný běh, 2D příkazy se rovnou provedou jádrem 2D výkresu (`applyDraftText` – čistý výpočet bez
 * jádra OCCT). Co jde poznat jen z tělesa (průniky, zaoblení, kóty podle modelu), kontrola výslovně nehodnotí.
 */
import { parseAgentText, type AgentOp } from "../agent";
import { applyDraftText } from "../draft/agent";
import { codeDef, codeText, isCode, type Code } from "../engine/codes";
import { adviceFor } from "../engine/code-advice";
import { lintOp } from "../engine/lint";
import { stripLineComment } from "../agent-comment";
import { emptyDoc, type CadDoc } from "../types";
import { blockedOp } from "./policy";
import { SCRIPT_LINES_MAX, SCRIPT_MAX } from "./link";
import { TX, type RLang } from "./texts";

export type CheckEntry = { line: number; level: "error" | "warning" | "note"; code: string; text: string; source?: string; fix?: string };
export type CheckResult = {
  ok: boolean;
  lines: number;
  commands: number;
  counts: { errors: number; warnings: number; notes: number };
  entries: CheckEntry[];
  /** kolik příkazů 2D se skutečně provedlo */
  draft: { run: number; skipped: number };
  /** skript zakládá zakázku (`zakázka začít`) / končí předáním */
  job: boolean;
  deliver: boolean;
  /** skript začíná 2D výkresem */
  draftFirst: boolean;
  kind: "model" | "drawing" | "assembly" | "redraw" | null;
  title: string;
};

/** 2D příkazy, které potřebují soubor, tisk nebo jiný dokument – provede je až MNCAD */
const DRAFT_LATER = /^\s*(?:export|exportovat|exportieren|dxfout|saveas|ulo[zž]it|save|import|importovat|insertfile|p[rř]ipojen[eé]-v[yý]kresy|xref|tisk|tisknout|plot|print|drucken|zdroj|source|quelle|porovnat|compare|vergleichen|d[ií]l|part|teil|model)(?=\s|$)/i;
const MAX_ENTRIES = 60;
/** čas na provedení 2D příkazů [ms] a dávka řádků: požadavek na server smí počítat 2 s; zbytek provede až MNCAD */
const DRAFT_MS = 900;
const DRAFT_STEP = 80;
/** výjimka jádra, které server nemá (náhrada v sestavení – cad-mcp-remote-build.mjs) */
export const NO_KERNEL = "MNCAD_NO_KERNEL";

export async function checkScript(text: string, lang: RLang): Promise<CheckResult> {
  const t = TX[lang];
  const src = text.split(/\r?\n/);
  const out: CheckResult = { ok: false, lines: src.length, commands: 0, counts: { errors: 0, warnings: 0, notes: 0 }, entries: [], draft: { run: 0, skipped: 0 }, job: false, deliver: false, draftFirst: false, kind: null, title: "" };
  const add = (e: CheckEntry) => {
    out.counts[e.level === "error" ? "errors" : e.level === "warning" ? "warnings" : "notes"]++;
    if (out.entries.length < MAX_ENTRIES || (e.level === "error" && out.entries.length < MAX_ENTRIES * 2)) out.entries.push(e);
  };
  const line = (n: number) => (src[n - 1] ?? "").trim().slice(0, 160);
  const coded = (n: number, code: string, msg: string, level?: CheckEntry["level"]) => {
    const def = isCode(code) ? codeDef(code) : undefined;
    const lv = level ?? (def?.level === "note" ? "note" : def?.level === "warn" ? "warning" : "error");
    const fix = lv === "note" ? undefined : adviceFor(code)?.fix;
    add({ line: n, level: lv, code, text: msg.slice(0, 600), ...(line(n) ? { source: line(n) } : {}), ...(fix ? { fix } : {}) });
  };
  if (!text.trim()) {
    add({ line: 0, level: "error", code: "remote.empty", text: t.empty });
    return out;
  }
  if (text.length > SCRIPT_MAX || src.length > SCRIPT_LINES_MAX) {
    add({ line: 0, level: "error", code: "remote.too-long", text: t.tooLong(SCRIPT_MAX, SCRIPT_LINES_MAX) });
    return out;
  }
  // řádek přes 4 000 znaků (mimo JSON) nebo dlouhá mezera: rozbor takového textu roste s druhou mocninou délky
  const wide = src.findIndex((l) => (l.length > 4_000 && !/^\s{0,200}[[{]/.test(l)) || /\s{200}/.test(l));
  if (wide >= 0) {
    add({ line: wide + 1, level: "error", code: "remote.long-line", text: t.longLine });
    return out;
  }
  const prog = parseAgentText(text);
  out.commands = prog.ops.length;
  out.draftFirst = prog.ops[0]?.k === "draft";
  for (const e of prog.errors) {
    const code = e.code && isCode(e.code) ? e.code : "parse.error";
    // výčet všech příkazů v hlášce „neznámý příkaz“ je pro agenta jen balast – ukáže se nejbližší a nástroj hledat
    const cut = e.message.replace(/ – (?:příkazy|commands|Befehle): [\s\S]*$/, ` – ${t.unknownHint}`);
    coded(e.line, code, cut);
  }
  for (const w of prog.warnings ?? []) {
    const code: Code = isCode(w.code) ? w.code : "msg.warn";
    coded(w.line, code, codeText(code, ...(w.args ?? [])));
  }
  for (const op of prog.ops) {
    for (const d of lintOp(op, stripLineComment(src[op.line - 1] ?? ""))) coded(op.line, d.code, codeText(d.code, ...d.args));
    const why = blockedOp(op);
    if (why) coded(op.line, "remote.blocked", t.blocked[why], "error");
    if (op.k === "job" && op.cmd.op === "start") {
      out.job = true;
      out.kind = op.cmd.kind;
      out.title ||= op.cmd.title ?? "";
    }
    if (op.k === "handover" && op.cmd.op === "deliver") out.deliver = true;
    if (op.k === "new") out.title ||= op.name;
  }
  await checkDraft(prog.ops, out, coded, t.later);
  out.entries.sort((a, b) => a.line - b.line);
  out.ok = out.counts.errors === 0;
  return out;
}

/** 2D příkazy provede jádro 2D výkresu; přepínání záložek a dokumentů se sleduje podle názvu */
async function checkDraft(ops: AgentOp[], out: CheckResult, coded: (n: number, code: string, msg: string, level?: CheckEntry["level"]) => void, later: string): Promise<void> {
  const docs = new Map<string, CadDoc>();
  let cur: CadDoc | null = emptyDoc();
  const keep = (d: CadDoc) => docs.set(d.name.toLowerCase(), d);
  let noted = false;
  const until = Date.now() + DRAFT_MS;
  for (const op of ops) {
    if (op.k === "new") keep((cur = { ...emptyDoc(), name: op.name, ...(op.assembly ? { kind: "assembly" as const } : {}) }));
    else if (op.k === "asm" && op.cmd.k === "tab") cur = typeof op.cmd.target === "string" ? (docs.get(op.cmd.target.toLowerCase()) ?? null) : null;
    else if (op.k === "asm" && op.cmd.k === "closeTab") cur = null;
    if (op.k !== "draft") continue;
    const rows = op.text.split("\n");
    for (let i = 0; i < rows.length; ) {
      const at = op.lines?.[i] ?? op.line;
      if (!cur || Date.now() > until || DRAFT_LATER.test(rows[i])) {
        out.draft.skipped++;
        if (!noted) coded(at, "remote.later", later, "note");
        noted = true;
        // příkaz mohl otevřít jiný dokument (vložený výkres, nový díl) – další řádky posoudí až MNCAD
        if (cur && /^\s*(?:import|importovat|d[ií]l|part|teil)/i.test(rows[i])) cur = null;
        i++;
        continue;
      }
      let n = i + 1;
      while (n < rows.length && n - i < DRAFT_STEP && !DRAFT_LATER.test(rows[n])) n++;
      const r = await applyDraftText(cur, rows.slice(i, n).join("\n"), { docs: () => [...docs.values()] });
      out.draft.run += n - i;
      r.log.forEach((l, k) => {
        if (!/^[✗⚠]/.test(l)) return;
        const row = op.lines?.[i + (r.logSrc[k] ?? 0)] ?? op.line;
        if (l.includes(NO_KERNEL)) return coded(row, "remote.later", later, "note");
        const code = r.logCode?.[k];
        coded(row, code && isCode(code) ? code : l[0] === "✗" ? "draft.error" : "msg.warn", l.slice(1).trim(), l[0] === "✗" ? "error" : "warning");
      });
      keep((cur = r.newDoc ?? r.into?.doc ?? r.doc));
      i = n;
    }
  }
}

