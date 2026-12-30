/**
 * Běžné obraty zadání → tvar, kterému čtečka rozumí (vlna 28, AG28-01): „vzdálenost od hrany 15“, „10 mm Randabstand“,
 * „OD 30, ID 20“, „bore 40 H7“, „4 holes 9 mm“. Mění jen zápis, nikdy hodnotu; používá ji čtení zadání i kontrola A21, aby
 * obě četly totéž.
 */
import { readSentence } from "../w28vety/frame";
import { geomPhrases, type GeomText } from "./geom-phrases";

const N = String.raw`\d+(?:[.,]\d+)?`;
const RULES: [RegExp, string][] = [
  // „se čtyřmi děrami“ → „s 4 díry“ (čtečka počítá číslem a prvním pádem)
  ...([["dvěma", 2], ["třemi", 3], ["čtyřmi", 4], ["pěti", 5], ["šesti", 6], ["osmi", 8]] as const).map(([w, n]): [RegExp, string] => [new RegExp(String.raw`(?<!\p{L})${w}(?=\s+(?:děr|dír|otvor|závit)\p{L}*)`, "giu"), String(n)]),
  [/(?<!\p{L})(?:děrami|dírami|otvory)(?!\p{L})/giu, "díry"],
  ...([["zwei", 2], ["drei", 3], ["vier", 4], ["fünf", 5], ["sechs", 6], ["acht", 8]] as const).map(([w, n]): [RegExp, string] => [new RegExp(String.raw`(?<!\p{L})${w}(?=\s+(?:Gewinde|Durchgangs)?\s?(?:bohrung|löcher))`, "giu"), String(n)]),
  [new RegExp(String.raw`(?<=\d\s+)(?:gewinde|závit(?:y|ů|em)?|threads?|tapped\s+holes?|gewindebohrungen)\s+(?=M\d)`, "giu"), "× "],
  [/\s+(?:a|and|und)\s+(?:(?:an?|the|eine[rm]?)\s+)?(?=uprostřed\s+(?:je\s+)?(?:dír|otv)|(?:(?:střed|centr|central|mittl)\p{L}*\s+)(?:dír|otv|hole|bore|bohr)|bohrung\s+mittig)/giu, ", "],
  [new RegExp(String.raw`(?<![\d.,])((?:\d+|one|two|three|four|five|six|eight|an?)\s+)?(${N})\s*(?:mm\s+)?([A-HJS]{1,2}\d{1,2})\s+(through\s+)?holes?\b`, "giu"), "$1hole Ø$2 $3 $4"],
  // „8 děr Ø13 na kružnici Ø145“ – kružnice děr je roztečná
  [/(?<!\p{L})(na|po)\s+kružnici(?=\s+(?:o\s+průměru\s+)?[Øø⌀\d])/giu, "$1 roztečné kružnici"],
  [/(?<!\p{L})auf\s+(?:einem\s+|dem\s+)?Kreis(?=\s+[Øø⌀\d])/giu, "auf Teilkreis"],
  // „z 11 373“, „materiál 12 050“ – jakost ČSN psaná s mezerou je materiál, ne dva rozměry
  [/(?<=(?<!\p{L})(?:z|ze|materiál\p{L}*|mat\.)\s+)(1[0-9])\s+(\d{3})(?![\d.,]*\d|\s*(?:mm|[×x*]))/giu, "ČSN $1$2"],
  // „kostka s dírou 16 H7“ – instrumentál jednoho otvoru
  [new RegExp(String.raw`(?<!\p{L})(?:dírou|otvorem)(?=\s+[Øø⌀]?\s*${N})`, "giu"), "díra"],
  // „Flange 160 OD“, „150 by 100 by 12“, „6082 aluminium“
  [new RegExp(String.raw`(?<![\d.,Øø⌀])(${N})\s*(?:mm\s*)?O\.?D\b\.?`, "gu"), "outer Ø$1"],
  [new RegExp(String.raw`(?<![\d.,Øø⌀])(${N})\s*(?:mm\s*)?I\.?D\b\.?`, "gu"), "inner Ø$1"],
  [new RegExp(String.raw`(?<=\d)\s*(?:mm\s*)?by\s+(?=${N})`, "giu"), " × "],
  [new RegExp(String.raw`(?<=\bon\s+(?:an?\s+|the\s+)?)(${N})\s*(?:mm\s+)?(bolt circle|pitch circle|PCD|BCD?)(?!\p{L})`, "giu"), "$2 Ø$1"],
  [/(?<![\d.,])([1-8]\d{3})(-T\d+)?\s+(alumini?um|dural\p{L}*|hliník\p{L}*)(?!\p{L})/giu, "$3 EN AW-$1$2"],
  // „dural 6082“, „aluminium 6082“ – řada hliníku podle EN
  [/(?<!\p{L})(dural\p{L}*|hliník\p{L}*|alumini?um|alu)\s+(?:AW[\s-]*)?(?=[1-8]\d{3}(?![\d.,]*\d))/giu, "$1 EN AW-"],
  // „Make a flange …“ je objednávka dílu, ne změna rozměru
  [/^\s*(?:please\s+)?(?:make|create|design|draw)\s+(?:me\s+)?(?=an?\s)/iu, ""],
  [/(?<!\p{L})mittelbohrung(?!\p{L})/giu, "Bohrung mittig"],
  [/(?<!\p{L})innendurchmesser\s+(?=\d)/giu, "innen Ø"],
  [/(?<!\p{L})au(?:ß|ss)endurchmesser\s+(?=\d)/giu, "außen Ø"],
  [new RegExp(String.raw`(v\s+rozích[^.;]{0,30}?${N}\s*mm\s+od\s+)(?:okraje|kraje|krajů|hrany)(?!\p{L})`, "giu"), "$1okrajů"],
  [new RegExp(String.raw`(?:an?\s+)?(${N})\s*mm\s+(pitch|bolt)\s+circle`, "giu"), "$2 circle Ø$1"],
  [new RegExp(String.raw`\b((?:cent(?:ral|re|er)|through)\s+(?:hole|bore))\s+(?:of\s+)?(${N})\s*mm(?!\s*(?:deep|from))`, "giu"), "$1 Ø$2"],
  // „shaft 40 mm diameter, 250 mm long“
  [new RegExp(String.raw`(?<![\d.,])(${N})\s*mm\s+(?:in\s+)?dia(?:meter|\.)?(?!\p{L})\s*(?:,|and|by|x|×)?\s*(${N})\s*mm\s+(?:long|in\s+length)`, "giu"), "Ø$1 × $2 mm"],
  // „materiál 11 600“ – třída oceli podle ČSN
  [/(?<!\p{L})(materiál\p{L}*|mat\.)\s+(?=1[0-7]\s?\d{3}(?![\d.,]*\d))/giu, "$1 ocel "],
  [new RegExp(String.raw`(?<!\p{L})Flachstahl\s+(?=${N}\s*(?:mm\s*)?[x×]\s*${N})`, "giu"), "Flachstab "],
  // „a 30 mm diameter shoulder 50 mm long“
  [new RegExp(String.raw`(?<![\d.,])(${N})\s*mm\s+dia(?:meter|\.)?\s+(shoulder|step)\s+(${N})\s*mm\s+long`, "giu"), "$2 Ø$1 × $3 mm"],
  // „Steel bar 300 x 50 x 15“ – rozměr za slovem steel není označení oceli
  [new RegExp(String.raw`(?<!\p{L})steel\s+(\p{L}+(?:\s+\p{L}+)?)\s+(?=${N}\s*(?:mm\s*)?[x×]\s*${N})`, "giu"), "$1, steel, "],
  // zkratky jen velkými písmeny – české „od 30“ je předložka
  [new RegExp(String.raw`\bO\.?D\.?\s*[:=]?\s*[Øø⌀]?\s*(?=${N})`, "gu"), "outer Ø"],
  [new RegExp(String.raw`\bI\.?D\.?\s*[:=]?\s*[Øø⌀]?\s*(?=${N})`, "gu"), "inner Ø"],
  // „hole 25 H7“, „shaft 40 h6“, „čep 18 h6“ – číslo s uložením za dírou nebo hřídelem je průměr
  [new RegExp(String.raw`(?<!\p{L})(díra|díry|otvor|bore|holes?|shaft|pin|bohrung(?:\s+mittig)?|mittelbohrung|welle|zapfen|hřídel|čep)\s+(?=${N}\s*(?:mm\s*)?[A-Z]{1,2}\d)`, "giu"), "$1 Ø"],
  [new RegExp(String.raw`(\d+\s*[x×]?\s*(?:through\s+)?holes?)\s+(?:of\s+)?(${N})\s*mm(?=\s+(?:on|at|in|dia)\b|,?\s+${N}\s*mm\s+from)`, "giu"), "$1 Ø$2"],
  [new RegExp(String.raw`(?<![\d.,])((?:\d+|one|two|three|four|five|six|eight|an?)\s+)?(${N})\s*mm\s+(through\s+)?holes?\b`, "giu"), "$1hole Ø$2 $3"],
  [new RegExp(String.raw`(?:ve?\s+|im\s+|at\s+)?(?:vzdálenost\p{L}*\s+(?:středů?\s+)?od\s+(?:okraj|hran|kraj)\p{L}*|edge\s+distance|distance\s+from\s+(?:the\s+)?edges?|randabstand)(?:\s+(?:je|of|von)|\s*[:=])?\s+(${N})(?:\s*mm)?(?![\d,.]*\d)`, "giu"), "$1 mm od okrajů"],
  [new RegExp(String.raw`(?:mit\s+|with\s+(?:an?\s+)?)?(${N})\s*mm\s+(?:randabstand|edge\s+distance|vom\s+rand)`, "giu"), "$1 mm od okrajů"],
  [new RegExp(String.raw`\b(ramen\p{L}*|legs|schenkel)\s+(${N})\s*(?:mm\s*)?(?:a|and|und)\s+(${N})`, "giu"), "$1 $2 × $3"],
  [new RegExp(String.raw`(?:Ø|(?<!\p{L})(?:diameter|průměr|durchmesser))\s*(${N})(?:\s*mm)?\s+(?:délk[ay]|dl\.|length|länge)\s+(?=${N})`, "giu"), "Ø$1 × "],
  // „x=40 y=50“ → „(40; 50)“
  [new RegExp(String.raw`(?<![\p{L}\d])x\s*=\s*(${N})\s*[,;]?\s*y\s*=\s*(${N})(?![\d.,]*\d)`, "giu"), "($1; $2)"],
  // „středová díra 70 H7“, „6x díra 14 na roztečné kružnici“; „hloubka díry 14 v 20; 25“ průměr není
  [new RegExp(String.raw`(?<!\p{L})(?<!(?:hloub\p{L}*|poloměr\p{L}*|počet|rozteč\p{L}*|os[aoy]|střed[yuů]?)\s+)(dír[ayu]|děr|otvor[yu]?)\s+(${N})(?=\s*(?:mm\s*)?(?:[A-HJS]{1,2}\d{1,2}(?!\d)|(?:na|v|ve|skrz)\s))`, "gu"), "$1 Ø$2"],
  [new RegExp(String.raw`(?<![\d.,])(${N})\s*mm\s+(cent(?:ral|re|er))\s+(hole|bore)\b`, "giu"), "$2 $3 Ø$1"],
  [new RegExp(String.raw`(?<!\p{L})kanten\s+(${N}\s*[x×]\s*45\s*°)\s+gefast`, "giu"), "Fase $1"],
  [/(\d+)\s*[x×]\s*(?:holes?|dír[ayu]|děr|otvor[yu]?)\s+(?=Ø)/giu, "$1× "],
  [/\s+(?:a|and|und)\s+(?=\d+\s*[x×]\s*Ø)/giu, ", "],
  // „z plechu 2 mm“, „2 mm sheet metal“, „3 mm Blech“ → tloušťka
  [new RegExp(String.raw`((?:z|ze)\s+plechu)\s+(?=${N}\s*mm)`, "giu"), "$1 tl. "],
  [new RegExp(String.raw`((?:aus|from|of)\s+(?:blech|sheet(?:[\s-]*metal)?))\s+(?:t\s*=\s*)?(${N})\s*mm`, "giu"), "$1 t = $2 mm"],
  [new RegExp(String.raw`(?<![\d.,×x*]\s*)(${N})\s*mm\s+(sheet(?:[\s-]*metal)?|blech)(?!\p{L})`, "giu"), "$2 t = $1 mm"],
];
/** plechový úhelník: „vnitřní rádius 3“ je poloměr ohybu, ne zaoblení hrany */
const SHEET = /plech|sheet(?:[\s-]*metal)?\b|blech/iu;
const ANGLE = /úhelník|ramen|\bangle\b|\blegs?\b|winkel|schenkel/iu;
const INNER_R = /(?:vnitřní\s+(?:rádius|radius|poloměr|R(?=\s*\d))|(?:inside|inner|internal)\s+radius|innenradius)(?!\s+ohyb)/giu;
const plain = (t: string): string => RULES.reduce((s, [re, to]) => s.replace(re, to), SHEET.test(t) && ANGLE.test(t) ? t.replace(INNER_R, "vnitřní poloměr ohybu") : t);
/** i polohy a délky řečené slovem (geom-phrases.ts); `notes` = výklady pro protokol */
export function briefPhrasesNoted(t: string): GeomText {
  // věta, které MCAD rozumí celé, se přepíše jednotně (w28vety); ostatní čtou obraty níže;
  // tečka hned za desetinným číslem by se četla jako část čísla (rozměr „12,7.“ by se do kontroly vůbec nedostal)
  const s = readSentence(t);
  return s && !s.missing.length ? { text: s.canon.replace(/(\d,\d+)\.(?=\s|$)/g, "$1 ."), notes: s.assumed } : geomPhrases(plain(t));
}
export const briefPhrases = (t: string): string => briefPhrasesNoted(t).text;
