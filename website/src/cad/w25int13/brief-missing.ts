/**
 * Vlna 25 kolo 13 (A21, integrace – zkouška T02 přirozenou cestou): ZADÁNÍ SAMO ŘÍKÁ, ŽE ROZMĚR CHYBÍ.
 *
 * Nález integrace: „… kapsa 30 × 20, hloubka kapsy na výkrese chybí“ s kapsou hloubky 5 v desce 10 (zástupná hodnota bez
 * „?“) skončila HOTOVO, verified=1 – hloubka 5 prošla jako odvozená (10 − 5), „doplněno agentem 0“. Skrytý odhad tedy
 * prošel právě v případě, kdy zadání výslovně říká, že rozměr chybí (R23).
 *
 * Pravidlo: věta zadání, která jmenuje rozměr (hloubka, šířka, Ø, poloha, tolerance… cs/en/de) a říká, že chybí /
 * není uveden / neznámý („chybí“, „missing“, „not given“, „fehlt“, „nicht angegeben“…), drží předání K POTVRZENÍ
 * (nález „doplněno agentem“), dokud na výkrese není aspoň jedna kóta „?“ (`kóta aN doplní zákazník` nebo `odhad`).
 * Pozdější zadání nebo doplněk, který týž rozměr uvede číslem („Hloubka kapsy 6“), bod uzavře. Zápor („nic nechybí“,
 * „nothing is missing“, „nichts fehlt“) se nepočítá. Čistá funkce bez jádra; napojení v w25a21f/brief-extra.ts.
 */
import { tr } from "../i18n";
import type { DimRow } from "../dim-source";
import type { GeomFinding } from "../w25a21/brief-geom";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");

/** slova rozměru (text bez diakritiky) – kmen pro pozdější doplnění hodnoty */
const DIM = /(?<![\p{L}])(hloubk|sirk|delk|vysk|tloust|prumer|polomer|rozmer|kot[aeuy]|kotu|polo[hz]|roztec|uhel|uhlu|depth|width|length|height|thickness|diameter|radius|dimension|position|pitch|angle|tiefe|breite|lange|hohe|dicke|durchmesser|radius|mass|bemassung|teilung|winkel)\p{L}*/u;
/** chybí / není uveden / neznámý (cs, en, de) */
const MISSING = /(?<![\p{L}])(chybi|chybejici|neuveden\p{L}*|neni\s+(?:uveden|zadan|dan)\p{L}*|nezadan\p{L}*|nedava|neznam\p{L}*|missing|not\s+(?:given|specified|stated|provided)|unspecified|unknown|fehl(?:t|en|end\p{L}*)|nicht\s+(?:angegeben|gegeben|bemasst)|unbekannt)(?![\p{L}])/u;
/** zápor celé věty: „nic nechybí“, „nothing is missing“, „nichts fehlt“, „no dimension is missing“ */
const NONE = /(?<![\p{L}])(nic|zadn\p{L}*|nothing|none|no|nichts|kein\p{L}*)\s+(?:\p{L}+\s+){0,2}(chybi|is\s+missing|missing|fehlt)/u;
const NUM = /(?<![\d.,])\d+(?:[.,]\d+)?/;

/** tolerance bez hodnoty hlídají pravidla výkresu (R9–R11, R23 „?“ části kóty) – tady jen rozměr, který by model musel vymyslet */
const TOL = /(?<![\p{L}])toleran\p{L}*/u;
/** úsek věty: tečka, středník, čárka nebo konec řádku mimo desetinné číslo („6,5“ zůstane celé) */
const CLAUSE = /(?<!\d)[.;,\n]|[.;,\n](?!\d)/;

/** úseky zadání, které říkají, že rozměr chybí (doslova), a kmen jmenovaného rozměru */
export function declaredMissing(briefs: readonly string[]): { text: string; stem: string; at: number }[] {
  const out: { text: string; stem: string; at: number }[] = [];
  briefs.forEach((b, at) => {
    for (const raw of b.split(CLAUSE)) {
      const s = fold(raw);
      if (!MISSING.test(s) || NONE.test(s) || TOL.test(s)) continue;
      const d = DIM.exec(s);
      if (d) out.push({ text: raw.trim(), stem: d[1], at });
    }
  });
  return out;
}

/** nález K POTVRZENÍ, když zadání říká, že rozměr chybí, a list nemá žádnou kótu „?“ (R23) */
export function missingDeclaredFindings(briefs: readonly string[], rows: readonly DimRow[]): GeomFinding[] {
  const open = declaredMissing(briefs).filter((m) =>
    // pozdější zadání / doplněk uvádí týž rozměr číslem → hodnotu dal zákazník
    !briefs.slice(m.at + 1).some((b) => fold(b).split(CLAUSE).some((s) => s.includes(m.stem) && NUM.test(s) && !MISSING.test(s))),
  );
  if (!open.length) return [];
  if (rows.some((r) => r.status === "customer" || r.status === "estimate")) return [];
  return open.map((m) => ({
    kind: "added" as const,
    text: tr("zadání uvádí chybějící rozměr („{0}“) – model ho nesmí doplnit potichu: kótu označ „?“ (kóta aN doplní zákazník) nebo se zeptej (R23)", m.text),
  }));
}
