/**
 * Vlna 25 kolo 9 (A21, stopa a21f – nálezy V8-5 ověření kola 8): zápisy čísel zadání, které se dřív četly špatně. Úprava
 * textu zadání PŘED čtením jednotek a údajů (volá ji `w25a21d/brief-normalize.ts` – jedno místo pro všechny cesty):
 *
 *  - oddělovač tisíců mezerou „1 200 × 300 × 20“ (i nezlomitelná / úzká mezera) → „1200 × 300 × 20“ – jen u rozměru
 *    (vedle ×, Ø nebo mm), dřív „1“ a „200“ zvlášť → falešná NESHODA správného modelu 1200,
 *  - oddělovač tisíců tečkou v německém zadání „Platte 1.200 × 300 × 20“ → 1200 (v němčině je desetinná čárka),
 *  - DE / CS poloha lomítkem „bei 10/10“, „v 10/10“ → „bei 10; 10“ (dřív se poloha nečetla → planá žlutá),
 *  - palcové zlomky „1/2 in“, „4 x 2 x 1/2 in“, „1 1/2 in“, „Ø1/4 in“ → desetinné číslo (0.5 …), jen když za zlomkem
 *    (v řetězu rozměrů) následuje palcová jednotka; převod na mm pak udělá `brief-units.ts`.
 * Čistá funkce, idempotentní.
 */

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const DE_W = /\b(?:platte|bohrung\w*|durchgehend\w*|dicke|breite|lange|hohe|tief\w*|scheibe|welle|werkstoff|stahl|nut|fase|senkung\w*|gewinde\w*|bei|vom|mit|und|wird|aenderung|anderung|korrektur|kunde\w*)\b/;
/** palcová jednotka za řetězem rozměrů („ x 2 x 1/2 in“, „ in“) */
const INCH_AFTER = /^(?:\s*(?:[×x*]|and|und|a|;|,)\s*(?:[Ø⌀]\s*)?\d+(?:[.,]\d+)?(?:\s+\d+\s*\/\s*\d+|\s*\/\s*\d+)?)*\s*(?:in(?:ch(?:es)?)?|″|"|zoll|palc\w*|palec)(?![\p{L}])/u;
const DENOMS = new Set([2, 4, 8, 16, 32, 64]);
const fmt = (v: number) => String(Math.round(v * 1e6) / 1e6);

export function briefPre(text: string): string {
  let s = text;
  // poloha lomítkem za předložkou (ne palcový zlomek – za ním by byla jednotka)
  s = s.replace(/(?<![\p{L}])(bei|at|v|ve|in|auf)\s+(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)(?![\d/])(?!\s*(?:in(?:ch(?:es)?)?|″|"|zoll|palc\w*)(?![\p{L}]))/giu, "$1 $2; $3");
  // palcové zlomky
  s = s.replace(/(?<![\d.,/])(?:(\d+)[\s-]+)?(\d+)\s*\/\s*(\d+)(?![\d/])/gu, (m, whole: string | undefined, a: string, b: string, at: number, all: string) => {
    const den = Number(b);
    if (!DENOMS.has(den) || Number(a) <= 0) return m;
    if (!INCH_AFTER.test(all.slice(at + m.length))) return m;
    const v = (whole ? Number(whole) : 0) + Number(a) / den;
    return fmt(v);
  });
  // tisíce mezerou – jen rozměr (vedle ×, Ø, mm)
  s = s.replace(/(?<![\d.,])([1-9]\d{0,2})((?:[   ]\d{3})+)(?![\d]|[.,]\d)/gu, (m, a: string, rest: string, at: number, all: string) => {
    const before = all.slice(Math.max(0, at - 3), at);
    const after = all.slice(at + m.length, at + m.length + 6);
    if (!/(?:[×x*]\s*|[Ø⌀]\s*)$/u.test(before) && !/^\s*(?:[×x*]|mm\b)/u.test(after)) return m;
    return a + rest.replace(/[   ]/g, "");
  });
  // tisíce tečkou – jen německé zadání (desetinná čárka)
  if (DE_W.test(fold(s))) s = s.replace(/(?<![\d.,])([1-9]\d{0,2})((?:\.\d{3})+)(?![\d]|,\d)/gu, (m, a: string, rest: string) => a + rest.replace(/\./g, ""));
  return s;
}
