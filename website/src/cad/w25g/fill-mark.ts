/**
 * Vlna 25 kolo 7 (qr, cizí agent T04): `výkres stav` značil kóty doplněné příkazem `výkres dokótovat` hvězdičkou
 * „* = vlastní kóta uživatele“ – agent pak nepoznal, které kóty zadal sám a které doplnil program. Doplněná kóta nese
 * `filled: true` (types.ts DrawingAnnotation) a ve stavu značku „+“; legenda vyjmenuje jen značky, které na listu jsou.
 * Ruční úprava kóty (`kóta změna`, přesun v GUI) značku nemění – kóta zůstává doplněná programem, dokud ji uživatel nezadá znovu.
 */
import { tr } from "../i18n";
import type { DrawingAnnotation } from "../types";

/** označí kóty, které právě doplnil `výkres dokótovat` (objekty v poli poznámek listu – tentýž odkaz) */
export function markFilled(added: readonly { ann: DrawingAnnotation }[]): void {
  for (const x of added) (x.ann as { filled?: true }).filled = true;
}

/** přípona kóty v řádku stavu: vygenerovaná nic, doplněná „ +“, vlastní „ *“ */
export const dimMark = (a: DrawingAnnotation): string => (a.auto ? "" : a.filled ? " +" : " *");

/** legenda značek pod kótami (null = žádná nevygenerovaná kóta); `tail` = dosavadní vysvětlení ⚠ */
export function marksLegend(dims: readonly DrawingAnnotation[], tail: string): string | null {
  const own = dims.some((a) => !a.auto && !a.filled);
  const filled = dims.some((a) => !a.auto && a.filled);
  if (!own && !filled) return null;
  const parts = [own ? tr("* = vlastní kóta uživatele") : "", filled ? tr("+ = doplnil výkres dokótovat (ne uživatel)") : "", tail].filter(Boolean);
  return `  (${parts.join(" · ")})`;
}
