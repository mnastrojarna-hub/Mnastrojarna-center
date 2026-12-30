/**
 * Geometrie ploch, kterých se drží vazby (VE28-14): nese ji hotový díl (`BuildResult.mateFaces`), takže přepočet vazeb po otevření
 * díly kvůli dotazu na jednu plochu nestaví. Klíč dílu = otisk obsahu, údaj proto platí trvale. Bez OCCT, smí do hlavního vlákna.
 */
import type { MateFaceInfo } from "../asm-kernel";
import type { BuildResult } from "../types";

type Faces = Record<string, MateFaceInfo>;
const known = new Map<string, Faces>();
/** tolik dílů si pamatuje geometrii ploch (nejstarší vypadne a jádro ji spočítá znovu) */
const KEEP_PARTS = 5000;
const id = (index: number, ent?: "edge" | "vertex") => `${ent === "edge" ? "e" : ent === "vertex" ? "v" : ""}${index}`;

function add(key: string, f: Faces): void {
  const had = known.get(key);
  if (!had && known.size >= KEEP_PARTS) known.delete(known.keys().next().value!);
  known.set(key, { ...had, ...f });
}
/** hotový díl ze souboru přinesl geometrii ploch */
export function noteMateFaces(key: string, r: BuildResult): void {
  if (r.mateFaces) add(key, r.mateFaces);
}
export const knownMateFace = (key: string, index: number, ent?: "edge" | "vertex"): MateFaceInfo | undefined => known.get(key)?.[id(index, ent)];
/** co k dílu přibalit do souboru */
export const mateFacesOf = (key: string): Faces | undefined => known.get(key);

/** dotaz na plochu, hranu nebo vrchol dílu: známá odpověď hned, jinak ji dá jádro a zapamatuje se */
export function askMateFace(key: string, index: number, ent: "edge" | "vertex" | undefined, ask: () => Promise<MateFaceInfo | null>): Promise<MateFaceInfo | null> {
  const f = knownMateFace(key, index, ent);
  if (f) return Promise.resolve(f);
  return ask().then((v) => {
    if (v) add(key, { [id(index, ent)]: v });
    return v;
  });
}
