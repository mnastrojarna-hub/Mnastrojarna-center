/**
 * Kolo 19 vlny 25, stopa „vstup“ – N19-09: kolik ploch / hran dílu sestava prohledá pro vazby.
 *
 * Dřív pevně prvních 400 ploch (jako seznam v panelu) – válcová plocha za nimi (díl s 422 i 4967 plochami) „neexistovala“:
 * ⚠ asm.faces-truncated, ✗ „nic neodpovídá Ø42“ a agent vkládal pomocný trn. Dotaz na plochu je v jádře levný (stovky ploch
 * za sekundu), proto se plochy dílu čtou celé až do pojistky `FACE_SCAN_LIMIT` (⚠ asm.faces-truncated jen nad ní).
 * Hrany a obecné plochy (vačka, kružnice hrany) se čtou nejdřív do `ENT_FIRST_LIMIT`; když výběr v té části nic nenajde,
 * přečte se zbytek dílu (líné načtení) a teprve pak „nenalezeno“. Chyba výběru rozliší „prohledána část“ od „nenalezeno“.
 */
import { tr } from "../i18n";

/** pojistka: víc ploch jednoho dílu se pro vazby nečte (⚠ asm.faces-truncated) */
export const FACE_SCAN_LIMIT = 20000;
/** hrany / obecné plochy: první dávka; zbytek dílu až když výběr v ní nic nenajde */
export const ENT_FIRST_LIMIT = 400;

/** prohledaná část entit komponenty – drží se u pole řádků (výběr ho přečte do chyby) */
export type ScanInfo = { scanned: number; total: number; what: "plochy" | "hrany" };
const partial = new WeakMap<object, ScanInfo[]>();

export function markPartial(rows: object, info: ScanInfo): void {
  if (info.scanned >= info.total) return;
  partial.set(rows, [...(partial.get(rows) ?? []), info]);
}
export const isPartial = (rows: object): boolean => (partial.get(rows)?.length ?? 0) > 0;

/** doplněk chyby výběru: „prohledána jen část dílu (400 z 4967 hran)“, nebo „prohledán celý díl (422 ploch)“ */
export function scanNote(rows: object, total?: { faces: number }): string {
  const p = partial.get(rows);
  if (p?.length) return tr(" – prohledána jen část dílu ({0}); vyberte plochu číslem F… / hranu E… nebo osu podle prvku", p.map((x) => tr("{0} z {1} {2}", x.scanned, x.total, tr(x.what))).join(", "));
  return total && total.faces > ENT_FIRST_LIMIT ? tr(" – prohledán celý díl ({0} ploch)", total.faces) : "";
}
