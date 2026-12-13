/**
 * Vlna 25 kolo 11 (stopa drw – cizí agent kola 10, Z1 a Z2): značka „doplní zákazník / odhad“ (R23) na popisu díry / hloubky
 * se ztrácela při přegenerování Chytrých kót. Kóta nese „?“ v uživatelské části přípony a ta se přenášela (drawing-agent.ts
 * `mergeSmart`), ale popis (callout „↧5“, „16× Ø8 skrz“) nese otazník v prvním řádku textu a přenášela se jen tolerance.
 * `výkres dokótovat`, `výkres přepočítat` po `upravit` prvku i nové načtení relace pak daly „↧5“ bez „?“ → ⚠ dim.unjustified
 * „kóta k potvrzení bez otazníku“ a předání BLOKOVÁNO.
 *
 * Teď se značka z původního popisu přenese na přegenerovaný: celá kóta („↧5?“, „Ø8? skrz“), tolerance („Ø6 H7?“, „Ø6 ±?“)
 * i tolerance polohy („… (poloha?)“). Druh značky se pozná z textu (žádné nové pole v souboru – starší soubory fungují).
 */
import { qLabel, QMARK } from "../dim-source";
import { markPart, partLabel } from "../w25a21e/dim-part";
import type { DrawingAnnotation } from "../types";

type Callout = Extract<DrawingAnnotation, { type: "callout" }>;
const POS_RE = /\(?(?:⌖|poloha|position|Lage)\?\)?/u;

/** druh značky v textu popisu: celá kóta, tolerance, tolerance polohy; null = bez značky */
export function qKindOf(line: string): "all" | "tol" | "pos" | null {
  if (!line.includes(QMARK)) return null;
  if (POS_RE.test(line)) return "pos";
  if (/±\?/.test(line)) return "tol";
  const bare = line.replace(/\?/g, "");
  if (qLabel(bare) === line) return "all";
  if (partLabel(bare, "tol") === line) return "tol";
  return "all";
}

/** přegenerovaný popis `keep` se značkou „?“ z původního `old` (stejný klíč Chytrých kót) */
export function carryQ(old: DrawingAnnotation, keep: DrawingAnnotation): DrawingAnnotation {
  if (old.type !== "callout" || keep.type !== "callout") return keep;
  const kind = qKindOf(old.lines[0] ?? "");
  if (!kind || qKindOf(keep.lines[0] ?? "") === kind) return keep;
  if (kind === "all") {
    const l0 = (keep.lines[0] ?? "").replace(/\?/g, "");
    return { ...keep, lines: [qLabel(l0), ...keep.lines.slice(1)] } as Callout;
  }
  return markPart(keep, kind, true);
}

/** popis se značkou „?“ je úprava uživatele – nevešel-li se při přegenerování, zůstane (jako kóta s tolerancí) */
export const calloutMarked = (a: DrawingAnnotation): boolean => a.type === "callout" && (a.lines[0] ?? "").includes(QMARK);
