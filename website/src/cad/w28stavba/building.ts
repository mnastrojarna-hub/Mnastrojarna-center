/**
 * ST28-01 až 03: stavební list (půdorys, řez, pohled, profese). Strojařská pravidla na něj nesedí: nevzniká z dílu, názvy
 * místností, legendy a výpisy nejsou poznámky nad razítkem a „skladba povrchu“ nebo „kotvení na hranu“ není údaj razítka.
 *
 * Výjimka není cesta kolem pravidel strojního výkresu: tvrdost, drsnost a nepředepsané tolerance ISO 2768 na stavební list
 * nepatří a odmítnou se i tady; list s modelem dílu nebo sestavy v relaci potřebuje důvod.
 */
import type { DraftModel } from "../draft/model";

export const isBuilding = (m: Pick<DraftModel, "ext"> | undefined): boolean => m?.ext?.purpose?.kind === "building";

const MACHINE_RE = /\b(?:HRC|HRB|HRA|HBW|HV\s?\d+|R[az]\s?\d+(?:[.,]\d+)?|Rmax|ISO\s*2768|ISO\s*13715)\b/;
/** údaj strojního dílu v textu stavebního listu (null = v pořádku) */
export const machineData = (text: string): string | null => MACHINE_RE.exec(text)?.[0] ?? null;
