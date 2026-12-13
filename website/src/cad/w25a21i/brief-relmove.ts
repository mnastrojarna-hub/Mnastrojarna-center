/**
 * Vlna 25 kolo 12 (A21, stopa a21i – vyvrácení ověření kola 11, d07 / k09): RELATIVNÍ POSUN DÍRY.
 *
 * „Díru posunout o 10 mm doprava.“ se dřív nečetlo vůbec: věta neměla novou polohu „x; y“, takže nebyla posunem, číslo 10
 * měl model (tloušťka) a pojistka nepřečtené věty ji pustila – model s dírou v PŮVODNÍ poloze byl HOTOVO a správný model
 * s posunutou dírou NESHODA. Teď se posun o N se směrem spočítá proti původní poloze díry ze zadání:
 *  - cs „o 10 mm doprava / vpravo / doleva / vlevo / nahoru / dolů“, „ve směru +X / −X / +Y / −Y“,
 *  - en „15 mm to the right / left“, „by 10 mm up / down“, „in +X / −Y (direction)“,
 *  - de „um 10 mm nach rechts / links / oben / unten“, „in +X-Richtung“.
 * Doprava = +X, nahoru = +Y (poloha díry v rovině kolmé na osu, jako v zadání „x; y“). Věta posunu bez směru („posunout
 * o 10 mm“) nebo se dvěma směry se nehádá: otázka R23 (K POTVRZENÍ) – w25a21g/brief-general.ts `applyMoves`.
 * Čisté funkce bez jádra; volá je w25a21g/brief-general.ts (napojení krátkými řádky).
 */

/** text bez diakritiky, malými písmeny (jako fold v brief-general.ts) */
type Folded = string;

const N = String.raw`(\d+(?:[.,]\d+)?)`;
/** velikost posunu: „o 10 (mm)“, „by 10“, „um 10“, nebo „10 mm“ (číslo s mm, ne Ø a ne poloha „x; y“) */
const BY = [
  new RegExp(String.raw`(?<![\p{L}])(?:o|by|um)\s+${N}(?![\d])`, "u"),
  new RegExp(String.raw`(?<![Ø⌀\d.,;])(?<![Ø⌀]\s)${N}\s*mm(?![\p{L}])`, "u"),
];
/** slova směru → jednotkový vektor [x, y] */
const DIRS: [RegExp, [number, number]][] = [
  [/(?<![\p{L}])(?:doprava|vpravo|napravo|(?:to\s+the\s+)?right(?:wards?)?|nach\s+rechts|rechts)(?![\p{L}])/u, [1, 0]],
  [/(?<![\p{L}])(?:doleva|vlevo|nalevo|(?:to\s+the\s+)?left(?:wards?)?|nach\s+links|links)(?![\p{L}])/u, [-1, 0]],
  [/(?<![\p{L}])(?:nahoru|vzhuru|upwards?|up|nach\s+oben)(?![\p{L}])/u, [0, 1]],
  [/(?<![\p{L}])(?:dolu|downwards?|down|nach\s+unten)(?![\p{L}])/u, [0, -1]],
];
/** „ve směru +X“, „in −Y direction“, „in +X-Richtung“, „směr −X“ (znaménko povinné – bez něj je směr nejasný) */
const AXIS = /(?<![\p{L}\d])([+\-−])\s?([xy])(?![\p{L}\d])/u;

export type RelMove = { by: [number, number] | null };

/**
 * relativní posun ve větě posunu (bez nové polohy „x; y“); null = věta není relativní posun (nemá „o N“ / „by N“ / „N mm“).
 * `by` null = velikost je, směr chybí nebo je nejasný → otázka R23.
 */
export function relMove(s: Folded): RelMove | null {
  const m = BY.map((re) => re.exec(s)).find((x) => x);
  if (!m) return null;
  const d = Math.abs(Number(m[1].replace(",", ".")));
  if (!(d > 0)) return null;
  const hits: [number, number][] = DIRS.filter(([re]) => re.test(s)).map(([, v]) => v);
  const ax = AXIS.exec(s);
  if (ax) {
    const sg = ax[1] === "+" ? 1 : -1;
    hits.push(ax[2] === "x" ? [sg, 0] : [0, sg]);
  }
  const uniq = [...new Map(hits.map((v) => [v.join(","), v])).values()];
  if (uniq.length !== 1) return { by: null };
  return { by: [uniq[0][0] * d, uniq[0][1] * d] };
}
