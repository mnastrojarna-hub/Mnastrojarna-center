/**
 * Otisky pro platnost výsledků předlohy (lehký modul bez výtahu a čtení souborů – načítá ho i brána exportu výkresu).
 */
import { blobId } from "../blobs";
import { tr } from "../i18n";
import type { CadDoc, DrawingDoc } from "../types";

/**
 * Otisk modelu (geometrie dokumentu: prvky, proměnné, konfigurace, tělesa, komponenty a vazby) – uložené výsledky
 * porovnání, kontroly kót a protokolu platí jen pro model se stejným otiskem (jinak „zastaralé“).
 */
export function modelPrint(doc: CadDoc): string {
  const key = JSON.stringify({ f: doc.features, v: doc.variables, c: doc.configs, a: doc.activeConfig, b: doc.bodies, k: doc.kind, comp: doc.components, m: doc.mates });
  return blobId(new TextEncoder().encode(key));
}

/** otisk listu (volby, razítko, kóty a značky) – protokol platí jen pro nezměněný kontrolní výkres */
export function sheetPrint(s: Pick<DrawingDoc, "options" | "meta" | "annotations"> | undefined): string {
  return s ? blobId(new TextEncoder().encode(JSON.stringify([s.options, s.meta, s.annotations]))) : "";
}

/** otisk obsahu (soupis předlohy bez výsledků kontroly) */
export function jsonPrint(x: unknown): string {
  return blobId(new TextEncoder().encode(JSON.stringify(x)));
}

/** název výkresu i listu kontrolního výkresu (R12) */
export const controlName = () => tr("Kontrolní výkres");

/** kontrolní výkres dokumentu (list svázaný se soupisem předlohy) */
export const controlSheetOf = (doc: Pick<CadDoc, "drawings" | "refList">): DrawingDoc | undefined => (doc.refList?.sheet ? doc.drawings?.find((s) => s.id === doc.refList!.sheet) : undefined);
export const isControlSheet = (doc: Pick<CadDoc, "refList">, s: Pick<DrawingDoc, "id"> | undefined): boolean => !!s && !!doc.refList?.sheet && doc.refList.sheet === s.id;
