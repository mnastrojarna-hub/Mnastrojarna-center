/** Co smí políčko vlastního razítka ukazovat – seznam pro editor a slova pro textové příkazy (cs, en, de). */
import { titleFieldOf } from "../agent-title";
import { tr } from "../i18n";
import { fieldLabel } from "../title-block";

export const DATA_KEYS = ["name", "number", "revision", "sheet", "scale", "format", "projection", "date", "author", "checkedBy", "approvedBy", "company", "customer", "project", "material", "mass", "stock", "quantity", "heatTreatment", "hardness", "surfaceTreatment", "roughness", "tolerance", "angleTol", "chamferTol", "geoTol", "edges", "note"] as const;

/** co políčko ukazuje, slovy */
export const dataLabel = (k: string | undefined, text?: string): string => (!k ? tr("prázdné") : k === "brand" ? tr("Logo a firma") : k === "text" ? tr("Vlastní text") : k === "image" ? tr("Obrázek") : k === "own" ? (text ? tr("Vlastní údaj „{0}“", text) : tr("Vlastní údaj")) : k === "revision" ? tr("Revize") : fieldLabel(k));

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").replace(/[\s_.-]+/g, "");
const MORE: Record<string, string> = {
  logo: "brand", znacka: "brand", logofirma: "brand", brand: "brand", marke: "brand",
  promitani: "projection", projection: "projection", projektion: "projection", projektionsmethode: "projection",
  meritko: "scale", scale: "scale", massstab: "scale",
  format: "format", papir: "format", sheetsize: "format", blattgrosse: "format",
  hmotnost: "mass", vaha: "mass", mass: "mass", weight: "mass", gewicht: "mass", masse: "mass",
  list: "sheet", strana: "sheet", sheet: "sheet", page: "sheet", blatt: "sheet", seite: "sheet",
};
const EMPTY = new Set(["prazdne", "prazdny", "nic", "empty", "leer", "none", "keine", "zadny", "zadne"]);
/** slovo → údaj; "" = vyprázdnit, null = neznámé */
export function dataOf(word: string): string | null {
  const w = fold(word);
  if (EMPTY.has(w) || !w) return "";
  if (MORE[w]) return MORE[w];
  const f = titleFieldOf(word);
  return f && f !== "template" && f !== "layout" && f !== "logo" ? f : null;
}
