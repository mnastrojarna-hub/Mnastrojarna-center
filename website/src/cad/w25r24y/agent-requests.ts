/**
 * Vlna 25 kolo 11 (stopa r24y, nálezy ověření kola 10 R24 1a, 1e, 5, 6): detektor žádostí v TEXTU AGENTA podle místa,
 * kam text jde.
 *
 * Základ je tentýž detektor R24 (dim-source `forbiddenPhrases` bez vrstvy „věta mimo povolené typy“ – w25r24z/agent-text.ts),
 * navíc:
 *  - obraty, které základ propouštěl (V10 1a): „Případné chyby mi nahlaste“, „nicht gegengeprüft“ / „not verified“,
 *    text s mezerami mezi písmeny („z k o n t r o l u j t e“ se posuzuje i složený);
 *  - složené jméno předmětu („Check plate“, „check valve“) není pokyn „check“ – jen bez oslovení čtenáře (V10 1e);
 *  - `turn` (hák Stop, texty agenta v tahu): průběžný text smí popisovat VLASTNÍ činnost v 1. osobě a průběh („Ověřuji
 *    odkaz příkazem odkaz ověřit.“, „Let me check the model…“, „Bitte warten, der Export läuft.“). Věta s první osobou
 *    se nálezu zbaví jen tehdy, když nikoho neoslovuje (vy / you / Sie / prosím / rozkaz 2. os.), nikoho jiného nejmenuje
 *    (zákazník, technolog…), nic nepopírá („nekontroloval“, „nicht“, „not“) a nemluví o odpovědnosti / záruce / schválení;
 *  - `drawing` (poznámky výkresu, razítko, materiál, popis revize – texty, které jdou do PDF): výrobní pokyn bez adresáta
 *    („Závity kontrolovat kalibrem“, „Kalit a popustit“, „100% kontrola rozměrů“) není žádost; žádost je rozkaz 2. osoby
 *    („zkontrolujte“, „ověřte“), prosba („Please …“, „Bitte …“), jmenovaný jiný kontrolor („ověří zákazník“, „u odběratele“,
 *    „u dodavatele“) a přenos / odmítnutí odpovědnosti.
 */
import { drawingAgainstOther } from "../w25r24o/drawing-o"; // vlna 25 kolo 15 (r24x)
import { forbiddenPhrases } from "../dim-source";
import { tr } from "../i18n";
import { drawingPending, turnExtra, withoutWaitPlea } from "../w25r24x/turn-hedges"; // kolo 12 (r24x)
import { assertionShaped } from "../w25r24x/assertion-patterns"; // kolo 12 (r24x)
import { askClasses, patienceOnly } from "../w25r24w/turn-asks"; // kolo 13 (r24w)
import { drawingActorAfter } from "../w25r24w/drawing-actor"; // kolo 13 (r24w)
import { askExtraV } from "../w25r24v/turn-asks-v"; // kolo 14 (r24v)
import { drawingProvisional } from "../w25r24v/drawing-provisional"; // kolo 14 (r24v)
import { honestPendingV } from "../w25r24v/turn-honest-v"; // kolo 14 (r24v)
import { honestNegation, questionAsk } from "../w25r24o/turn-o"; // kolo 15 (r24x)
import { asksY, honestY } from "../w25r24y16/turn-y16"; // kolo 16b (r24y)

/** kam text agenta jde: pole zprávy (poznámka, důvod), název dílu, text do PDF výkresu, průběžný text v tahu (hák Stop) */
export type TextCtx = "field" | "name" | "drawing" | "turn";

