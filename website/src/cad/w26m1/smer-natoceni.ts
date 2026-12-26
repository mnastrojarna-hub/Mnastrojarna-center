/**
 * Vlna 26, stopa M1 (M26-08, A21): SMĚR NATOČENÍ kruhového pole děr. +15° a −15° jsou dvě různá (zrcadlová) pole, kontrola zadání
 * ale brala obě jako shodu. Směr se čte ze slov hodinových ručiček (pohled shora, +Z); bez směru model natočený po směru
 * hodinových ručiček není chyba, ale otázka na uživatele. Čistá funkce: 1 = proti směru (kladný úhel), −1 = po směru, null = neuveden.
 */
export function turnDirection(text: string): 1 | -1 | null {
  const s = text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  if (/proti\s+smeru|counter[\s-]*clockwise|anti[\s-]*clockwise|\bccw\b|gegen\s+(?:den\s+)?uhrzeiger|entgegen\s+dem\s+uhrzeiger/.test(s)) return 1;
  if (/(?:po|ve)\s+smeru\s+(?:chodu\s+)?hod|\bclockwise|\bcw\b|im\s+uhrzeiger/.test(s)) return -1;
  return null;
}
