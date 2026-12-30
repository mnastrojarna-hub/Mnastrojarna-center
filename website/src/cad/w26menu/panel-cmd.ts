/**
 * Vlna 26, AU26-06: panel „Zakázka a předání“ – co klik pošle do enginu a co z odpovědi ukáže.
 *
 * GUI nemá vlastní provedení: každé tlačítko sestaví TENTÝŽ textový příkaz, jaký píše agent, a pustí ho stejnou frontou
 * (`runAgentText`). Tady je jen zápis příkazu (uvozovky, přísný režim) a čtení protokolu JSON pro člověka – bez Reactu a bez
 * jádra. Test `panel-cmd.test.ts` každý příkaz přečte skutečným parserem.
 */
import type { JobKind } from "../job";
import { tr } from "../i18n";
import { evalNumText } from "../w25gui18/num-expr";
import { guiAdvice } from "../gui-advice";
import type { Entry, RunReport } from "../engine/protocol-types";
import { handoverDataOf, handoverMessage, type HandoverMsgData } from "../w25h/handover-message";

/** text do uvozovek příkazu (příkaz je jeden řádek; uvozovka v textu zůstane čitelná) */
export function quote(s: string): string {
  const t = s.replace(/\s*[\r\n]+\s*/g, " ").trim();
  if (!t.includes('"')) return `"${t}"`;
  return /[„“”]/.test(t) ? `"${t.replace(/"/g, "″")}"` : `„${t}“`;
}

const KIND_WORD: Record<JobKind, string> = { model: "model", drawing: "výkres", assembly: "sestava", redraw: "překreslení" };
/** způsob, jak kótě zapsat zdroj (formulář záložky Zdroje kót) */
export type DimAction = "user" | "derived" | "estimate" | "customer" | "customer-tol" | "customer-pos" | "change" | "clear";
export type VerifyFormat = "" | "pdf" | "dxf" | "dwg" | "svg";
export type VerifyScope = "active" | "all" | "doc";
export type MeasureList = "holes" | "cylinders" | "datums" | "body";

export const CMD = {
  start: (kind: JobKind, title: string) => `zakázka začít ${KIND_WORD[kind]}${title.trim() ? ` ${quote(title)}` : ""}`,
  status: () => "zakázka stav",
  end: () => "zakázka konec",
  journal: (file?: string) => `zakázka deník${file?.trim() ? ` ${quote(file)}` : ""}`,
  origin: (output?: string, journal?: string) => `zakázka ověřit${output ? ` ${quote(output)}` : ""}${output && journal ? ` ${quote(journal)}` : ""}`,
  brief: (text: string) => `zadání ${quote(text)}`,
  amend: (text: string) => `zadání doplnit ${quote(text)}`,
  deliver: (o: { pdf?: boolean; step?: boolean; link?: boolean; note?: string }) => `předat${o.pdf ? " pdf" : ""}${o.step ? " step" : ""}${o.link ? " odkaz" : ""}${o.note?.trim() ? ` ${quote(o.note)}` : ""}`,
  block: (reason: string) => `předat blokováno ${quote(reason)}`,
  unblock: () => "předat odblokovat",
  dimSources: () => "kóty zdroje",
  dimSource(ann: string, a: DimAction, text = ""): string {
    const head = `kóta ${ann}`;
    if (a === "clear") return `${head} zrušit`;
    if (a === "customer") return `${head} doplní zákazník`;
    if (a === "customer-tol") return `${head} doplní zákazník tolerance`;
    if (a === "customer-pos") return `${head} doplní zákazník poloha`;
    if (a === "estimate") return `${head} odhad ${quote(/^\s*(souhlas|consent|zustimmung)\s*:/i.test(text) ? text : `souhlas: ${text}`)}`;
    return `${head} ${a === "user" ? "zadal uživatel" : a === "derived" ? "odvozeno" : "změna"} ${quote(text)}`;
  },
  sheet: (n: number) => `výkres list ${n}`,
  verifyOutput: (f: VerifyFormat, scope: VerifyScope, file?: string) => `výkres ověřit výstup${f ? ` ${f}` : ""}${scope === "all" ? " vše" : scope === "doc" ? " dokument" : ""}${file ? ` ${quote(file)}` : ""}`,
  verifyLink: (url?: string, password?: string) => `odkaz ověřit${url?.trim() ? ` ${quote(url)}` : ""}${password?.trim() ? ` heslo ${quote(password)}` : ""}`,
  exact: (step: boolean) => `kontrola přesně${step ? " step" : ""}`,
  assembly: () => "kontrola sestava",
  redraw: (file: string) => `překreslit ${quote(file)}`,
  modelFrom: (file: string) => `vymodelovat podle ${quote(file)}`,
  measure: (w: MeasureList) => (w === "holes" ? "měřit díry" : w === "cylinders" ? "měřit válce" : w === "datums" ? "měřit pomocné" : "měřit těleso"),
} as const;

/** přísný režim panelu: první řádek běhu `přísně [kromě …]` – první ⚠ / ✗ běh zastaví a dokument zůstane beze změny */
export function strictText(cmd: string, strict: boolean, except = ""): string {
  if (!strict) return cmd;
  const codes = except.split(/[\s,;]+/).filter(Boolean).join(",");
  return `přísně${codes ? ` kromě ${codes}` : ""}\n${cmd}`;
}

export type PanelLine = { level: "ok" | "note" | "warn" | "error"; text: string; more?: string };
export type PanelResult = { ok: boolean; lines: PanelLine[]; message?: string; handover?: HandoverMsgData; files: string[] };

const LEVEL: Record<string, PanelLine["level"]> = { error: "error", stop: "error", warn: "warn", note: "note" };
const strip = (s: string) => s.replace(/^[✓✗⚠ℹ→]\s*/, "");

