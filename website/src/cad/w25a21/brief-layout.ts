/**
 * Vlna 25 kolo 6 (A21, stopa a21c): polohy děr ODVOZENÉ ze slov zadání – nejsou „doplněno agentem“, ale kontrolují se:
 *  - „4× Ø8 skrz, rozteč 80 × 40 souměrně ke středu desky“ → díry ve středu obálky ± 40 (X) a ± 20 (Y),
 *  - „dvě díry Ø8 souměrně ke středu s roztečí 60 ve směru X“ → střed ± 30 v X (bez směru: X nebo Y),
 *  - „na středu“, „uprostřed“, „ve středu“ → díra v ose / ve středu obálky (středová díra).
 * Rozteč je výslovný rozměr: jiná rozteč / nesouměrné díry = NESHODA. Roztečná kružnice („na roztečné kružnici Ø90“,
 * „rozteč Ø90“) je jiný údaj (brief-facts `pcr`). Čisté funkce bez jádra.
 */

export type BriefSym = { pitch: number[]; dir?: "x" | "y" };

const SYM_W = /\b(?:soumern\w*|symetri\w*|symmetri\w*)\b/;
/** lineární rozteč – ne roztečná kružnice („roztečné kružnici“, „rozteč Ø90“, „pitch circle“) */
const PITCH = /(?:roztec(?!n)\w*|pitch(?!\s+circle)|spacing|lochabstand|abstand|teilung)\s*(?:of\s+|von\s+)?(\d+(?:[.,]\d+)?)(?:\s*(?:mm\s*)?[×x*]\s*(\d+(?:[.,]\d+)?))?/u;
const num = (s: string) => Math.abs(Number(s.replace(",", ".")));

/** souměrné rozmístění z věty díry (složený text bez diakritiky); null = věta ho neuvádí */
export function symOf(text: string): BriefSym | null {
  const ft = text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  if (!SYM_W.test(ft)) return null;
  const m = PITCH.exec(ft);
  if (!m) return null;
  const pitch = [num(m[1]), ...(m[2] ? [num(m[2])] : [])];
  if (pitch.length === 2) return { pitch };
  const d = /(?:smer\w*|direction|richtung|ve\s+smeru|in)\s*([xy])\b|\b([xy])[- ]?(?:direction|richtung|smer\w*)\b|\bv\s+ose\s+([xy])\b|\bpodel\s+([xy])\b|\balong\s+([xy])\b/u.exec(ft.slice(m.index));
  const dir = d ? ((d[1] ?? d[2] ?? d[3] ?? d[4] ?? d[5]) as "x" | "y") : undefined;
  return dir ? { pitch, dir } : { pitch };
}

/** rozteč souměrně ke středu „rozteč …“ se nečte jako roztečná kružnice */
export const isLinearPitch = (ft: string): boolean => symOf(ft) !== null;
/** „rozteč 120 × 70“ bez slova „souměrně“ není roztečná kružnice Ø120; polohy zadání neuvádí, jen vzdálenosti (vlna 28, AG28-02) */
export const pairPitch = (ft: string): [number, number] | null => {
  const m = PITCH.exec(ft);
  return m && m[2] !== undefined ? [num(m[1]), num(m[2])] : null;
};

/** „na středu“, „uprostřed“, „ve středu“, „in the middle“, „in der Mitte“ = středová díra */
export const CENTER_W = /\b(?:uprostred\w*|(?:ve|na|do)\s+stred\w*|in\s+the\s+(?:middle|centre|center)|in\s+der\s+mitte)\b/;

/** možné polohy děr [u, v] v rovině kolmé na osu díry: střed obálky ± polovina rozteče */
export function symPositions(s: BriefSym, cu: number, cv: number): [number, number][][] {
  const [a, b] = s.pitch;
  if (b !== undefined) return [[[cu - a / 2, cv - b / 2], [cu + a / 2, cv - b / 2], [cu - a / 2, cv + b / 2], [cu + a / 2, cv + b / 2]]];
  const x: [number, number][] = [[cu - a / 2, cv], [cu + a / 2, cv]];
  const y: [number, number][] = [[cu, cv - a / 2], [cu, cv + a / 2]];
  return s.dir === "x" ? [x] : s.dir === "y" ? [y] : [x, y];
}

/** počet kusů souměrného rozmístění */
export const symCount = (s: BriefSym): number => (s.pitch.length === 2 ? 4 : 2);
