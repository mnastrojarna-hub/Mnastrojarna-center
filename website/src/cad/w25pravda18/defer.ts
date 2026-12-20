/**
 * Vlna 25 kolo 18 (stopa pravda): ÚSEK ZADÁNÍ, KTERÝ HODNOTU ODKLÁDÁ, JE SIGNÁL CHYBĚJÍCÍHO ZDROJE.
 *
 * Hlavní pravidlo kola 18 je zdroj hodnoty (value-source.ts): každá hodnota modelu musí mít zdroj. Tento modul je jen
 * doplňkový signál pro případ, kdy zadání číslo uvádí, ale samo říká, že neplatí jistě – „rozměry ověřit podle vzorku,
 * který zákazník dodá“, „poloha podle stávajícího dílu“, „délka viz náčrt v příloze“ (bez nahrané předlohy), „TBD“,
 * „wird nachgereicht“. Úsek věty (čárka, středník, tečka) se posuzuje sám – ne celá věta, takže číslo jinde ve větě
 * signál nezakryje (dřív se věty s číslicí nečetly vůbec: N22 / N17 ověření kola 17).
 *
 * Signál = druh výrazu, ne seznam vět: sloveso upřesnění / ověření / potvrzení, budoucí dodání hodnoty (zákazník dodá,
 * will be sent, wird nachgereicht), odkaz na věc mimo MNCAD (vzorek, stávající / původní díl, příloha, náčrt, foto) a
 * „není dáno“ (neurčen, unknown, offen). Zápor („není třeba ověřovat“) signál ruší. Úsek odpovídá, když pozdější zadání
 * (doplněk) uvádí totéž slovo s číslem nebo označením. Čisté funkce.
 */

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
/** úseky: tečka / středník / vykřičník / otazník / nový řádek, čárka s mezerou (desetinná čárka zůstává) */
const CLAUSE = /[.;!?\n](?=\s|$)|,\s+/u;
const W = "(?:\\p{L}+\\s+)";

/** upřesnění / ověření / potvrzení / dohoda (cs, en, de) */
const VERIFY = new RegExp(
  [
    "upresn\\p{L}*", "overi\\p{L}*", "overen\\p{L}*", "potvrd\\p{L}*", "dores\\p{L}*", "dolad\\p{L}*", "dohod\\p{L}*", "dodatecn\\p{L}*",
    "tbd", "tbc", "tba", `to\\s+be\\s+(?:confirmed|defined|advised|specified|determined|agreed|checked|verified|decided|clarified)`,
    `(?:confirm|verify|check|clarif)\\p{L}*\\s+${W}{0,3}(?:with|against|on|by|from)`, "pending",
    `wird\\s+(?:noch\\s+)?${W}?(?:mitgeteilt|nachgereicht|festgelegt|bestatigt|geklart|geliefert|angegeben|definiert)`, "nachgereicht",
    "(?:uber)?prufen", "bestatig\\p{L}*", "abstimm\\p{L}*", "abzustimmen", "zu\\s+klaren", "klaren",
  ].join("|"),
  "u",
);
/** budoucí dodání hodnoty / zákazník ji teprve dodá */
const LATER = new RegExp(
  [
    `bude\\s+${W}?(?:upresn|dodan|sdelen|potvrz|zadan|urcen|stanoven|doplnen|zaslan)\\p{L}*`,
    `zakaznik\\p{L}*\\s+${W}?(?:doda|posle|sdeli|upresni|potvrdi|urci|zada|doplni)\\p{L}*`,
    `(?:doda|posle|sdeli|upresni|potvrdi|urci|zada|doplni)\\p{L}*\\s+${W}?zakaznik\\p{L}*`,
    `customer\\s+(?:will\\s+)?${W}?(?:send|provide|supply|confirm|specify|advise|define)\\p{L}*`,
    `will\\s+be\\s+(?:sent|provided|confirmed|specified|defined|advised|supplied|clarified|given)`,
    `kunde\\p{L}*\\s+${W}?(?:liefert|schickt|nennt|teilt|gibt|bestatigt|sendet)`, "folg(?:t|en)", "pozdeji", "later", "spater",
  ].join("|"),
  "u",
);
/** věc mimo MNCAD: vzorek, stávající / původní díl (vždy) … */
const OUTSIDE = new RegExp(
  [
    `(?:dle|podle|viz|jako|odpovidajic\\p{L}*)\\s+${W}{0,2}(?:vzork|vzor[ue]?(?!\\p{L})|stavajic|puvodn|existujic|starsi|stare|dodan|realit|skutecnost|dilu\\s+zakaznik)`,
    `(?:per|as\\s+per|according\\s+to|match\\p{L}*|like|from)\\s+(?:the\\s+|our\\s+|their\\s+|a\\s+)?${W}?(?:sample|existing|original|old\\s+part|current\\s+part)`,
    `(?:nach|laut|gemass|wie|entsprechend)\\s+(?:dem\\s+|der\\s+|des\\s+)?${W}?(?:muster|vorhanden|bestehend|alten?\\s+teil|original)`,
  ].join("|"),
  "u",
);
/** … a příloha / náčrt / foto (jen bez nahrané předlohy – s předlohou podklad je) */
const ATTACH = new RegExp(
  [
    `(?:dle|podle|viz|jako)\\s+${W}{0,2}(?:prilo|nacrt|skic|fot|obrazk)`, `(?:nacrt|skic|foto|fotk|obrazek)\\p{L}*\\s+${W}{0,2}(?:v\\s+)?priloz?\\p{L}*`,
    `(?:see|per|as\\s+per|according\\s+to)\\s+(?:the\\s+)?${W}?(?:attach\\p{L}*|sketch|photo|picture|enclos\\p{L}*)`, `(?:sketch|photo|picture)\\s+(?:in\\s+the\\s+)?attach\\p{L}*`,
    `(?:siehe|laut|gemass|nach)\\s+(?:dem\\s+|der\\s+)?${W}?(?:anhang|anlage|skizze|foto|bild)`,
  ].join("|"),
  "u",
);
/** hodnota není dána */
const UNSET = /(?<![\p{L}])(?:neurcen\p{L}*|nezadan\p{L}*|neuveden\p{L}*|neznam\p{L}*|zatim\s+nevi\p{L}*|unknown|unclear|undecided|not\s+(?:yet\s+)?(?:known|defined|specified|given|decided|final|fixed)|unbekannt|unklar|noch\s+nicht\s+\p{L}+|offen)(?![\p{L}])/u;
/** zápor signálu: „není třeba ověřovat“, „no need to confirm“, „nicht nötig“ */
const NEG = /(?<![\p{L}])(?:neni\s+(?:treba|potreba|nutne)|nemusi|no\s+need|not\s+(?:required|necessary|needed)|nicht\s+(?:notig|erforderlich)|kein\p{L}*\s+\p{L}*\s*(?:notig|erforderlich))(?![\p{L}])/u;