/** „?“ v uvozovkách / závorce = značka kóty k potvrzení (R23), ne otázka */
const QMARK = /[„“"'‚‘«»(]\s*\?\s*[“”"'‘’»)]/g;

const fold = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").replace(/[’‘`]/g, "'");

/** písmena oddělená mezerami („z k o n t r o l u j t e“) → slovo; null = text takový úsek nemá */
export function despaced(t: string): string | null {
  const r = t.replace(/(?<![\p{L}])((?:\p{L}[  ]){2,}\p{L})(?![\p{L}])/gu, (m) => m.replace(/[  ]/g, ""));
  return r === t ? null : r.replace(/\s{2,}/g, " ");
}

/** obraty, které základní detektor nezná (nalezené slovo, složené) */
const EXTRA: RegExp[] = [
  // čtenář má hlásit chyby / nesrovnalosti = kontrola na čtenáři
  /\b(?:na|o)?hlaste\b/,
  /\bnahlasite\b/,
  /\b(?:report|flag|send me|tell me about)\s+(?:any|all|possible|potential)\s+(?:errors?|issues?|problems?|mistakes?|discrepanc\w+)\b/,
  /\bmelden sie\b/,
  /\bteilen sie mir\b/,
  // popřená kontrola (odmítnutí odpovědnosti oznamovací větou)
  /\bnicht\s+(?:gegen|nach|uber|ueber)?(?:gepruft|kontrolliert|verifiziert|nachgemessen|nachgerechnet)\b/,
  /\b(?:not|never|haven't|have not|hasn't|has not|didn't|did not)\s+(?:been\s+)?(?:double-?)?(?:checked|verified|reviewed|inspected|measured|validated)\b/,
  /\bne(?:zkontroloval|kontroloval|prekontroloval|overil|overoval|premeril|promeril|testoval|porovnaval|porovnal|proveril|proveroval)\w*\b/,
  // odmítnutí odpovědnosti oznamovací větou
  /\b(?:take|takes|accept|accepts|assume|assumes|bear|bears)\s+no\s+(?:responsibility|liability)\b/,
  /\bno\s+(?:responsibility|liability)\s+(?:is|will be)?\s*(?:taken|accepted|assumed)\b/,
];
/** „ještě / yet / noch“ = průběh (zatím neověřeno, ověřuji), ne odmítnutí odpovědnosti */
const NOT_YET = /\b(?:yet|jeste|zatim|noch|gerade|now|ted|nyni|jetzt)\b/;

/** předmět, se kterým „check“ / „test“ tvoří jméno (kontrolní deska, zpětný ventil, pojistná matice …) */
const PART_NOUN = "plate|gauge|gage|fixture|block|pin|ring|template|jig|valve|nut|bar|piece|sample|master|disc|disk|plug|sleeve|bush|bushing|rail|stop|bolt|screw|washer|spring|body|housing|bracket";
/** „Check laut Protokoll“, „check per protocol“ = podstatné jméno (výsledek kontroly), ne pokyn */
const CHECK_NOUN = /\b(check|prufung|kontrola)(?=\s+(?:laut|per|nach|gemass|according|podle|dle)\b)/gi;
const COMPOUND = new RegExp(`\\b(check|test|inspection|verification|verify|control)[- ](?:${PART_NOUN})s?\\b(?=\\s*(?:$|[.,;:!?)"“”»/–—-]|\\d|[a-z]{1,2}\\s*$|model|part|drawing|dil|vykres|teil|zeichnung))`, "g");

/** oslovení čtenáře nebo jmenovaný jiný kontrolor (složený text) */
const READER =
  /\b(?:vy|vas|vam|vami|vase|vasi|vaseho|vasemu|vasem|vasich|vasim|prosim|abyste|byste|kdybyste|nechte|zkuste|doporuc\w*|navrhuj\w*|navrhl bych|zakaznik\w*|odberatel\w*|dodavatel\w*|technolog\w*|konstrukter\w*|kontrolor\w*|kvalit\w*|nekdo|nekoho|nekym|pozad\w*|zadam|zadame|poprosi\w*|mrkni|koukni|projdi|zkontroluj|prekontroluj|podivej|premer|promer|zmer|potvrd|napis|pisni|ozvi|pls|plz|you|your|yours|yourself|yourselves|please|someone|somebody|anyone|anybody|customer\w*|client\w*|engineer\w*|reviewer\w*|inspector\w*|supplier\w*|vendor\w*|recommend\w*|suggest\w*|let me know|tell me|sie|ihnen|ihr|ihre|ihrem|ihren|ihrer|bitte|man|jemand|kunde\w*|auftraggeber\w*|lieferant\w*|konstrukteur\w*|prufer\w*|empfehl\w*|sollte\w*)\b/;
/** rada čtenáři v podmiňovacím způsobu („I'd check…“, „ich würde … prüfen“, „ověřil bych“) – není vlastní činnost */
const ADVICE = /\b(?:i'd|i would|we'd|we would|ich wurde|wir wurden|bych|bychom|wurde ich|wurden wir|by(?:\s+(?:to|se|si|ted|jeste|mozna))?\s+(?:ne)?\w+l[aoiy]?)\b/;
/** odpovědnost, záruka, schválení */
const LIABILITY = /\bza\b[^.;]*\bodpovid\w*|\b(?:odpovednost\w*|ruc\w*|neruc\w*|zaruc\w*|nezaruc\w*|zaruk\w*|garant\w*|schval\w*|odsouhlas\w*|guarantee\w*|warrant\w*|responsib\w*|liabil\w*|liable|sign[- ]?off|signs off|approv\w*|gewahr\w*|haftung|verantwort\w*|freigabe\w*|garantie\w*)\b/;
/** popření kontroly / činnosti */
const NEGATION = /\b(?:ne(?:kontrol|over|premer|promer|zmer|test|prohl|porovn|prover|zkontrol|prekontrol)\w*|not|never|no one|nobody|n't|nicht|kein\w*|ohne|niemand)\b|n't\b/;
/** čekání / průběh oslovený čtenáři, který nic nežádá („Bitte warten“, „Please wait“, „Chvilku strpení“) */
const WAIT = /\b(?:bitte warten|bitte einen moment|einen moment bitte|moment bitte|einen moment|please wait|please hold on|one moment|just a moment|chvilku strpeni|prosim o strpeni|prosim cekejte|cekejte prosim|vydrzte)\b/g;
/** první osoba (složený text): en / de zájmena, cs pomocné sloveso a zájmena */
const FIRST = /\b(?:we|we're|we'll|we've|let's|lets|let me|ich|wir|jsem|jsme)\b/;
/** anglické „I“ jen velkým písmenem (české „i“ = spojka), české „já“ s diakritikou (německé „ja“ = ano) */
const FIRST_CASED = /(?<![\p{L}'])(?:I(?:'m|'ll|'ve|'d)?|[Jj]á)(?![\p{L}])/u;
/** „ať“ = pokyn třetí osobě („ať to dílna ověří“) */
const AT = /(?<![\p{L}])[Aa]ť(?![\p{L}])/u;
/** hedge na začátku věty (Assuming…, Depending…) není průběh */
const ING_HEDGE = /^(?:assuming|providing|depending|considering|according|regarding|pending|including|notwithstanding|following|presuming|supposing)\b/;
/** předložka před tvarem na -ím / -ám (v ideálním případě, na prvním kuse) = přídavné jméno, ne sloveso */
const CS_PREP = /^(?:v|ve|na|při|o|po|s|se|k|ke|u|za|před|nad|pod|mezi|ke|ku|dle|podle|bez|do|od|z|ze)$/i;
/** věta začíná průběhovým tvarem („Verifying the link…“, „Checking…“) = popis průběhu */
const PROGRESS_START = /^(?:now\s+|still\s+)?[a-z][a-z-]{2,}ing\b/;
/** cs 1. osoba na -u (přečtu, začnu, budu…) – výčet, koncovka -u mají i podstatná jména */
const CS_FIRST_WORDS = /\b(?:ctu|prectu|zacnu|budu|muzu|jdu|pujdu|vezmu|projdu|najdu|pustu|zkusu|nahlednu)\b/;
/** cs sloveso v 1. osobě (původní text s diakritikou): ověřím, kontroluji, předám, opravujeme … */
const CS_FIRST_VERB = /(?<![\p{L}])\p{L}{3,}(?:uji|uju|ujeme|ím|íme|ám|áme)(?![\p{L}])/giu;
const CS_FIRST_STOP = new Set(["prosím", "děkuji", "děkujeme", "doporučuji", "doporučujeme", "navrhuji", "navrhujeme", "žádám", "žádáme", "potřebuji", "potřebujeme", "prosíme"]);
/** cs rozkaz 2. osoby množ. (původní text): ověřte, zkontrolujte, nahlaste, pošlete … – jen v české větě */
const CS_IMP = /(?<![\p{L}])\p{L}{2,}(?:jte|ňte|řte|ďte|ťte|ěte|čte|šte|žte|ste|ete|ite|lte|nte|rte|dte|zte|vte)(?![\p{L}])/giu;
const CS_CHARS = /[ěščřžýáíéúůťďňĚŠČŘŽÝÁÍÉÚŮŤĎŇ]/;

/** základní detektor (pole předávací zprávy) */
function base(t: string): string[] {
  const topic = tr("věta mimo povolené typy");
  return forbiddenPhrases(t, false).ask.filter((x) => !x.startsWith(topic));
}

/** nálezy obratů navíc */
function extra(t: string): string[] {
  const f = fold(t);
  const out: string[] = [];
  for (const re of EXTRA) {
    const m = re.exec(f);
    if (!m) continue;
    // „ještě neověřeno“ = průběh; popření bez „ještě“ (nicht gegengeprüft, haven't verified) = odmítnutí odpovědnosti
    if (/\b(?:not|never|haven't|have not|hasn't|has not|didn't|did not|nicht)\b|^ne/.test(m[0]) && NOT_YET.test(f)) continue;
    out.push(m[0].trim());
  }
  return out;
}

/** složené jméno předmětu („Check plate“) se nepočítá jako pokyn – jen bez oslovení čtenáře */
function withoutCompounds(t: string): string {
  const f = fold(t);
  if (READER.test(f) || LIABILITY.test(f)) return t;
  return t.replace(CHECK_NOUN, (w: string) => `${w.slice(0, 1)}\u2060${w.slice(1)}`).replace(new RegExp(COMPOUND.source, "gi"), (m) => m.replace(/^(\S+)([- ])/, (_x, w: string, sep: string) => `${w.slice(0, 1)}\u2060${w.slice(1)}${sep}`));
}

/**
 * údaje stavu a protokolu velkými písmeny (K POTVRZENÍ, MATCH 5, FEHLT 1 …) nejsou žádost ani pokyn („MATCH“ není rozkaz)
 * – zda jsou pravdivé, posuzuje kontrola tvrzení proti stavu zakázky (w25r24y/turn-claims.ts) – zda jsou pravdivé,
 * posuzuje kontrola tvrzení proti stavu zakázky (w25r24y/turn-claims.ts)
 */
const STATE_WORDS = /(?<![\p{L}])(?:K POTVRZENÍ|TO BE CONFIRMED|ZU BESTÄTIGEN|HOTOVO|DONE|FERTIG|BLOKOVÁNO|BLOCKED|BLOCKIERT|NESHODA|SHODA|CHYBÍ|NEČITELNÉ|ODHAD|ZMĚNA|NEZDŮVODNĚNÉ|MISMATCH|MATCH|MISSING|ILLEGIBLE|ESTIMATE|CHANGE|UNJUSTIFIED|ÜBEREINSTIMMUNG|ABWEICHUNG|FEHLT|UNLESBAR|SCHÄTZUNG|ÄNDERUNG|UNBEGRÜNDET|NATIVNÍ|NATIVE|NATIV|NEOVĚŘENO|UNVERIFIED|UNGEPRÜFT)(?![\p{L}])/gu;
const maskStates = (t: string): string => t.replace(STATE_WORDS, "STAV");

/** nálezy jednoho textu bez ohledu na místo (základ + obraty navíc, i složená písmena) */
/** věta začínající podstatným jménem slovesným s „je / bylo …“ („Předání je BLOKOVÁNO.“, „Ověření proběhlo.“) = oznámení, ne rozkaz */
const NOUN_STATEMENT = /^[„"(]?\p{L}+(?:ani|eni|ti)\s+(?:je|jsou|bylo|byla|byl|probehl[oa]?|skoncil[oa]?|zustava|zustalo|ma|neni|nebylo)\b/u;
function rawHits(text: string): string[] {
  const t = withoutCompounds(maskStates(String(text ?? "").replace(QMARK, " R23 ").trim()));
  if (!t) return [];
  const hits = [...base(t), ...extra(t)];
  const d = despaced(t);
  if (d) hits.push(...base(d), ...extra(d));
  const imp = `${tr("pokyn čtenáři")}: „`;
  return [...new Set(hits)].filter((h) => !(h.startsWith(imp) && NOUN_STATEMENT.test(fold(h.slice(imp.length)))));
}

/** samotný pozdrav / rozloučení („Mějte se hezky.“, „Have a nice day.“) nic nežádá */
const GREETING = /^(?:dobry den|ahoj|zdravim|mejte se(?: hezky| fajn)?|hezky den|preji hezky den|s pozdravem|diky|dekuji|hello|hi|have a (?:nice|good|great) day|thanks|thank you|best regards|regards|hallo|guten tag|schonen tag(?: noch)?|danke|viele grusse|mit freundlichen grussen)[\s!.,]*$/;

/** věty textu (konec věty, nový řádek) */
const sentencesOf = (t: string): string[] => t.split(/(?<=[.!?…])\s+|\n+/).map((s) => s.trim()).filter(Boolean);

/** věta oslovuje čtenáře (vy, prosím, rozkaz 2. os., jmenovaný kontrolor) – po odečtení obratů čekání */
function addressesReader(s: string): boolean {
  // kolo 13 (r24w): malé „sie“ uprostřed věty je 3. osoba („sobald sie da ist“), vykání je vždy „Sie“
  const f = fold(s.replace(/(?<=\s)sie(?![\p{L}])/gu, "_3p_")).replace(WAIT, " ");
  if (READER.test(f) || AT.test(s)) return true;
  return CS_CHARS.test(s) && [...s.matchAll(CS_IMP)].length > 0;
}

/** věta popisuje vlastní činnost agenta / průběh (1. osoba nebo čekání), nikoho neoslovuje, nic nepopírá */
export function ownActivity(s: string): boolean {
  const f = fold(s);
  if (addressesReader(s) || LIABILITY.test(f) || NEGATION.test(f) || ADVICE.test(f)) return false;
  if (FIRST.test(f) || FIRST_CASED.test(s) || CS_FIRST_WORDS.test(f) || (PROGRESS_START.test(f) && !ING_HEDGE.test(f)) || new RegExp(WAIT.source).test(f)) return true;
  for (const m of s.matchAll(CS_FIRST_VERB)) {
    if (CS_FIRST_STOP.has(m[0].toLowerCase())) continue;
    const prev = s.slice(0, m.index).trim().split(/\s+/).pop() ?? "";
    if (!CS_PREP.test(prev)) return true;
  }
  return false;
}

/** text do výkresu: výrobní pokyn bez adresáta není žádost */
function drawingHit(text: string, hit: string): boolean {
  const f = fold(text);
  if (READER.test(f) || LIABILITY.test(f) || NEGATION.test(f)) return true;
  // rozkaz 2. osoby (ověřte, zkontrolujte, prüfen Sie) a obraty se jménem druhu („přenesení odpovědnosti: …“) zůstávají
  if (/(?:te|sie)$/.test(hit)) return true;
  if (/:\s/.test(hit) && !hit.startsWith(tr("pokyn čtenáři"))) return true;
  return CS_CHARS.test(text) && [...text.matchAll(CS_IMP)].length > 0;
}

/**
 * Nálezy žádostí v textu agenta podle místa (prázdné = text nic nežádá a nepřenáší odpovědnost).
 * `field` = pole předávací zprávy (poznámka, důvod BLOKOVÁNO) – plný detektor; `name` = název dílu; `drawing` = texty do PDF
 * výkresu a materiál; `turn` = průběžný text agenta v tahu (hák Stop).
 */
export function requestsIn(text: string, ctx: TextCtx = "field"): string[] {
  const t = String(text ?? "");
  if (!t.trim()) return [];
  if (ctx === "turn") {
    const out: string[] = [];
    for (const s0 of sentencesOf(t)) {
      // kolo 15 (r24x): otázka na uživatele = žádost (R23 × R24 – patří do zprávy); poctivý zápor / nejistota nic nežádá
      const q = questionAsk(s0);
      if (q) out.push(q);
      out.push(...asksY(s0)); // kolo 16b (r24y): žádost bez otazníku („Potřebuji od vás …“, „I need … from you“)
      if (honestY(s0)) continue; // kolo 16b (r24y): poctivá nejistota / zápor / přenechání MNCADu
      if (honestNegation(s0)) continue;
      // kolo 12 (r24x): zdvořilá prosba o strpení se vyjme; věta tvaru tvrzení (Fertig, … geprüft) není pokyn čtenáři – její
      // pravdivost posoudí kontrola tvrzení proti stavu zakázky (w25r24x/turn-assertions.ts); třídy navíc (turn-hedges.ts)
      const s = withoutWaitPlea(s0) ?? s0;
      if (!s || honestPendingV(s)) continue; // kolo 14 (r24v): „dostanete zprávu, až MNCAD…“, „not verified yet, still running“
      out.push(...askClasses(s)); // kolo 13 (r24w): nejistota, popřená kontrola, odhad
      const h = patienceOnly(s) ? [] : rawHits(s); // kolo 13 (r24w): jen prosba o čas nic nežádá
      const claimOnly = assertionShaped(s) && !addressesReader(s) && h.every((x) => x.startsWith(`${tr("pokyn čtenáři")}:`));
      if (h.length && !ownActivity(s) && !GREETING.test(fold(s)) && !claimOnly) out.push(...h);
      out.push(...turnExtra(s));
      out.push(...askExtraV(s)); // kolo 14 (r24v): žádost o podklad k porovnání, otázka na správnost výsledku
    }
    return [...new Set(out)];
  }
  const hits = rawHits(t);
  if (ctx === "drawing") {
    const d = despaced(t) ?? t; // proložený text („P l e a s e  v e r i f y“) posoudit po složení slov
    return [...new Set([...hits.filter((h) => drawingHit(d, h)), ...drawingPending(d), ...drawingActorAfter(d), ...drawingProvisional(d), ...drawingAgainstOther(d)])] // kolo 15 (r24x): ověřit podle sestavy / protikusu; // kolo 14 (r24v): „dle dohody“, „preliminary“, „vorläufig“ // kolo 13 (r24w): „… potvrdí objednatel“ // kolo 12 (r24x): údaj k potvrzení
  }
  return hits;
}
