/**
 * Vlna 25 kolo 18 (pravda, AG1-02): JEDEN SEZNAM POŽADAVKŮ KÓT pro `výkres dokótovat`, `výkres kontrola úplnosti` i bránu
 * exportu (všechny volají sheetDimCheck) – a detekce NEÚČINNÉ OPAKOVANÉ OPRAVY.
 *
 * Z fronty hlášení: agent opakoval `výkres dokótovat` dokola, výsledek se neměnil (STOP „kóty neúplné“ pořád s týmiž
 * položkami) a dokótovat u části chybějících položek nic neřekl – kontrola je chtěla, dokótovat je mlčky přeskočil.
 *  - `silent`: položky, které kontrola po dokótování hlásí jako chybějící, ale dokótovat je neuvedl mezi „nejde doplnit“
 *    → přidají se do téhož výpisu (jeden seznam, žádná mlčky vynechaná položka);
 *  - `repeat`: dokótovat nic nedoplnil a chybějící položky jsou tytéž jako po minulém dokótování téhož listu → další opakování
 *    nic nezmění: ⚠ drawing.fill-repeat s radou (kóta ručně, nebo `předat blokováno` a nahlásit).
 * Otisk se ukládá do voleb listu (`fillTried`), takže platí i mezi běhy CLI (`--resume`).
 */
export type FillRepeat = { key: string; repeat: boolean; silent: string[] };

const norm = (s: string) => s.replace(/\s+/g, " ").trim();

export function fillRepeat(prevKey: string | undefined, failed: readonly string[], missing: readonly string[], changed: boolean): FillRepeat {
  const miss = [...new Set(missing.map(norm))].sort();
  const key = miss.join(" | ");
  const fl = new Set(failed.map(norm));
  const silent = miss.filter((m) => !fl.has(m));
  return { key, repeat: !changed && miss.length > 0 && prevKey === key, silent };
}
