/**
 * Několik čísel v jednom poli (souřadnice X Y Z). Desetinná čárka i tečka platí stejně, oddělovač je středník, mezera nebo „čárka mezera“:
 * „12,5; 3; 4“ = „12,5 3 4“ = „12.5, 3, 4“. Čárky bez mezer oddělují jen tehdy, když jinak rozlišit nejde („10,5,3“ = tři čísla).
 */
export function numList(text: string): number[] {
  const t = text.trim();
  if (!t) return [];
  const parts = t.includes(";") ? t.split(";") : /\s/.test(t) ? t.split(/\s+/).map((x) => x.replace(/,$/, "")) : t.split(",");
  return parts.map((x) => x.trim()).filter(Boolean).map((x) => Number(x.replace(/\s/g, "").replace(",", ".").replace("−", "-")));
}
