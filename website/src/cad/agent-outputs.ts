/**
 * Textové příkazy výstupů dokumentu (vlna 22, bod 20 – etapa D2; čistý rozbor, provedení engine/outputs-ops.ts):
 *  - `exporty [vymazat]` (EN `exports [clear]`, DE `exporte [löschen]`) – záznamy exportů dokumentu (formát, soubor, revize
 *    modelu, čas); zastaralé ⚠ s příkazem, který export zopakuje;
 *  - `výstupy [zastaralé]` (EN `outputs [stale]`, DE `ausgaben [veraltet]`), samostatně i `zastaralé` / `stale` / `veraltet`
 *    – vydání listů, exporty a uložené analýzy; „zastaralé“ = jen to, co pro nynější revizi modelu neplatí;
 *  - `aktualizovat výstupy [vše|1 3|4=model]` (EN `update outputs [all]`, DE `ausgaben aktualisieren [alle]`) – po změně modelu
 *    nebo tolerancí vypíše, co neodpovídá, se starou a novou hodnotou; provede jen vybrané (BD28-15 až 18, w28provazani/);
 *  - `přepočítat vše` (EN `recompute all`, DE `alles neu berechnen`) – přepočítá, co jde (kopie dílů v sestavě, kolize, stav
 *    vazeb, pohyb, listy), a vypíše, co musí udělat člověk (nová revize vydaného listu, nový export);
 *  - `výkresy dílů [A4|A3|A2|A1|A0]` (EN `part drawings`, DE `teilezeichnungen`) – v sestavě založí list výkresu každému
 *    vyráběnému dílu otevřenému v záložce, který výkres nemá (bod 19, kolo 7; GUI Kusovník → „Výrobní dokumentace“).
 * Rozbor volá agent-out.ts `parseOutLine` (výstupy textem) – OutCmd druhů `exports` / `outputs` / `recompute`.
 */
import { tr } from "./i18n";
import { parseFamilyLine, type FamilyCmd } from "./w26rodina/family-cmd"; // R26-07

export type OutputsCmd = FamilyCmd | { kind: "links"; /** `vše`, výběr, nebo jen nabídka */ picks?: "all" | { ref: string; side?: "model" | "sheet" }[] } | { kind: "exports"; clear?: boolean } | { kind: "outputs"; stale?: boolean } | { kind: "recompute" } | { kind: "partDrawings"; format?: string; /** Q-U11 (vlna 24): jen plán – co se založí a co vynechá, nic se nemění */ plan?: true };

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const W = (...w: string[]) => new Set(w.map(fold));
const EXPORTS = W("exporty", "exportů", "exports", "exporte", "exportliste");
const CLEAR = W("vymazat", "smazat", "vyprázdnit", "clear", "reset", "löschen", "leeren");
const OUTPUTS = W("výstupy", "výstup", "outputs", "ausgaben");
const STALE = W("zastaralé", "zastaralý", "zastaralá", "neplatné", "stale", "outdated", "veraltet", "veraltete");
const RECOMPUTE = W("přepočítat", "přepočti", "přepočítej", "recompute", "recalculate", "rebuild");
const ALL = W("vše", "všechno", "všechny", "all", "everything", "alle", "alles");
// `výkresy dílů [A4|A3|A2|A1|A0]` (bod 19, kolo 7): listy výkresů vyráběných dílů sestavy, které výkres nemají
const DRAWINGS = W("výkresy", "drawings", "zeichnungen");
const PARTS = W("dílů", "díly", "parts", "teile", "teil");
const DE_PART_DRAWINGS = W("teilezeichnungen", "einzelteilzeichnungen", "fertigungszeichnungen");
const FORMAT_RE = /^a[0-4]$/i;
const PLAN_W = W("plán", "plan", "náhled", "preview", "vorschau");

