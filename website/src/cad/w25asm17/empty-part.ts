/**
 * Kolo 17 (asm, S17-07): prázdný díl (bez prvků, tedy bez tělesa) se dřív vložil do sestavy s ✓ a v kusovníku byl jako
 * „vyráběný, třída Ocel“ bez objemu; Σ kusovníku pak tvrdil „bez dílů, které se nepostavily“. Teď ⚠ asm.empty-part při
 * vložení i u kusovníku / kolizí (otevřený bod, J open ≥ 1).
 */
import type { AsmComponent, CadDoc } from "../types";

/** komponenta z dílu bez prvků (prázdná kopie) */
export const emptyPartComp = (c: AsmComponent): boolean => c.source.kind === "part" && !(c.source.doc.features ?? []).length;

/** prázdný díl (pro vložení) */
export const isEmptyPart = (d: CadDoc): boolean => (d.kind ?? "part") === "part" && !d.features.length;

/** názvy dílů prázdných komponent sestavy včetně podsestav (bez opakování) */
export function emptyPartNames(asm: CadDoc, depth = 0): string[] {
  if (depth > 16) return [];
  const out: string[] = [];
  for (const c of asm.components ?? []) {
    if (emptyPartComp(c)) out.push(c.name);
    else if (c.source.kind === "asm") out.push(...emptyPartNames(c.source.doc, depth + 1));
  }
  return [...new Set(out)];
}
