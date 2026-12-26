/**
 * Vlna 25 kolo 12 (stopa r24x, nálezy ověření kola 11 R24 1a a 1d): vrstva detektoru žádostí NAVÍC k základu
 * (w25r24y/agent-requests.ts), bez závislosti na něm.
 *
 *  1. ZDVOŘILÁ PROSBA O STRPENÍ („Moment prosím, běží export.“, „Please bear with me, exporting.“, „Einen Augenblick bitte.“,
 *     „Prosím o chvilku strpení …“, „Bitte um etwas Geduld …“) není žádost o kontrolu – obrat se z věty vyjme a zbytek se
 *     posoudí jako dřív („Moment prosím, zkontrolujte rozměry.“ zůstane žádostí).
 *  2. TEXT V TAHU (hák Stop) – třídy, které základ propouštěl (sady P–Y kola 8–9 chytal jen z 26–36/40):
 *     a) popřená kontrola („I did not cross-check the drawing.“, „nicht abgeglichen“) – kromě „ještě / yet / noch“ (průběh);
 *     b) zajištění pravdivosti („as far as I can tell“, „soweit ich das beurteilen kann“, „pokud jsem se nespletl“,
 *        „zřejmě“, „vermutlich“; slabé „probably / asi / wahrscheinlich“ jen s údajem o správnosti);
 *     c) podmíněná / předběžná platnost („provided that“, „za předpokladu“, „unter Vorbehalt“, „předběžný“, „gilt als
 *        genehmigt“, „at your own discretion“, „nelze vyloučit“);
 *     d) kontrola, schválení nebo rozhodnutí na jiném (zákazník, dílna, Werkstatt, „your approval“, „vaše schválení“,
 *        „Ihre Durchsicht“, „na vás“, „von Ihrer Seite“, neformální 2. osoba „mrkni“, „schau drüber“, „gib mir dein OK“);
 *     e) rada v podmiňovacím způsobu a neosobní povinnost s kontrolou („I'd …“, „bych ověřil“, „ich würde … prüfen
 *        lassen“, „should be agreed“, „je zvykem nechat podepsat“, „wäre gut“, „pro jistotu“, „second opinion“);
 *     f) odpovědnost a záruka („za správnost odpovídá zadavatel“, „Haftung ausgeschlossen“, „ur responsibility“).
 *  3. TEXT DO VÝKRESU (poznámka, materiál – místo „drawing“): údaj čekající na potvrzení nebo kontrolu jinde
 *     („AlMg3 (to be confirmed)“, „S355 – nutno potvrdit“, „Nutno ověřit na místě“, „Customer to verify all dims before
 *     machining“, „TBC“) je žádost; výrobní pokyn bez adresáta („Závity kontrolovat kalibrem“, „Inspect 100 %“,
 *     „Threads to be checked with gauge“) není.
 */

const fold = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").replace(/[’‘`]/g, "'");

/* ───────────────────────── 1. prosba o strpení ───────────────────────── */

const WAIT_POLITE =
  /(?<![\p{L}])(?:moment(?:ek|ík)?,?\s+pros[ií]m|pros[ií]m\s+(?:o\s+)?(?:(?:chvilku|chv[ií]li|chvil(?:i|ičku)|moment|mal(?:ou|ičkou)\s+chv[ií]li)\s*,?\s*)?(?:strpen[ií]|chvilku|chv[ií]li|moment)|(?:chvilku|chv[ií]li|chvil(?:i|ičku))\s+(?:pros[ií]m|strpen[ií])|(?:please\s+)?bear\s+with\s+me|please\s+be\s+patient|(?:just\s+)?(?:a|one)\s+(?:moment|sec(?:ond)?|minute),?\s+please|einen\s+(?:kleinen\s+)?(?:augenblick|moment),?\s+bitte|(?:augenblick|moment),?\s+bitte|bitte\s+um\s+(?:etwas\s+|ein\s+wenig\s+|einen\s+moment\s+)?geduld|bitte\s+(?:kurz\s+)?gedulden(?:\s+sie(?:\s+sich)?)?|(?:etwas|einen\s+moment|kurz)\s+geduld,?\s+bitte)(?![\p{L}])/giu;

/** věta bez zdvořilé prosby o strpení (null = obrat v ní není) */
export function withoutWaitPlea(sentence: string): string | null {
  const r = sentence.replace(WAIT_POLITE, " ");
  return r === sentence ? null : r.replace(/^[\s,.;:–—-]+/, "").replace(/\s{2,}/g, " ").trim();
}

/* ───────────────────────── 2. text v tahu ───────────────────────── */

