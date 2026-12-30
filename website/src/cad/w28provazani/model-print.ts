/** Otisk modelu pro výsledky kontroly předlohy – lehký modul, čte ho i pruh souborů po startu. */
import { blobId } from "../blobs";
import type { CadDoc } from "../types";

/**
 * Otisk modelu (geometrie dokumentu: prvky, proměnné, konfigurace, tělesa, komponenty a vazby) – uložené výsledky
 * porovnání, kontroly kót a protokolu platí jen pro model se stejným otiskem (jinak „zastaralé“).
 */
export function modelPrint(doc: CadDoc): string {
  const key = JSON.stringify({ f: doc.features, v: doc.variables, c: doc.configs, a: doc.activeConfig, b: doc.bodies, k: doc.kind, comp: doc.components, m: doc.mates });
  return blobId(new TextEncoder().encode(key));
}
