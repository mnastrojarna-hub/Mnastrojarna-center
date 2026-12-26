/**
 * Rodina souborů textem (R26-07) – totéž co pruh nad modelem, stejně v aplikaci, v CLI i v `mncad serve`:
 *  - `rodina` (EN `family`, DE `familie`) – cesta, členové a jejich stav, soubory k přepsání;
 *  - `rodina přejít model|step|výkres|pdf|dxf|nahoru|"Název"` (`family go …|up`, `familie gehe …|hoch`) – co není, založí;
 *  - `rodina aktualizovat` (`family update`, `familie aktualisieren`) – přepíše zastaralé soubory;
 *  - `rodina automatika zapnout|vypnout` (`family auto on|off`, `familie automatik ein|aus`).
 * Čistý rozbor; provedení engine/family-op.ts.
 */
import { tr } from "../i18n";

export type FamilyTarget = "model" | "step" | "drawing" | "pdf" | "dxf" | "up";
export type FamilyCmd = { kind: "family"; op: "show" } | { kind: "family"; op: "update" } | { kind: "family"; op: "go"; to?: FamilyTarget; name?: string } | { kind: "family"; op: "auto"; on: boolean };

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const W = (...w: string[]) => new Set(w.map(fold));
const HEAD = W("rodina", "family", "familie");
const GO = W("přejít", "přejdi", "přepnout", "otevřít", "go", "goto", "open", "gehe", "öffnen", "wechseln");
const UPDATE = W("aktualizovat", "aktualizuj", "přepsat", "update", "refresh", "aktualisieren");
const AUTO = W("automatika", "automaticky", "auto", "automatic", "automatik", "automatisch");
const ON = W("zapnout", "zapnuto", "zap", "ano", "on", "yes", "ein", "an", "ja");
const OFF = W("vypnout", "vypnuto", "vyp", "ne", "off", "no", "aus", "nein");
const TARGET: Record<string, FamilyTarget> = Object.fromEntries(
  ([["model", ["model", "modell"]], ["step", ["step", "stp"]], ["drawing", ["výkres", "drawing", "zeichnung"]], ["pdf", ["pdf"]], ["dxf", ["dxf"]], ["up", ["nahoru", "sestava", "up", "assembly", "hoch", "baugruppe"]]] as [FamilyTarget, string[]][]).flatMap(([t, ws]) => ws.map((w) => [fold(w), t])),
);

export const familyUsage = (): string => tr("rodina · rodina přejít model|step|výkres|pdf|dxf|nahoru|\"Název dílu\" · rodina aktualizovat · rodina automatika zapnout|vypnout");

export function parseFamilyLine(t: readonly string[], q: readonly boolean[] = []): FamilyCmd | null {
  if (!t.length || q[0] || !HEAD.has(fold(t[0]))) return null;
  const bad = () => new Error(tr("rodina: neznámé „{0}“ – {1}", t.slice(1).join(" "), familyUsage()));
  if (t.length === 1) return { kind: "family", op: "show" };
  const w = fold(t[1]);
  if (!q[1] && UPDATE.has(w) && t.length === 2) return { kind: "family", op: "update" };
  if (!q[1] && AUTO.has(w) && t.length === 3) {
    if (ON.has(fold(t[2]))) return { kind: "family", op: "auto", on: true };
    if (OFF.has(fold(t[2]))) return { kind: "family", op: "auto", on: false };
    throw bad();
  }
  if (!q[1] && GO.has(w) && t.length === 3) {
    const to = q[2] ? undefined : TARGET[fold(t[2])];
    return to ? { kind: "family", op: "go", to } : { kind: "family", op: "go", name: t[2] };
  }
  throw bad();
}