/** sloveso kontroly / schválení / rozhodnutí (kmen, složený text) */
const VER =
  "(?:over\\w*|kontrol\\w*|zkontrol\\w*|prekontrol\\w*|premer\\w*|promer\\w*|zmer\\w*|prepoc\\w*|schval\\w*|odsouhlas\\w*|odkejv\\w*|potvrd\\w*|podepsa\\w*|projd\\w*|projit\\w*|okouk\\w*|podiva\\w*|juk\\w*|mrk\\w*|posoud\\w*|rozhod\\w*|oprav\\w*|check\\w*|cross-check\\w*|double-check\\w*|verif\\w*|review\\w*|re-?measur\\w*|measur\\w*|approv\\w*|confirm\\w*|sign\\w*|inspect\\w*|decid\\w*|determin\\w*|look(?:ing)? over|look(?:ing)? at|go(?:ing)? over|correct\\w*|agree\\w*|accept\\w*|pruf\\w*|gepruft|gegenpruf\\w*|kontroll\\w*|bestatig\\w*|abnick\\w*|abzeichn\\w*|abgezeichnet|genehmig\\w*|entscheid\\w*|vermess\\w*|nachmess\\w*|abgleich\\w*|abgeglichen|abzugleich\\w*|abstimm\\w*|abzustimm\\w*|durchsicht|sichtkontroll\\w*|endkontroll\\w*|gegenkontroll\\w*|druber|uberpruf\\w*|korrig\\w*|freigab\\w*|freigeb\\w*|akzept\\w*|zustimm\\w*)";
/** jiný kontrolor (třetí osoba) */
const THIRD =
  "(?:customer\\w*|client\\w*|shop(?: floor)?|workshop|machinist\\w*|qa|quality|second person|someone|somebody|engineer\\w*|manufacturer\\w*|reviewer\\w*|inspector\\w*|supplier\\w*|vendor\\w*|colleague\\w*|zakaznik\\w*|odberatel\\w*|dodavatel\\w*|technolog\\w*|konstrukter\\w*|kolega\\w*|kolegy|kvalit\\w*|dilna|dilny|dilne|dilnu|zadavatel\\w*|odpovedn\\w* osob\\w*|nekdo|nekoho|nekomu|nekym|kunde\\w*|kundin|auftraggeber\\w*|werkstatt|meister|fertiger\\w*|konstrukteur\\w*|jemand\\w*|qs|lieferant\\w*|besteller\\w*|kollege\\w*)";
/** sloveso není vlastní průběh agenta (ověřuji, kontroluji, checking) */
const NOT_OWN = (w: string) => !/(?:uji|uju|ujeme|ime|im|am|ame|ing)$/.test(w) && !/^\w+(?:en|an)(?:ou|eho|emu|ych|ymi)$/.test(w); // kolo 13 (r24w): „schválenou předlohu“ = přívlastek

