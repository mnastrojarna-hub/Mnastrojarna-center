/**
 * Vlna 25 a15 – plán 4a.2 / 4a.6 č. 3 (A19): automatické hlášení i z čistého GUI (klik ve formuláři prvku, bez konzole).
 * Kolo 1 hlásilo jen běhy enginu (konzole, window.mncad, CLI, serve); prvek přidaný nebo upravený myší, který se nepostavil
 * (✗) nebo skončil ⚠, se neohlásil – cesta `gui` v AutoPath existovala, ale nikdo ji nepoužíval.
 *
 * Tento modul je izomorfní (bez DOM): z výsledku stavby GUI (`BuildResult.status`) a dokumentu sestaví syntetický `RunReport`
 * se „skriptem“ `prvek <typ> klíč=číslo …` (jen čísla a klíče – názvy, texty a odkazy na soubory se nepíšou) a předá ho
 * společnému `AutoReporter.observe` s cestou `gui`. Hlášení tedy má stejný tvar, maskování, otisk a deduplikaci jako text.
 *
 * Dvojí hlášení: prvky z běhu enginu (konzole / API) hlásí běh sám. Proto si modul pamatuje otisky dokumentu po každém
 * běhu (`noteEngineDoc`) a prvek se stejným otiskem (týž prvek se stejnými předchozími prvky) z GUI znovu nehlásí; během
 * běhu enginu (`engineBusy`) se GUI nehlásí vůbec.
 */
import type { RunReport, Entry } from "../engine/protocol-types";
import { featureWarnCode } from "../engine/codes";
import type { BuildResult, CadDoc, Feature } from "../types";

/** FNV-1a – otisk prvku s jeho předchůdci (jen klíč paměti, ne kryptografie) */
function fnv(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16);
}

/** otisky prvků dokumentu: i-tý = otisk prvků 0..i (změna předchozího prvku dá nový otisk i následujícím) */
export function featureSigs(doc: Pick<CadDoc, "features">): Map<string, string> {
  const out = new Map<string, string>();
  let acc = "";
  for (const f of doc.features) {
    acc = fnv(acc + JSON.stringify(f));
    out.set(f.id, acc);
  }
  return out;
}

/** klíče parametrů, které smí jít do hlášení: jen číselné hodnoty a krátké volby z pevného slovníku */
const SAFE_WORDS = /^(?:add|cut|new|intersect|join|x|y|z|-x|-y|-z|linear|circular|curve|through|blind|all|top|bottom|vertical|horizontal)$/i;
/** „skript“ GUI prvku: `prvek <typ> klíč=číslo …` – názvy, texty, id a odkazy se vynechají */
export function guiOperation(f: Feature): string {
  const parts: string[] = [];
  for (const [k, v] of Object.entries(f as unknown as Record<string, unknown>)) {
    if (["id", "name", "type", "sketchId", "sketchIds", "entities", "plane", "profile"].includes(k)) continue;
    if (typeof v === "number" && Number.isFinite(v)) parts.push(`${k}=${Math.round(v * 1000) / 1000}`);
    else if (typeof v === "boolean") parts.push(`${k}=${v ? 1 : 0}`);
    else if (typeof v === "string" && SAFE_WORDS.test(v)) parts.push(`${k}=${v}`);
    if (parts.length >= 8) break;
  }
  return [`prvek ${String(f.type).replace(/[^\w.-]/g, "")}`, ...parts].join(" ");
}

export type GuiIssue = { feature: Feature; level: "error" | "warn"; code: string };

/** ✗ / ⚠ výsledku stavby GUI, které nepocházejí z běhu enginu (otisk není v `known`) */
export function guiIssues(doc: Pick<CadDoc, "features">, res: Pick<BuildResult, "status">, known: ReadonlySet<string>): GuiIssue[] {
  const sigs = featureSigs(doc);
  const byId = new Map(doc.features.map((f) => [f.id, f] as const));
  const out: GuiIssue[] = [];
  for (const s of res.status) {
    const f = byId.get(s.id);
    if (!f || s.suppressed) continue;
    const sig = sigs.get(s.id);
    if (sig && known.has(sig)) continue;
    if (!s.ok) out.push({ feature: f, level: "error", code: "feature.failed" });
    else if (s.warning) out.push({ feature: f, level: "warn", code: featureWarnCode(s) });
  }
  return out;
}

/** syntetický běh pro `AutoReporter.observe` (script = jeden řádek na problém, `line` ukazuje na něj) */
export function guiRun(issues: readonly GuiIssue[], lang: RunReport["lang"], ms = 0): { report: RunReport; script: string } {
  const lines = issues.map((i) => guiOperation(i.feature));
  const entries: Entry[] = issues.map((i, k) => ({ line: k + 1, level: i.level, code: i.code, text: i.code }));
  const errors = issues.filter((i) => i.level === "error").length;
  return {
    script: lines.join("\n"),
    report: {
      v: 1,
      ok: errors === 0,
      strict: false,
      ms,
      lang,
      counts: { lines: lines.length, ops: lines.length, ok: 0, notes: 0, warnings: issues.length - errors, errors },
      entries,
      docs: [],
      files: [],
      timing: [],
      peakMB: 0,
      protocol: "",
    },
  };
}

/** paměť otisků prvků z běhů enginu (jedna na stránku) */
export class GuiReportMemory {
  private known = new Set<string>();
  /** po běhu enginu: všechny prvky dokumentu jsou „jeho“ – GUI je znovu nehlásí */
  noteEngineDoc(doc: Pick<CadDoc, "features">): void {
    for (const s of featureSigs(doc).values()) this.known.add(s);
    if (this.known.size > 20_000) this.known = new Set([...this.known].slice(-10_000));
  }
  /** po ohlášení z GUI: tentýž stav prvku se při další stavbě znovu nehlásí */
  noteReported(doc: Pick<CadDoc, "features">, issues: readonly GuiIssue[]): void {
    const sigs = featureSigs(doc);
    for (const i of issues) {
      const s = sigs.get(i.feature.id);
      if (s) this.known.add(s);
    }
  }
  get set(): ReadonlySet<string> {
    return this.known;
  }
}
