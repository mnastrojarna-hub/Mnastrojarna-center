/**
 * Vlna 25 kolo 4 (stopa ux, nález cizího agenta T04): díra zadaná polárně na roztečné kružnici.
 *
 * `díra 8 skrz polárně Ø216 11,25` (EN `hole 8 through polar Ø216 11.25`, DE `bohrung 8 durch polar Ø216 11,25`) = poloha
 * na roztečné kružnici Ø216 (nebo poloměr: `polárně R108 11,25`, `polárně 108 úhel 11,25`) pod úhlem 11,25° od první
 * osy roviny kolmé na osu díry (osa Z: od +X k +Y), střed v ose dílu. Dřív šlo zadat jen x y – zaokrouhlené souřadnice
 * ze zadání (105,926; 21,070) daly na výkresu roztečnou kružnici Ø216,002. Poloha se teď počítá ze ZADANÉHO průměru,
 * takže kóta roztečné kružnice je přesně zadaná hodnota. Zápis se převede na běžné „v u v“ (každé „polárně“ = jedna díra,
 * jde kombinovat s „v x y“); nic se tiše nezaokrouhluje.
 */
import { tr } from "./i18n";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const POLAR = new Set(["polarne", "polarni", "polarly", "polar", "polaren"]);
const ANGLE = new Set(["uhel", "angle", "winkel"]);
const NUM = /^[+-]?(\d+[.,]?\d*|[.,]\d+)°?$/;
const num = (t: string) => Number(t.replace(",", ".").replace(/°$/, ""));
/** číslo do tokenu bez exponentu (parser čísel agenta exponent nezná) */
const tok = (v: number) => {
  const s = (Math.abs(v) < 1e-12 ? 0 : v).toFixed(12).replace(/0+$/, "").replace(/\.$/, "");
  return s === "-0" ? "0" : s;
};

/** `polárně Ø216 11,25` → `at u v`; `null` = řádek zápis nemá. Chybný zápis = výjimka s ukázkou. */
export function polarHoleTokens(tokens: readonly string[]): string[] | null {
  if (!tokens.some((t) => POLAR.has(fold(t)))) return null;
  const out: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    if (!POLAR.has(fold(tokens[i]))) {
      out.push(tokens[i]);
      continue;
    }
    let r: number | null = null;
    let j = i + 1;
    const t = tokens[j] ?? "";
    const m = /^([ØøRr⌀])?\s*([+-]?(?:\d+[.,]?\d*|[.,]\d+))$/.exec(t);
    if (m) {
      const v = num(m[2]);
      r = m[1] && /[Øø⌀]/.test(m[1]) ? v / 2 : v;
      j++;
    } else if (/^[Øø⌀]$/.test(t) && NUM.test(tokens[j + 1] ?? "")) {
      r = num(tokens[j + 1]) / 2;
      j += 2;
    }
    if (j < tokens.length && ANGLE.has(fold(tokens[j]))) j++;
    const a = NUM.test(tokens[j] ?? "") ? num(tokens[j]) : null;
    if (r === null || !(r > 0) || a === null || !Number.isFinite(a))
      throw new Error(tr("díra polárně: „{0}“ – zadejte roztečnou kružnici a úhel: díra 8 skrz polárně Ø216 11,25 (nebo polárně R108 úhel 11,25)", tokens.slice(i, j + 1).join(" ")));
    const rad = (a * Math.PI) / 180;
    out.push("at", tok(r * Math.cos(rad)), tok(r * Math.sin(rad)));
    i = j;
  }
  return out;
}