const UPDATE = W("aktualizovat", "aktualizuj", "update", "aktualisieren", "aktualisiere");
const MODEL_W = W("model", "modelu", "modell");
const SHEET_W = W("výkres", "výkresu", "list", "drawing", "sheet", "zeichnung", "blatt");
export const linksUsage = (): string => tr("aktualizovat výstupy (nabídka) · aktualizovat výstupy vše · aktualizovat výstupy 1 3 · u rozporu 4=model nebo 4=výkres");
function parsePicks(t: readonly string[]): { picks?: "all" | { ref: string; side?: "model" | "sheet" }[] } {
  if (!t.length) return {};
  if (t.length === 1 && ALL.has(fold(t[0]))) return { picks: "all" };
  return {
    picks: t.map((x) => {
      const [, ref, side] = /^(.+?)(?:=([^=]*))?$/.exec(x)!;
      const who = side === undefined ? undefined : MODEL_W.has(fold(side)) ? ("model" as const) : SHEET_W.has(fold(side)) ? ("sheet" as const) : null;
      if (who === null || !(/^\d+$/.test(ref) || /^(?:faces|foreign|(?:sheet|stamp|tol|file):.+)$/.test(ref))) throw new Error(tr("aktualizovat výstupy: neznámé „{0}“ – {1}", x, linksUsage()));
      return { ref, ...(who ? { side: who } : {}) };
    }),
  };
}

/** usage pro chybové hlášky */
export const outputsUsage = (): string => tr("exporty [vymazat] · výstupy [zastaralé] · přepočítat vše · výkresy dílů [A4|A3|A2|A1|A0]");

/** řádek příkazu výstupů dokumentu, jinak null (jiný příkaz) – `t` = slova řádku, `q` = slovo v uvozovkách */
export function parseOutputsLine(t: readonly string[], q: readonly boolean[] = []): OutputsCmd | null {
  if (!t.length || q[0]) return null;
  const fam = parseFamilyLine(t, q);
  if (fam) return fam;
  const w = t.map(fold);
  const rest = w.slice(1);
  if (EXPORTS.has(w[0])) {
    if (!rest.length) return { kind: "exports" };
    if (rest.length === 1 && CLEAR.has(rest[0])) return { kind: "exports", clear: true };
    throw new Error(tr("exporty: neznámé „{0}“ – {1}", t.slice(1).join(" "), outputsUsage()));
  }
  // aktualizovat výstupy [vše | 1 3 4=model 5=výkres] · update outputs · ausgaben aktualisieren (BD28-18)
  if ((UPDATE.has(w[0]) && OUTPUTS.has(w[1] ?? "")) || (OUTPUTS.has(w[0]) && UPDATE.has(w[1] ?? ""))) return { kind: "links", ...parsePicks(t.slice(2)) };
  if (UPDATE.has(w[0]) && !rest.length) throw new Error(linksUsage());
  if (OUTPUTS.has(w[0])) {
    if (!rest.length) return { kind: "outputs" };
    if (rest.length === 1 && STALE.has(rest[0])) return { kind: "outputs", stale: true };
    throw new Error(tr("výstupy: neznámé „{0}“ – {1}", t.slice(1).join(" "), outputsUsage()));
  }
  if (STALE.has(w[0]) && (!rest.length || (rest.length === 1 && OUTPUTS.has(rest[0])))) return { kind: "outputs", stale: true };
  if (RECOMPUTE.has(w[0]) && rest.length === 1 && (ALL.has(rest[0]) || OUTPUTS.has(rest[0]))) return { kind: "recompute" };
  // výkresy dílů [formát] · EN part drawings / drawings parts · DE teilezeichnungen / zeichnungen teile
  const pd = (DRAWINGS.has(w[0]) && PARTS.has(w[1] ?? "")) || (w[0] === "part" && DRAWINGS.has(w[1] ?? "")) ? w.slice(2) : DE_PART_DRAWINGS.has(w[0]) ? w.slice(1) : null;
  if (pd) {
    if (!pd.length) return { kind: "partDrawings" };
    // výkresy dílů plán · part drawings plan · teilezeichnungen plan – předem seznam zpracovaných a vynechaných (Q-U11)
    if (pd.length === 1 && PLAN_W.has(pd[0])) return { kind: "partDrawings", plan: true };
    if (pd.length === 1 && FORMAT_RE.test(pd[0])) return { kind: "partDrawings", format: pd[0].toUpperCase() };
    throw new Error(tr("výkresy dílů: neznámé „{0}“ – výkresy dílů [A4|A3|A2|A1|A0]", pd.join(" ")));
  }
  // DE „alles neu berechnen“
  if (w[0] === "alles" && w[1] === "neu" && (w[2] === "berechnen" || w[2] === "rechnen") && w.length === 3) return { kind: "recompute" };
  return null;
}
