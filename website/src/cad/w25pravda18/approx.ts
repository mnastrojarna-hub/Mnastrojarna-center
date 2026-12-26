/**
 * Vlna 25 kolo 18 (stopa pravda): PŘIBLIŽNÉ ČÍSLO ZADÁNÍ NENÍ ZDROJ.
 *
 * „Deska přibližně 100 × 60 × 10, díra cca Ø10“ dřív prošla jako HOTOVO (ověření kola 17, N14 / N27): číslo se četlo jako
 * výslovný rozměr. Teď: číslo (nebo řetěz „A × B × C“), před kterým stojí značka přibližnosti (cca, asi, zhruba,
 * přibližně, about, approx., roughly, etwa, ungefähr, ~, ≈ …), je jen ODHAD zadání – model ho smí použít, ale hodnota nemá
 * jistý zdroj (R23, K POTVRZENÍ). Značka platí jen na nejbližší číselnou skupinu za ní (nejvýš dvě slova mezi), ne na
 * celou větu: „díra zhruba Ø12 skrz v 50; 30“ – přibližný je jen průměr. Čisté funkce.
 */

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");

/** značky přibližnosti (složený text: bez diakritiky, malá písmena) */
const MARK = /(?<![\p{L}\d])(?:cca|ca|circa|cirka|zirka|pribl|priblizne|priblizny|priblizna|pribliznych|asi|zhruba|okolo|kolem|odhadem|radove|about|approx|approximately|approximate|around|roughly|nearly|etwa|ungefahr|ungef|rund|annahernd|naherungsweise)\.?(?![\p{L}])|[~≈]/gu;
/** po značce: nejvýš dvě slova bez číslic (průměr, dia, tloušťky …), pak číselná skupina s volitelným Ø / R / M */
const AFTER = /^\s*(?:[:=]\s*)?(?:(?:[\p{L}]+\.?|[Ø⌀ø])\s+){0,2}?([Ø⌀øRrMm]?\s?\d+(?:[.,]\d+)?(?:\s*(?:mm|cm)\b)?(?:\s*[×xX*]\s*[Ø⌀ø]?\s?\d+(?:[.,]\d+)?(?:\s*(?:mm|cm)\b)?)*)/u;
const NUM = /\d+(?:[.,]\d+)?/g;

export type ApproxValue = { v: number; quote: string; brief: number };

/** čísla zadání, která jsou jen přibližná (s doslovnou citací „značka … číslo“) */
export function approxValues(briefs: readonly string[]): ApproxValue[] {
  const out: ApproxValue[] = [];
  briefs.forEach((raw, bi) => {
    // skládání zachová délku textu (NFD + odstranění diakritiky po znacích) – pozice platí i v původním textu
    const f = [...raw].map((ch) => fold(ch).slice(0, 1) || ch).join("");
    for (const m of f.matchAll(MARK)) {
      const word = m[0].replace(/\.$/, "");
      const at = m.index! + m[0].length;
      const rest = f.slice(at);
      const g = AFTER.exec(rest);
      if (!g) continue;
      // „kolem / around / okolo“ + Ø = rozmístění po kružnici, ne přibližnost
      if (/^(?:kolem|okolo|around)$/.test(word) && /^\s*[Ø⌀ø]/u.test(rest)) continue;
      // „rund“ jen přímo před číslem (jinak tvar: „rund Ø20“, „Rundstab“)
      if (word === "rund" && !/^\s*\d/.test(rest)) continue;
      const end = at + g.index + g[0].length;
      const quote = raw.slice(m.index!, end).replace(/\s+/g, " ").trim();
      for (const n of g[1].matchAll(NUM)) out.push({ v: Math.abs(Number(n[0].replace(",", "."))), quote, brief: bi });
    }
  });
  return out;
}

/** texty zadání bez přibližných skupin (zbytek = jistá čísla zadání) */
export function withoutApprox(briefs: readonly string[]): string[] {
  const quotes = approxValues(briefs);
  return briefs.map((b, i) => quotes.filter((q) => q.brief === i).reduce((t, q) => t.split(q.quote).join(" "), b.replace(/\s+/g, " ")));
}

/** po značce: nejvýš dvě slova, pak slovo polohy (uprostřed, střed, middle, centre, Mitte …) */
const POS_AFTER = /^\s*(?:\p{L}+\s+){0,2}?(?:uprostred\p{L}*|stred\p{L}*|v\s+ose|middle|centre\p{L}*|center\p{L}*|central\p{L}*|mitte\p{L}*|mittig\p{L}*|zentr\p{L}*)(?![\p{L}])/u;

/** poloha zadaná jen přibližně („roughly in the middle“, „zhruba uprostřed“, „etwa mittig“) – doslovné citace */
export function approxPositions(briefs: readonly string[]): string[] {
  const out: string[] = [];
  for (const raw of briefs) {
    const f = [...raw].map((ch) => fold(ch).slice(0, 1) || ch).join("");
    for (const m of f.matchAll(MARK)) {
      const at = m.index! + m[0].length;
      const g = POS_AFTER.exec(f.slice(at));
      if (!g) continue;
      const q = raw.slice(m.index!, at + g[0].length).replace(/\s+/g, " ").trim();
      if (!out.includes(q)) out.push(q);
    }
  }
  return out;
}
