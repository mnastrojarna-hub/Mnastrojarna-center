/**
 * Automatické hlášení chyb ostatních akcí GUI (vlna 25, kolo 3 – stopa hook, zbytek HL-1 / plán 4a.2): export a import
 * souboru, export a tisk výkresu, vydání listu a hlášky výkresu se ✗. Kolo 2 hlásilo z GUI jen stavbu prvků
 * (gui-auto-report.ts) – chyba exportu nebo importu klikem se nikam nedostala.
 *
 * Izomorfní (bez DOM): z akce sestaví syntetický `RunReport` s jedním ✗ a „skriptem“ z pevného slovníku
 * (`export step`, `import dxf`, `výkres export pdf`, `výkres zpráva`…) a předá ho společnému `AutoReporter.observe`
 * s cestou `gui`. Hlášení tedy má stejný tvar, maskování, otisk (kód + typ + verze + příkaz) a deduplikaci jako text:
 * stejná chyba téže akce a formátu se v relaci stránky ohlásí jednou, dál se jen započítá.
 *
 * Text chyby, název souboru, dílu ani listu do hlášení NIKDY nejde – jen kód akce, formát z pevného seznamu a fáze.
 */
import type { Entry, RunReport } from "../engine/protocol-types";

export type GuiAction = "export" | "import" | "drawing";
/** kód hlášení podle akce */
export const GUI_ACTION_CODE: Record<GuiAction, string> = { export: "gui.export-failed", import: "gui.import-failed", drawing: "gui.drawing-error" };

/** formáty, které smí do hlášení (jiná přípona → `?`) */
const FORMATS = new Set(["step", "stp", "brep", "stl", "3mf", "obj", "iges", "igs", "glb", "gltf", "dxf", "dwg", "pdf", "svg", "csv", "mcad", "txt", "png", "jpg", "json", "zip", "x_t", "sat"]);
/** fáze akce (slova slovníku příkazů, jinak `*` maskováním) */
const PHASES = new Set(["export", "tisk", "vydat", "zprava", "kontrola", "nacteni", "zapis", "overeni", "vysledek"]);

export type GuiActionInfo = { action: GuiAction; format?: string; phase?: string; check?: GuiCheck | null };
/** výsledek kontroly souboru zpětným načtením (`ExportCheck`): do hlášení jde jen kód a čísla, věta s názvy ne */
type GuiCheck = { code?: string; volumeDiffPct?: number; bboxDiff?: number; solidsOk?: boolean; validCheck?: string };

/** proč kontrola souboru neprošla – kód z pevného tvaru a čísla; bez ní se závada exportu nedala dohledat */
export function guiCheckText(c: GuiCheck | null | undefined): string {
  if (!c) return "";
  const n = (v: number | undefined) => (typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(3))) : "?");
  const code = /^(out|geom)\.[a-z-]{1,24}$/.test(c.code ?? "") ? c.code! : "?";
  const valid = ["exact", "fast", "none"].includes(c.validCheck ?? "") ? c.validCheck : "?";
  return `check=${code} valid=${valid} solids=${c.solidsOk === false ? "differ" : "same"} dVolPct=${n(c.volumeDiffPct)} dBox=${n(c.bboxDiff)}`;
}

/** bezpečný token formátu: přípona souboru nebo název formátu z pevného seznamu */
export function guiFormat(f: string | undefined): string {
  const t = String(f ?? "").toLowerCase().replace(/^.*\./, "").trim();
  return FORMATS.has(t) ? t : "?";
}

/** řádek „skriptu“ akce – jen slova z pevného slovníku */
export function guiActionLine(a: GuiActionInfo): string {
  const fmt = a.format !== undefined ? guiFormat(a.format) : "";
  const phase = a.phase && PHASES.has(a.phase) ? a.phase : "";
  if (a.action === "drawing") return ["výkres", phase || "zprava", fmt].filter(Boolean).join(" ");
  return [a.action, fmt || "?", phase, guiCheckText(a.check)].filter(Boolean).join(" ");
}

/** syntetický běh pro `AutoReporter.observe` (jeden ✗ na řádku 1, bez dokumentů a názvů) */
export function guiActionRun(a: GuiActionInfo, lang: RunReport["lang"], ms = 0): { report: RunReport; script: string } {
  const code = GUI_ACTION_CODE[a.action];
  const entry: Entry = { line: 1, level: "error", code, text: code };
  return {
    script: guiActionLine(a),
    report: {
      v: 1,
      ok: false,
      strict: false,
      ms,
      lang,
      counts: { lines: 1, ops: 1, ok: 0, notes: 0, warnings: 0, errors: 1 },
      entries: [entry],
      docs: [],
      files: [],
      timing: [],
      peakMB: 0,
      protocol: "",
    },
  };
}

/** je hláška chybová (✗)? – hlášky výkresu se hlásí jen s ✗ */
export const isErrorMessage = (m: string): boolean => /✗/.test(m);
