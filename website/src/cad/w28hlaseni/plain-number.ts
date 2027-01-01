/**
 * Čísla s exponentem v textovém příkazu („v -125 -103 1.26e-14“): program agenta vypíše nulu po otočení jako 1,26·10⁻¹⁴ a takové
 * slovo příkazy nečetly jako číslo (⚠ parse.unused, poloha bez Z). Před rozborem se přepíšou na desetinný zápis; text
 * v uvozovkách zůstává doslovný a exponent musí mít znaménko („1e-5“, „2.5E+3“), aby se nezměnilo označení typu „1E5“.
 */
const WORD = /"[^"]*"|„[^“”]*[“”]|'[^']*'|[^\s;,"„']+(?:,\d[^\s;,"„']*)*/g;
const NUMBER = /^([øØ⌀rR]?)([+-]?\d+(?:[.,]\d+)?)[eE]([+-]\d{1,3})(mm|°)?$/;

export function plainNumber(word: string): string {
  const m = NUMBER.exec(word);
  if (!m) return word;
  const v = Number(`${m[2].replace(",", ".")}e${m[3]}`);
  if (!Number.isFinite(v) || Math.abs(v) >= 1e12) return word;
  const s = v.toFixed(9).replace(/\.?0+$/, "");
  return `${m[1]}${s === "-0" ? "0" : s}${m[4] ?? ""}`;
}

export const plainNumbers = (line: string): string => (/\d[eE][+-]\d/.test(line) ? line.replace(WORD, plainNumber) : line);