export type DeferClause = { text: string; brief: number; why: "verify" | "later" | "outside" | "attach" | "unset" };

const has = (re: RegExp, s: string) => re.test(` ${s} `);

/** úseky zadání s odloženou / nejistou hodnotou (doslova) */
export function deferClauses(briefs: readonly string[], attached = false): DeferClause[] {
  const out: DeferClause[] = [];
  const seen = new Set<string>();
  briefs.forEach((b, bi) => {
    for (const raw of b.split(CLAUSE)) {
      const text = raw.replace(/\s+/g, " ").trim().replace(/^[„“"']|[„“"']$/g, "").trim();
      if (text.length < 3) continue;
      const f = fold(text);
      if (NEG.test(f)) continue;
      const why: DeferClause["why"] | null = has(VERIFY, f) ? "verify" : has(LATER, f) ? "later" : has(OUTSIDE, f) ? "outside" : !attached && has(ATTACH, f) ? "attach" : UNSET.test(f) ? "unset" : null;
      if (!why) continue;
      if (answeredLater(f, briefs.slice(bi + 1))) continue;
      if (seen.has(f)) continue;
      seen.add(f);
      out.push({ text, brief: bi, why });
    }
  });
  return out;
}

/** pozdější zadání odpovídá: uvádí totéž slovo úseku (kmen ≥ 5 písmen) spolu s číslem nebo označením */
function answeredLater(f: string, later: readonly string[]): boolean {
  if (!later.length) return false;
  const stems = [...new Set((f.match(/\p{L}{5,}/gu) ?? []).map((w) => w.slice(0, 5)))].filter((s) => !/^(?:upres|overi|potvr|zakaz|bude|custo|confi|verif|kunde|wird|nachg|later|pozde|spate)/.test(s));
  return later.some((t) => {
    const g = fold(t);
    if (!/\d/.test(g)) return false;
    return stems.some((s) => new RegExp(`(?<![\\p{L}])${s}`, "u").test(g));
  });
}