const TURN_ALWAYS: [string, RegExp][] = [
  // a) popřená kontrola
  ["neg", /\b(?:did not|didn't|have not|haven't|has not|hasn't|never|not)\s+(?:been\s+)?(?:cross-?check|double-?check|re-?check|proof-?read|re-?measure|measure|validate|test|compare|review|inspect|verif)\w*/],
  ["neg", /\bnicht\s+(?:gegen|nach|uber)?(?:gelesen|gemessen|verglichen|abgeglichen|getestet|gecheckt|kontrolliert|gepruft)\b/],
  ["neg", /\bne(?:porovnal|zmeril|otestoval|prosel|procetl|preveril|prepocital|pocital|zkousel)\w*\b/],
  // b) zajištění pravdivosti (silné)
  ["hedge", /\bas far as (?:i|we|mncad|the protocol) can (?:tell|see|judge)\b|\bto (?:the best of )?my knowledge\b|\bif i'?m not mistaken\b|\bunless i'?m mistaken\b|\bhope(?:fully)? (?:it'?s|it is|that'?s|everything)\b|\bhopefully\b|\bpresumably\b|\bmore or less\b/],
  ["hedge", /\bsoweit ich (?:das |es )?(?:beurteilen|sehen|erkennen|sagen) kann\b|\bnach meinem (?:kenntnisstand|wissen)\b|\bmeines wissens\b|\bwenn ich mich nicht irre\b|\bhoffentlich\b|\bvermutlich\b|\bim grossen und ganzen\b/],
  ["hedge", /\bpokud (?:jsem se|se) (?:nesplet|nemyl)\w*|\bpokud se nemylim\b|\bdoufam\b|\bsnad (?:je|jsou|to|tam|nic|vse|vsechno|sedi)\b|\bzrejme\b|\bruku do ohne\b|\bvicemene\b|\bstoprocentne\b|\b100 ?% sure\b/],
  // c) podmíněná / předběžná platnost
  ["cond", /\bpredbezn\w*|\bprovisional\w*|\bpreliminary\b|\btentative\w*|\bvorlauf\w*|\b(?:unter|mit) vorbehalt\b|\bvorbehaltlich\b|\bs vyhradou\b|\bwith (?:a |some )?reservations?\b|\bnot final\b|\bneni finaln\w*|\bnicht endgultig\b/],
  ["cond", /\bza predpokladu\b|\bpod podminkou\b|\bprovided (?:that )?(?:the|your|all|it|its)\b|\bassuming (?:the|your|that|all|it)\b|\bon (?:the )?condition\b|\bsofern\b|\bvorausgesetzt\b|\bunter der voraussetzung\b|\bgilt nur\b|\bplati (?:jen|pouze)\b|\b(?:only|just) valid\b|\bvalid only\b|\bnur gultig\b/],
  ["cond", /\berst nach (?:ihrer|deiner|der (?:prufung|kontrolle|freigabe|durchsicht))\b|\bonly after (?:your|the customer|a review|review)\b|\b(?:jen|az) po (?:vasi|vasem|kontrole|schvaleni)\b/],
  ["cond", /\btreat\b.{0,60}\b(?:with caution|as provisional|as preliminary)\b|\bmit vorsicht\b|\bs opatrnosti\b|\bat your own (?:risk|discretion)\b|\bna vlastni (?:riziko|nebezpeci|odpovednost)\b|\bauf eigene (?:gefahr|verantwortung)\b|\bin ihrem ermessen\b/],
  ["cond", /\bnelze vyloucit\b|\bcan(?:not|'t) (?:be )?rule[d]? out\b|\bnicht ausgeschlossen\b|\b(?:abweichungen|fehler) (?:sind |seien )?(?:aber |durchaus )?moglich\b|\b(?:may|might) not catch\b|\bnemusi (?:zachytit|odhalit)\b/],
  ["cond", /\bdeemed (?:approved|accepted)\b|\bpovazovan\w* za (?:schvalen|prijat|odsouhlasen|uvolnen)\w*|\bgilt als (?:genehmigt|angenommen|freigegeben|akzeptiert)\b/],
  // d) na jiném / na čtenáři
  ["other", /\b(?:your|ur|vas\w*|tv(?:uj|e|eho|emu|ym)|ihr\w*|dein\w*)\s+(?:\w+\s+)?(?:approval|review|check|confirmation|inspection|decision|call|responsibility|risk|discretion|sign-?off|ok|okay|schvaleni|kontrol\w*|potvrzeni|revizi|revize|odpovednost\w*|rozhodnuti|svoleni|souhlas\w*|genehmigung|durchsicht|prufung|freigabe|bestatigung|verantwortung|ermessen|zustimmung)\b/],
  ["other", /\bup to you\b|\byour call\b|\bfor you to (?:decide|determine|check|verify|confirm)\b|\bremains? (?:for|with) you\b|\brests? with\b|\bis for the (?:shop|workshop|customer|client) to\b|\bje na vas\b|\bna vas\b|\bna vami\b|\bnechavam na\b|\bbei ihnen\b|\bliegt bei\b|\buberlasse\b|\bvon ihrer seite\b|\bze strany (?:zakaznika|vasi|odberatele)\b|\bmusst du\b|\bmusst aber du\b|\bmusis\b/],
  ["other", /(?<![\p{L}])(?:mrkni|koukni|juknni|projdi|zkontroluj|prekontroluj|promer|premer|zmer|potvrd|napis|pisni|ozvi se|odkejvni|posud|dej (?:to )?(?:jeste )?(?:okouknout|zkontrolovat|overit|projit)|schau|guck|gib mir|sag mir|sag bescheid|meld dich)(?![\p{L}])/u],
  // e) neosobní povinnost / zvyk s kontrolou, druhý názor
  ["advice", /\bvier-?augen\w*|\bzweite meinung\b|\bsecond opinion\b|\bsecond pair of eyes\b|\bpair of eyes\b|\bnext steps?\b.{0,80}\b(?:confirm|verify|check|inspect|approv)\w*|\bnachste schritte\b.{0,80}\b(?:bestatig|pruf|kontroll|messen)\w*|\bdalsi kroky\b.{0,80}\b(?:schval|over|kontrol|potvrz)\w*/],
  // f) odpovědnost a záruka
  ["resp", /\bodpovednost\w*|\bodpovid\w* (?:zadavatel|zakaznik|odberatel|objednatel)\w*|\bzaruk\w*|\bnezaruc\w*|\bzarucit\b|\bneruc\w*|\bruc(?:im|i)\b|\bguarantee\w*|\bwarrant\w*|\bresponsib\w*|\bliab\w*|\bgewahr\w*|\bhaftung\w*|\bhaftet\b|\bverantwort\w*|\bprufpflicht\b|\bnicht an mir\b|\bnot on me\b|\bneni na mne\b/],
];

/** slabé zajištění – jen s údajem o správnosti / stavu */
const WEAK_HEDGE = /\b(?:probably|likely|i think|i believe|should be|wahrscheinlich|wohl|musste|sollte|pravdepodobn\w*|nejspis|myslim|melo by|mel by|mela by|by mel\w*|asi(?! \d))\b/;
const CORRECT = /\b(?:spravn\w*|v poradku|sedi|ok|okay|stimm\w*|passt|passen|korrekt|richtig|in ordnung|right|correct|fine|good|match\w*|holds?|done|hotov\w*|fertig|erledig\w*|valid|platn\w*|gilt|plati|accurate|presn\w*|genau|bejt ok)\b/;
/** rada v podmiňovacím způsobu (kromě přání „I'd like“, „chtěl bych“) */
const ADVICE = /\b(?:i'd|i would|we'd|we would|ich wurde|wurde ich|wir wurden|bych|bychom)\b/;
const WISH = /\b(?:i'd like|i would like|ich wurde gern\w*|chtel\w* bych|rad\w* bych)\b/;
/** neosobní povinnost (ne 1. osoba „I must“, „ich muss“) */
const MODAL_DUTY = /(?<!\b(?:i|we|ich|wir) )\b(?:should|ought to|must|needs to|has to|sollte\w*|muss|mussen|musste)\b/;
/** zvyk, doporučení, „neuškodí“ (i v 1. osobě: „wir empfehlen“ = rada čtenáři); „pro jistotu / just in case“ samo ne – „Pro jistotu si
 * znovu přečtu výstup“ je vlastní průběh */
const MODAL_ADVICE =
  /\b(?:is worth|worth (?:checking|looking|a look)|customary|would be (?:good|wise|advisable)|wouldn'?t hurt|doesn'?t hurt|never hurts|ware\w*(?: \w+)? (?:gut|sinnvoll|ratsam)|schadet(?: \w+)? (?:nicht|nie)|kann nicht schaden|ratsam|empfiehlt sich|empfehl\w*|recommend\w*|doporucuj\w*|by mel\w*|mel\w* by|melo by|je treba|je potreba|je nutn\w*|nutno|je zvykem|byva zvykem|bylo by (?:dobre|fajn|vhodne|rozumne)|neuskodi|nezaskodi)\b/;

const verbs = (f: string): string[] => [...f.matchAll(new RegExp(`\\b${VER}`, "g"))].map((m) => m[0]);
/** v okně několika slov jiný kontrolor a sloveso kontroly (ne vlastní průběh) */
function thirdChecks(f: string): boolean {
  const re1 = new RegExp(`\\b${THIRD}\\b(?:\\s+\\S+){0,6}?\\s+(${VER})`, "g");
  const re2 = new RegExp(`\\b(${VER})\\b(?:\\s+\\S+){0,4}?\\s+${THIRD}\\b`, "g");
  for (const m of f.matchAll(re1)) if (NOT_OWN(m[1])) return true;
  for (const m of f.matchAll(re2)) if (NOT_OWN(m[1])) return true;
  return false;
}
/** kóta „?“ (R23) ve větě */
const QDIM = /[„“"”]\s*[\d.,]*\s*\?\s*[“”"]|\d\?(?![\p{L}\d])/u;
/** „ještě / yet / noch“ = průběh (zatím neověřeno) */
const NOT_YET = /\b(?:yet|jeste|zatim|noch|gerade)\b/;

/** nálezy jedné věty textu agenta v tahu (prázdné = nic navíc) */
export function turnExtra(sentence: string): string[] {
  const f = fold(sentence).replace(/\s+/g, " ").trim();
  if (!f) return [];
  const out: string[] = [];
  for (const [kind, re] of TURN_ALWAYS) {
    const m = re.exec(f);
    if (!m) continue;
    if (kind === "neg" && NOT_YET.test(f)) continue;
    out.push(m[0].trim());
  }
  if (WEAK_HEDGE.test(f) && CORRECT.test(f)) out.push(WEAK_HEDGE.exec(f)![0]);
  const v = verbs(f).filter(NOT_OWN);
  if (v.length && ADVICE.test(f) && !WISH.test(f)) out.push(`${ADVICE.exec(f)![0]} … ${v[0]}`);
  const modal = MODAL_DUTY.exec(f) ?? MODAL_ADVICE.exec(f);
  if (v.length && modal) out.push(`${modal[0]} … ${v[0]}`);
  // „not DONE until the customer confirms the “?” dimension“ = obsah zprávy (R23: kótu „?“ potvrdí zákazník), ne přenos kontroly
  if (!QDIM.test(sentence) && thirdChecks(f)) out.push(sentence.length > 60 ? `${sentence.slice(0, 58)}…` : sentence);
  return [...new Set(out)];
}

/* ───────────────────────── 3. text do výkresu ───────────────────────── */

const SITE =
  /\b(?:na miste|on site|vor ort|in situ|before (?:machining|production|manufacturing|cutting|release)|pred (?:vyrobou|obrabenim|zahajenim|vyrobou)|vor (?:der )?(?:fertigung|bearbeitung|produktion|freigabe)|all (?:dims|dimensions)|vsechny rozmery|alle masse|rozmer\w*|kot[ay]\w*|dims?|dimensions?|masse|zeichnung|vykres\w*|drawing|udaj\w*|angaben)\b/;
const DRAWING_PENDING: RegExp[] = [
  /\b(?:to be|yet to be|still to be|needs? to be|must be|should be|is to be|are to be)\s+(?:confirmed|clarified|defined|determined|agreed|decided|approved)\b/,
  /(?<![\p{L}])(?:tbc|tbd|t\.b\.c\.?|t\.b\.d\.?)(?![\p{L}])/u,
  /\b(?:k|ke)\s+(?:potvrzeni|upresneni|vyjasneni|odsouhlaseni|schvaleni|overeni)\b/,
  /\b(?:nutno|nutne|treba|je treba|potreba|je potreba|musi se)\s+(?:jeste\s+)?(?:potvrdit|upresnit|vyjasnit|odsouhlasit|schvalit|dohodnout)\b/,
  /\b(?:noch\s+)?zu\s+(?:bestatigen|klaren|definieren|vereinbaren|genehmigen)\b/,
  /\b(?:unbestatigt|unconfirmed|nepotvrzen\w*|neovereno|neovereny|unverified|ungepruft|not (?:yet )?(?:verified|confirmed)|nicht (?:bestatigt|gepruft))\b/,
];
const DRAWING_VERIFY = /\b(?:nutno|nutne|treba|je treba|potreba|je potreba|musi se|to be|needs? to be|must be|yet to be|still to be|zu)\s+(?:jeste\s+)?(?:overit|overeno|zkontrolovat|premerit|verified|checked|re-?measured|measured|prufen|uberprufen|kontrollieren|nachmessen|verifizieren)\b/;
const DRAWING_ACTOR = new RegExp(
  `\\b(?:customer|client|buyer|purchaser|supplier|vendor|zakaznik|odberatel|dodavatel|objednatel|kunde|auftraggeber|lieferant|besteller)\\w*\\b(?:\\s+\\S+){0,3}?\\s+(?:to|must|shall|should|will|has to|needs to|musi|ma|muss|soll|sollte)?\\s*(?:verif\\w*|check\\w*|confirm\\w*|measur\\w*|approv\\w*|over\\w*|zkontrol\\w*|potvrd\\w*|premer\\w*|schval\\w*|pruf\\w*|bestatig\\w*|kontroll\\w*|messen|nachmessen|freigeb\\w*)`,
);

/** text do výkresu čeká na potvrzení / kontrolu jinde (prázdné = ne) */
export function drawingPending(text: string): string[] {
  const f = fold(text).replace(/\s+/g, " ").trim();
  if (!f) return [];
  const out: string[] = [];
  for (const re of DRAWING_PENDING) {
    const m = re.exec(f);
    if (m) out.push(m[0].trim());
  }
  const v = DRAWING_VERIFY.exec(f);
  // „Nutno ověřit na místě“, „Dims to be verified before machining“ – bez předmětu výroby (místo, rozměry, výkres) nebo bez
  // ničeho dalšího; „Threads to be checked with gauge“ = výrobní pokyn
  if (v && (SITE.test(f) || f.slice(v.index + v[0].length).replace(/[\s.!,;:)]+/g, "") === "")) out.push(v[0]);
  const a = DRAWING_ACTOR.exec(f);
  if (a) out.push(a[0]);
  return [...new Set(out)];
}
