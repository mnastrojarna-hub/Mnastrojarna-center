/**
 * Vlna 25 kolo 4 (stopa ux, nález cizího agenta T04): díra zadaná polárně na roztečné kružnici.
 *
 * `díra 8 skrz polárně Ø216 11,25` (EN `hole 8 through polar Ø216 11.25`, DE `bohrung 8 durch polar Ø216 11,25`) = poloha
 * na roztečné kružnici Ø216 (nebo poloměr: `polárně R108 11,25`, `polárně 108 úhel 11,25`) pod úhlem 11,25° od první
 * osy roviny kolmé na osu díry (osa Z: od +X k +Y), střed v ose dílu. Dřív šlo zadat jen x y – zaokrouhlené souřadnice
 * ze zadání (105,926; 21,070) daly na výkresu roztečnou kružnici Ø216,002. Poloha se teď počítá ze ZADANÉHO průměru,
 * takže kóta roztečné kružnice je přesně zadaná hodnota. Zápis se převede na běžné „v u v“ (každé „polárně“ = jedna díra);
 * nic se tiše nezaokrouhluje.
 *
 * Vlna 25 kolo 14 (drw5, cizí agent kola 13 T04): `díra 6 hloubka 10 polárně Ø60 5 v 0 0 70` přidalo k polární poloze
 * DRUHOU polohu [0; 0; 70] (agent myslel výšku čela) – výkres pak psal „4× Ø6“. „polárně“ a „v …“ na jednom řádku se teď
 * odmítnou s radou: polárně určuje polohu sám (díra začíná na povrchu tělesa), další díra = další řádek nebo pole.
 */
import { tr } from "./i18n";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const POLAR = new Set(["polarne", "polarni", "polarly", "polar", "polaren"]);
const ANGLE = new Set(["uhel", "angle", "winkel"]);
/** poloha „v x y [z]“ (EN at, DE bei) – s „polárně“ na jednom řádku se nekombinuje */
const AT = new Set(["v", "na", "at", "bei", "poloha", "position", "pos"]);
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
  const at = tokens.findIndex((t) => AT.has(fold(t)));
  if (at >= 0) throw new Error(tr("díra polárně: „{0}“ by přidalo další polohu díry – „polárně“ polohu určuje sám (díra začíná na povrchu tělesa); nekombinujte ho s „v x y [z]“: díra 6 hloubka 10 polárně Ø60 5 (další díry: pole kruhové N osa Z nebo další řádek)", tokens.slice(at, at + 4).join(" ")));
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
