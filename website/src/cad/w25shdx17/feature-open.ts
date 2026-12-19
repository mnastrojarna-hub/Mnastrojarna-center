import { tr } from "../i18n";
import type { CadDoc, FeatureStatus } from "../types";

/** kódy ⚠ prvků, které jsou otevřeným bodem výstupu výkresu (R21) – svar visící ve vzduchu / přesahující rameno (S17-11) */
const OPEN_CODES = new Set(["weld.unsupported", "weld.overhang"]);

/**
 * Kolo 17 (S17-11): ⚠ prvku, kvůli kterému model neodpovídá záměru (svar vynechaný na hranách bez opory), je otevřený bod
 * stavu výstupu – výkres takového dílu je PRACOVNÍ, ne „HOTOVO pro výrobu“. Ostatní ⚠ prvků stav výstupu nemění (jako dřív).
 */
export function featureOpenPoints(doc: Pick<CadDoc, "kind" | "features">, status: readonly FeatureStatus[] | undefined): string[] {
  if (doc.kind === "assembly" || doc.kind === "draft" || !status?.length) return [];
  const names = new Map(doc.features.map((f) => [f.id, f.name]));
  return status.filter((s) => s.ok && !s.suppressed && s.warning && s.warnCode && OPEN_CODES.has(s.warnCode)).map((s) => tr("prvek „{0}“: {1}", names.get(s.id) ?? s.id, s.warning!));
}