/** záznam protokolu → řádek pro člověka (strojový řádek `= …` se nahradí jeho českým / přeloženým popisem) */
export function lineOf(e: Entry): PanelLine | null {
  const level = LEVEL[e.level] ?? "ok";
  const body = (e.level === "measure" ? e.detail || e.text : e.text).trim();
  if (!body) return null;
  // výpis bez strojových údajů začíná jen `lines=<n>` (engine/kv.ts) – člověku jeho text
  const rows = body.replace(/^=?\s*lines=\d+\s*(?:\n|$)/, "").split("\n").filter((x, i) => i > 0 || x.trim());
  if (!rows.length) return null;
  // pravidla a kapitoly návodu pro AI agenta (`zakázka začít`) do panelu nepatří
  if (strip(rows[0]).startsWith(tr("Pravidla (závazná, {0}):", "").split(",")[0])) return null;
  const more = rows.slice(1).join("\n").trimEnd();
  return { level, text: guiAdvice(strip(rows[0])), ...(more.trim() ? { more: guiAdvice(more) } : {}) };
}

/** protokol JSON běhu → výsledek panelu; zpráva předání = tatáž předávací zpráva jako v CLI (w25h/handover-message.ts) */
export function readResult(json: string, where: string): PanelResult {
  let r: RunReport;
  try {
    r = JSON.parse(json) as RunReport;
    if (!Array.isArray(r.entries)) throw new Error("entries");
  } catch {
    // text místo JSON (běh se vůbec nespustil) – ukázat celý, nikdy neztratit
    return { ok: false, lines: [{ level: "error", text: guiAdvice(json.trim()) }], files: [] };
  }
  // pořadí jako v protokolu, chyby první – člověk je nesmí přehlédnout pod dlouhým výpisem
  const all = r.entries.map(lineOf).filter((x): x is PanelLine => !!x);
  const lines = [...all.filter((x) => x.level === "error"), ...all.filter((x) => x.level === "warn"), ...all.filter((x) => x.level === "ok"), ...all.filter((x) => x.level === "note")];
  const d = handoverDataOf(r);
  const files = (r.files ?? []).map((f) => f.name);
  return {
    ok: !all.some((x) => x.level === "error"),
    lines,
    files,
    ...(d ? { handover: d, message: handoverMessage(d, r.files ?? [], { j: r.agent?.header?.[0] ?? null, file: where, entries: r.entries }) } : {}),
  };
}

/** řádek výpisu `kóty zdroje` → id kóty (řádky bez id = součty a hlavička) */
export function dimRowsOf(text: string, multi: boolean): { ann: string; sheet?: string; text: string; open: boolean }[] {
  const out: { ann: string; sheet?: string; text: string; open: boolean }[] = [];
  for (const raw of text.split("\n")) {
    const m = (multi ? /^\s*(.+?): (a\d+) (.+)$/ : /^\s*(a\d+) (.+)$/).exec(raw);
    if (!m) continue;
    const [ann, rest] = multi ? [m[2], m[3]] : [m[1], m[2]];
    out.push({ ann, ...(multi ? { sheet: m[1] } : {}), text: rest, open: [tr(" · NEZDŮVODNĚNÁ"), tr(" · K POTVRZENÍ (odhad)"), tr(" · K POTVRZENÍ (zákazník)")].some((x) => rest.includes(x)) });
  }
  return out;
}

/* ───────────────────────── díry na roztečné kružnici ───────────────────────── */

export type BoltCircle = {
  d: number;
  pitch: number;
  count: number;
  start: number;
  /** výslovné úhly místo rovnoměrného dělení („0; 45; 180“) */
  angles?: number[];
  depth: number | "through";
  axis: "Z" | "X" | "Y";
  /** vrtá se z opačného konce (−osa → +osa); výchozí je od konce +osy */
  fromMinus?: boolean;
  thread?: string;
  head?: { kind: "cb"; d: number; depth: number } | { kind: "cs"; d: number };
};
const num = (v: number) => String(Math.round(v * 1e6) / 1e6).replace(".", ",");
export const boltAngles = (b: Pick<BoltCircle, "count" | "start" | "angles">): number[] =>
  b.angles?.length ? b.angles : Array.from({ length: Math.max(0, Math.floor(b.count)) }, (_, i) => b.start + (i * 360) / b.count);

/** „0; 45,5; 360/7“ → úhly (i vzorce); prázdné = rovnoměrné dělení; nečitelné = null */
export function parseAngles(s: string, scope: Record<string, number> = {}): number[] | null {
  const w = s.split(s.includes(";") ? ";" : /\s+/).map((x) => x.trim().replace(/°$/, "")).filter(Boolean);
  const v = w.map((x) => evalNumText(x, scope)).map((r) => (r.ok ? r.value : NaN));
  return v.every(Number.isFinite) ? v : null;
}

/** jeden řádek `díra … polárně Ø… úhel polárně Ø… úhel …` – jeden prvek, polohy spočítá engine (agent-hole-polar.ts) */
export function boltCircleCmd(b: BoltCircle): string {
  const at = boltAngles(b).map((a) => `polárně Ø${num(b.pitch)} úhel ${num(a)}`).join(" ");
  const size = b.thread ? `závit ${b.thread}` : num(b.d);
  const depth = b.depth === "through" ? "skrz" : `hloubka ${num(b.depth)}`;
  const head = b.head ? (b.head.kind === "cb" ? ` zahloubení ${num(b.head.d)} ${num(b.head.depth)}` : ` kuželové ${num(b.head.d)}`) : "";
  return `díra ${size} ${depth} ${at}${b.axis === "Z" ? "" : ` osa ${b.axis}`}${b.fromMinus ? " obráceně" : ""}${head}`;
}
