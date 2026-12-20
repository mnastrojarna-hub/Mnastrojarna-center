/**
 * Vlna 25 kolo 19, N19-06: název položky kusovníku (název komponenty, přezdívka, skupina) je jmenná fráze, ne poznámka –
 * pravidlo poznámek (≤ 6 slov, 48 znaků) na něj nepatří: dlouhý víceslovný název („Rám s kladkami a dvěma válci posuvu“)
 * dával falešný ✗ drawing.note-style a agent kvůli němu zkracoval názvy. Názvové buňky mají vlastní, volnější mez
 * (věta, pokyn, údaj razítka a neviditelné znaky se hlídají dál); číslo, materiál, katalog atd. zůstávají krátké údaje.
 */
import type { BomField } from "../drawing-notes-rules";

/** buňky kusovníku, které nesou název (jmenná fráze) */
export const BOM_NAME_FIELDS: ReadonlySet<BomField> = new Set<BomField>(["name", "alias", "group"]);
/** mez délky názvu položky kusovníku (znaky, slova s písmeny) – sloupec Název se zalomí, ne zkrátí */
export const BOM_NAME_MAX_CHARS = 100;
export const BOM_NAME_MAX_WORDS = 14;

/** meze pro `noteStyle` u buňky kusovníku: [znaky, slova] */
export function bomCellLimits(field: BomField, freeMax: number): [number, number] {
  return BOM_NAME_FIELDS.has(field) ? [BOM_NAME_MAX_CHARS, BOM_NAME_MAX_WORDS] : [freeMax, 6];
}
