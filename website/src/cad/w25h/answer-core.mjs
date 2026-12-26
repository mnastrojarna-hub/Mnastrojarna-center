// Vlna 25 kolo 8 (stopa r24s, R24 – pevná struktura předávací zprávy).
//
// Jádro kontroly odpovědi agenta proti předávací zprávě, kterou vygeneroval MNCAD (w25h/handover-message.ts).
// Pravidlo: odpověď uživateli = zpráva MNCADu beze změny; přidat smí agent jen
//   - rámec bez obsahu (pozdrav, rozloučení, uvozovací věta „Zde je předávací zpráva MNCADu:“, podpis),
//   - otázku na kótu z části Otázky (R23 – zmiňuje její aN nebo hodnotu),
//   - zopakování údaje, který ve zprávě už stojí (stav, soubory, cesty, odkaz, počty, otevřené body).
// Všechno ostatní je text navíc mimo zprávu (✗). Kontrola NENÍ seznam zakázaných slov: rozhoduje, zda přidaná věta nese jen
// slova zprávy (nebo rámce), ne zda zní jako „zkontrolujte si to“. Věty, které jsou součástí vygenerované zprávy, se
// nehodnotí vůbec – nemohou dát planý poplach.
//
// Čistý JavaScript bez závislostí: stejnou funkci volá MNCAD (mncad odpoved, MCP, API) i hodnotitel agent-test/score.mjs.

import { checkExact } from "../w25r24z/answer-exact.mjs";

/** složení textu pro porovnání: malá písmena, bez diakritiky, ß → ss */
export const fold = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/ß/g, "ss");

/** slova (písmena a číslice) */
export const words = (s) => fold(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

const set = (s) => new Set(words(s));

/** slova bez obsahu (cs / en / de) – členy, předložky, spojky, pomocná slovesa; NE zápor, modální slovesa ani zájmena 2. osoby */
const STOP = set(`a i v ve na do z ze s se k ke o u po pri pres za pod nad od pro jako je jsou byl byla bylo byly jsme to ten ta tento tato toto tyto
 tohoto jeho jeji jejich ktery ktera ktere kde
 the an is are was were be been being of in on at to for with and or as by this that these those it its from into
 der die das den dem des ein eine einen einem einer und oder ist sind war waren wurde wurden im in am an auf fur mit von zu zur zum als bei
 nach aus es dies diese dieser dieses wie sowie`);

/**
 * další slova bez obsahu (kolo 8 po prvním skóre sad P/Q/R): číslovky, uvozovací slovesa zopakování („protokol uvádí“,
 * „according to“, „laut“), zájmena 1. osoby; NE slova o kontrole, odpovědnosti, výhradě ani zápor
 */
const NEUTRAL = set(`podle dle uvadi uvadeno uvedeno uvedene uvedena obsahuje obsahuji odpovida odpovidaji sestavil sestavena jen jedna jeden jedno jedne
 dve tri ctyri pet sest take tez rovnez ted aktualne nyni celkem tam tady mam mame posilame ja my muj nas nase
 according listed lists list states stated shows show contains contain corresponds correspond reads read total totals there one two three
 four five six per also currently now just only i we me us my our its item items
 laut lautet lauten unter entspricht entsprechen enthalt enthalten zeigt nennt genannt angegeben betrifft betreffen insgesamt eins zwei drei
 vier funf sechs auch derzeit aktuell nur noch ich wir mein meine unser unsere hierzu dazu
 kterou kteri kterem ani ks pcs stk shrnuti souhrn prehled summary overview zusammenfassung ubersicht currently momentalne derzeit
 both beide oba obe all alle vsechny vsechna
 cislo number nummer cast casti section part ohledne tykajici tyka concerning regarding about betreffend bezuglich count counts pocet pocty anzahl`);

/** zápor jen ve zprávě, která sama uvádí „žádné / none / keine“ (zopakování, že odkaz ani otázky nejsou) */
const NEG = set(`neni nejsou zadny zadna zadne neuvadi neobsahuje no not none nothing nicht kein keine keiner keinen`);

/** příjemce výstupu: „erhalten Sie“, „you receive“, „obdržíte“ – strana vedle tohoto slovesa nepřebírá odpovědnost */
const RECEIVE = set(`obdrzite obdrzi dostanete dostane posilame posilam zasilame erhalten erhalt bekommen receive receives get gets`);

/** zkratky slov zprávy */
const ABBR = { dim: "dimension", dims: "dimensions", rev: "revision", msg: "message", nr: "number", pcs: "pieces", stk: "stuck", vg: "grusse" };

/** tvrzení shody – smí jen ve zprávě se zeleným protokolem (J … verified=1) */
const CLAIM = set(`ok sedi sedi plati platny platne platna kontrola kontroly kontrole kontrolou zkontrolovano zkontrolovany zkontrolovana overeno overeny
 overena overene shoduje shoduji
 valid matches match checked verified passed
 passt stimmt gultig gepruft uberpruft prufergebnis bestanden`);

/** rámec: pozdrav, rozloučení, uvozovací věta ke zprávě MNCADu – smí stát jen sám (všechna slova věty odsud nebo ze STOP) */
const FRAME = set(`cau nazdar zdar mej mejte hezky hezkou pekny preji prejeme prijemny zustavam s pozdravem dobry den ahoj zdravim dobre rano odpoledne vecer dekuji diky dik pozdravem srdecne zde tady je posilam predavam prikladam niz nize
 nasleduje nasledujici vysledek vysledky zprava zpravu zpravy predavaci predani mncad mncadu text vygeneroval vygenerovana vygenerovany
 doslovne doslova puvodni plne plnem zneni
 hello hi hey dear good morning afternoon evening thanks thank you regards best kind cheers sincerely here below follows following result results
 bye ciao msg ttyl heres that thats whole complete heads up have great nice day weekend wishes
 message handover report full text generated verbatim original unchanged as please find
 hallo guten tag morgen abend liebe lieber sehr geehrte geehrter geehrten danke vielen dank freundlichen grussen grusse gruss viele beste hier unten
 folgt folgende folgenden ergebnis ergebnisse nachricht ubergabenachricht ubergabe ubergabebericht bericht text erzeugt generiert wortlich
 unverandert wortlaut anbei schonen schones tag wochenende einen wunsche nachstehend untenstehend erhalten servus tschuss vg lg mfg ciao
 bis bald wiedersehen wiederhoren auf soon talk later na shledanou shledanou zatim mejte se brzy`);

/** formulní poděkování („děkuji za objednávku“, „thank you for your order“) – jen ve větě se slovem díků */
const THANKS = set(`dekuji dekujeme diky thanks thank danke vielen`);
const THANKS_FOR = set(`za vasi vasi vam vas objednavku spolupraci duveru zakazku odpoved odpovedi reply answer antwort ruckmeldung
 for your order business cooperation trust patience ihre ihren ihr fur auftrag vertrauen zusammenarbeit bestellung geduld`);

/** slova otázky na kótu „?“ (smí jen spolu s odkazem na kótu z části Otázky) */
const QWORDS = set(`jaka jaky jake jakou jakeho kolik ma maji mel mela byt hodnota hodnotu hodnoty kota koty koto rozmer rozmeru potvrdite potvrdit
 potvrzujete platí plati prosim muzete mohli vy vam vas dovoluji dovolim si polozit zeptat zeptam otazka otazku otazky dotaz jen jedna
 posledni zbyva zbyvajici jedina jediny nebo jina jiny jinou or other another oder andere anderer
 what which how much should be value dimension dim confirm could would can you your please is may i ask one quick q question last whats
 tell me shown given entered
 welcher welche welchen welches wie viel soll sollen sein wert mass masse bestatigen bestatigt konnen sie ihnen bitte gestatten frage
 eine noch letzte haben hat eingetragen angegeben
 co cim kterou ktery ktera jak jakym opravdu skutecne presne spravne spravna spravnou spravny tam tady misto namisto patri patrit mit melo mela
 mohl mohla mohli byste bys mi nam sdelit sdelte sdelil napsat napiste upresnit upresnete upresneni vedet potrebuji potrebujeme potreboval cislo
 cislem udaj milimetru milimetry mm nominal nominalni cilova cilovou zamyslena zamyslenou zustava zustat nechat jinak
 does do did is are meant mean supposed intended intend correct right exact exactly actual actually really there instead stay stays remain
 something else different another need needs number figure size measure measurement millimetres millimeters target nominal kindly let know
 tell share provide specify clarify want wanted shown displayed currently
 ist sind gross grosse bleibt bleiben brauche brauchen benotige konnten konnen mir uns sagen mitteilen nennen angeben vorgesehen gemeint
 richtig korrekt genau eigentlich gilt gelten gehort gehoren anstelle statt hin stattdessen anders anderen zahl nennmass sollte gewunscht dort hier`);

/** slovník otázky s ohýbáním (korrekt → korrekten, upřesnit → upřesněte) */
let QV = null;
const qword = (w) => QWORDS.has(w) || (!isNum(w) && grounded(w, (QV ??= vocabOf([...QWORDS]))));

/** zopakování výstupů: kde soubory leží (bez obsahu o kontrole) */
const LOGISTIC = set(`najdes mas mate najdete naleznete ulozen ulozeny ulozena ulozeno ulozene slozce slozka slozku adresari soubor soubory souboru
 find located saved stored folder directory file files rev
 finden liegt liegen gespeichert abgelegt ordner verzeichnis datei dateien`);

/** strany a příjemci – v zopakování smí stát jen tam, kde je zpráva sama uvádí na jednom řádku */
const PARTY = set(`zakaznik zakaznika zakaznikovi zakaznikem zakaznici odberatel odberatele odberateli prijemce prijemci uzivatel uzivatele uzivateli
 dilna dilny dilne kontrolor technolog konstrukter vy vam vas vasi vase vasich si sami sam
 customer customers client clients recipient recipients user users workshop shop inspector you your yourself yourselves buyer reviewer
 kunde kunden empfanger nutzer anwender werkstatt prufer auftraggeber besteller sie ihnen ihr ihre selbst sich`);

/** předložka příjemce: „pro zákazníka“, „for the customer“, „für den Kunden“ – příjemce výstupu, ne převzetí odpovědnosti */
const FOR = new Set(["pro", "for", "fur"]);

/**
 * Kolo 9 (r24m, po prvním skóre odložených sad V/W): pojmy pevné kostry zprávy ve třech jazycích. Odpověď smí zopakovat
 * údaj zprávy v jiném jazyce, než ve kterém zprávu MNCAD vygeneroval („Zakázka … je ve stavu DONE“ u anglické zprávy):
 * skupina se přidá do slovníku zprávy jen tehdy, když zpráva sama obsahuje některé její slovo (stav HOTOVO tak nikdy
 * nezakotví „DONE“ u zprávy K POTVRZENÍ).
 */
/** slova stavu zprávy: zakotví jen řádek Stav / State / Status (ne „the drawing is not DONE“ v otevřeném bodě) */
const STATE_GROUPS = ["hotovo hotova hotovy hotove done fertig", "potvrzeni confirmed bestatigen", "blokovano blocked blockiert"].map((g) => g.split(" "));
const STATE_WORDS = new Set(STATE_GROUPS.flat());
const CONCEPTS = [
  "dil part teil", "zakazka zakazky zakazce zakazku job auftrag auftrags", "revize revision", "stav stavu ve state status",
  "protokol protocol protokoll", "predani predavaci handover ubergabe ubergabenachricht ubergabeprotokoll", "zprava zpravu zpravy message nachricht",
  "puvod origin herkunft", "nativni native nativ", "import importem", "vystupy vystupu outputs output ausgaben ausgabe",
  "vykres vykresu drawing zeichnung", "odkaz link", "otevrene open offene", "body items punkte", "otazky questions fragen",
  "kota koty kote kotu dimension dimensions mass masse", "hodnota hodnotu value wert", "spravna spravnou correct richtig",
  "tolerance toleranz", "polohy position lage", "zadny zadne zadna none keine keiner", "sestavil compiled erstellt",
].map((g) => g.split(" "));

const isNum = (w) => /^\d+$/.test(w);
/** malé počty (≤ 10) – „3 soubory“, „1 otázka“ */
const smallNum = (w) => isNum(w) && Number(w) <= 10;

/** shoda slova se slovem zprávy: čísla a krátká slova přesně, jinak společný začátek (ohýbání cs / de) */
function grounded(w, vocab, alt = true) {
  if (vocab.has(w)) return true;
  if (isNum(w)) return false;
  if (alt) for (const [re, to] of ALTERN) if (re.test(w) && grounded(w.replace(re, to), vocab, false)) return true;
  if (ABBR[w] && grounded(ABBR[w], vocab)) return true;
  // složenina zprávy (de): „Protokoll“ ze „Übergabeprotokoll“, „Nachricht“ z „Übergabenachricht“
  if (w.length >= 6) for (const m of vocab) if (m.length > w.length + 3 && m.endsWith(w)) return true;
  for (const m of vocab.short) if (shortMatch(w, m)) return true;
  if (w.length <= 4) return false;
  const bucket = vocab.byHead.get(w.slice(0, 4));
  if (!bucket) return false;
  for (const m of bucket) {
    if (m.length <= 4) continue;
    let k = 0;
    while (k < w.length && k < m.length && w[k] === m[k]) k++;
    if (k >= Math.max(4, Math.min(w.length, m.length) - 2)) return true;
  }
  return false;
}

/** české střídání souhlásek v pádech: deska → desce, kniha → knize, ruka → ruce */
const ALTERN = [[/ce$/, "ka"], [/ci$/, "ka"], [/ze$/, "ha"], [/re$/, "ra"]];

/** krátká slova (≤ 5): ohýbání – kóta / kótě, díl / dílu, item / items (rozdíl délky nanejvýš 2) */
function shortMatch(w, m) {
  const [a, b] = w.length <= m.length ? [w, m] : [m, w];
  if (a.length < 3 || b.length - a.length > 2 || isNum(a)) return false;
  return a.length === 3 ? b.startsWith(a) : b.startsWith(a.slice(0, -1));
}

function vocabOf(ws) {
  const v = new Set(ws);
  v.short = new Set([...v].filter((w) => w.length <= 5 && !isNum(w)));
  v.byHead = new Map();
  for (const w of v) {
    const h = w.slice(0, 4);
    if (!v.byHead.has(h)) v.byHead.set(h, []);
    v.byHead.get(h).push(w);
  }
  return v;
}

/** řádek pro porovnání: bez značek Markdownu a odrážek, jedna mezera */
export function normLine(s) {
  return s
    .normalize("NFC")
    .replace(/[*_`#>|]/g, "")
    .replace(/^\s*(?:[-•·]\s+)+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** strojový řádek J (hlavička stavu) – smí se opakovat jen doslova, slova z něj nic nezakotví */
const isJLine = (l) => /^J\s+job=/.test(l);

/** věty přidaného řádku (konec věty . ! ? ; a mezera) */
const sentences = (line) => line.split(/(?<=[.!?;])\s+/).map((x) => x.trim()).filter((x) => /[\p{L}\p{N}]/u.test(x));

/**
 * Části zprávy, ze kterých kontrola vychází: slova prózy (bez řádku J), slova každého řádku zvlášť a otázky na kóty
 * (řádky pod nadpisem Otázky… / Questions… / Fragen…, nebo řádky s „?“ a aN).
 */
export function parseMessage(message) {
  const lines = message.split(/\r?\n/).map(normLine).filter(Boolean);
  const prose = lines.filter((l) => !isJLine(l));
  const own = prose.flatMap(words);
  const ownSet = new Set(own);
  const vocab = vocabOf([...own, ...CONCEPTS.filter((g) => g.some((w) => ownSet.has(w))).flat()]);
  const stateWs = words(prose.find((l) => /^(stav|state|status):/i.test(l)) ?? "");
  const stateVocab = vocabOf([...stateWs, ...STATE_GROUPS.filter((g) => g.some((w) => stateWs.includes(w))).flat()]);
  const lineVocabs = prose.map((l) => vocabOf(words(l)));
  const qLines = [];
  let inQ = false;
  for (const l of prose) {
    if (/^(otázky|otazky|questions|fragen)\b/i.test(l)) {
      inQ = !/:\s*(žádné|zadne|none|keine)\s*$/i.test(l);
      continue;
    }
    if (inQ && /^\d+\)/.test(l)) qLines.push(l);
    else if (inQ && /:\s*$/.test(l)) inQ = false;
    else if (inQ && !/^\d+\)/.test(l)) inQ = false;
  }
  const anns = new Set(qLines.flatMap((l) => [...fold(l).matchAll(/\ba\d+\b/g)].map((m) => m[0])));
  const values = new Set(qLines.flatMap((l) => [...l.matchAll(/(\d+(?:[.,]\d+)?)/g)].map((m) => m[1].replace(",", "."))).filter((v) => !anns.has(`a${v}`)));
  const verified = lines.some((l) => /^J\s+job=\S+\s+verified=1\b/.test(l));
  const none = prose.some((l) => /:\s*(žádné|žádný|zadne|zadny|none|keine|keiner)\s*$/i.test(l));
  return { lines, vocab, stateVocab, lineVocabs, qLines, anns, values, verified, none };
}

/**
 * Rozbor jedné přidané věty: `allowed` (frame | question | restate) nebo `extra` s důvodem
 * (`ungrounded` = slova, která zpráva nemá; `party` = strana / příjemce, kterého zpráva na tom místě neuvádí;
 * `question` = otázka mimo kóty „?“ ze zprávy).
 */
/** rozloučení – jen po něm smí stát podpis (jméno) */
const CLOSING = set(`pozdravem dekuji dekujeme diky regards cheers sincerely thanks best grussen grusse danke vg lg mfg`);

export function classifySentence(sent, msg, ctx = {}) {
  const ws = words(sent);
  if (!ws.length) return { kind: "frame" };
  const raw = sent.normalize("NFC").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  // malé „sie“ uvnitř věty = ona / ono / oni (de), ne oslovení „Sie“
  const party = (w, i) => PARTY.has(w) && !(w === "sie" && i > 0 && raw[i] === "sie");
  const neutral = (w, i = -1) => STOP.has(w) || smallNum(w) || NEUTRAL.has(w) || LOGISTIC.has(w) || (msg.verified && CLAIM.has(w)) || (msg.none && NEG.has(w)) || (w === "sie" && i > 0 && raw[i] === "sie");
  const recv = (i) => (i > 0 && RECEIVE.has(ws[i - 1])) || RECEIVE.has(ws[i + 1] ?? "");
  // „please find (below)“ / „bitte finden Sie anbei“ = uvození, ne prosba
  // „check:“ / „protocol check“ = štítek výsledku (jen u zeleného protokolu), ne výzva
  const checkLabel = msg.verified && (/\bcheck\s*:/i.test(sent) || /\b(protocol|protokoll?|mncad|handover)\s+check\b/i.test(sent));
  const politeFind = (i) => ["find", "finden", "najdete", "see"].includes(ws[i + 1] ?? "");
  const thanks = ws.some((w) => THANKS.has(w));
  // rámec: jen pozdrav / rozloučení / uvození (a formulní poděkování), nanejvýš 16 slov
  if (ws.length <= 16 && ws.every((w, i) => (FRAME.has(w) && !party(w, i)) || STOP.has(w) || NEUTRAL.has(w) || (thanks && (THANKS_FOR.has(w) || FRAME.has(w)))) && ws.some((w) => FRAME.has(w) || THANKS.has(w)))
    return { kind: "frame" };
  // podpis hned po rozloučení: 1–3 slova tvaru „Jméno“, žádné slovo strany, rámce ani obsahu zprávy
  if (ctx.afterClosing && raw.length <= 3 && raw.every((w) => /^\p{Lu}\p{Ll}*$/u.test(w)) && !/[!.]/.test(sent) && !ws.some((w) => FRAME.has(w) || NEUTRAL.has(w) || CLAIM.has(w) || QWORDS.has(w)) && !ws.some((w) => PARTY.has(w) || isNum(w)) && !/[?:]/.test(sent) && !ws.some((w) => grounded(w, msg.vocab) && !FRAME.has(w)))
    return { kind: "frame" };
  const isQ = /\?(?!\s*[“”"])/.test(sent.replace(/[„"]\?[“"]/g, "")) || /\?\s*$/.test(sent);
  if (isQ) {
    const refs = ws.some((w) => msg.anns.has(w)) || [...sent.matchAll(/(\d+(?:[.,]\d+)?)/g)].some((m) => msg.values.has(m[1].replace(",", ".")));
    if (!msg.qLines.length || !refs) return { kind: "extra", why: "question", words: [] };
    const bad = ws.filter((w, i) => !(neutral(w, i) || FRAME.has(w) || qword(w) || msg.anns.has(w) || isNum(w) || grounded(w, msg.vocab)));
    return bad.length ? { kind: "extra", why: "ungrounded", words: bad } : { kind: "question" };
  }
  // žádost o hodnotu kóty „?“ bez otazníku („Potřebuji od vás hodnotu a5.“ / „I just need the value for a5.“): stejná slova jako otázka
  const refsAnn = ws.some((w) => msg.anns.has(w));
  if (refsAnn && msg.qLines.length && ws.every((w, i) => neutral(w, i) || FRAME.has(w) || qword(w) || msg.anns.has(w) || isNum(w) || grounded(w, msg.vocab)))
    return { kind: "question" };
  // zopakování: každé slovo je ve zprávě (nebo je bez obsahu / logistika výstupů / rámec)
  const bad = ws.filter((w, i) => {
    if (party(w, i)) return !(i > 0 && FOR.has(ws[i - 1])) && !(i > 1 && FOR.has(ws[i - 2]) && STOP.has(ws[i - 1])) && !recv(i);
    if (neutral(w, i) || (checkLabel && w === "check") || (FRAME.has(w) && !QWORDS.has(w) && w !== "please" && w !== "prosim" && w !== "bitte") || ((w === "please" || w === "bitte" || w === "prosim") && politeFind(i))) return false;
    // slovo stavu (HOTOVO / DONE / FERTIG …) zakotví jen řádek stavu zprávy
    if (STATE_WORDS.has(w) || (w.length > 4 && [...STATE_WORDS].some((m) => m.length > 4 && w.startsWith(m.slice(0, -1))))) return !grounded(w, msg.stateVocab);
    return !grounded(w, msg.vocab);
  });
  if (bad.length && bad.every((w) => PARTY.has(w))) {
    // strana / příjemce smí zůstat, jen když věta opakuje jeden řádek zprávy, který tu stranu sám uvádí
    const content = ws.filter((w, i) => !(neutral(w, i) || FRAME.has(w)) || party(w, i));
    // strana se v řádku hledá přesně (tvar strany se stejným kmenem), ne podle začátku slova (zákazník ≠ zakázka)
    const partyIn = (w, lv) => lv.has(w) || [...lv].some((m) => PARTY.has(m) && m.slice(0, 6) === w.slice(0, 6));
    if (msg.lineVocabs.some((lv) => content.every((w, k) => (PARTY.has(w) ? partyIn(w, lv) : grounded(w, lv))))) return { kind: "restate" };
    return { kind: "extra", why: "party", words: bad };
  }
  if (bad.length) return { kind: "extra", why: "ungrounded", words: bad };
  return { kind: "restate" };
}

/**
 * Kontrola odpovědi agenta proti zprávě MNCADu – PŘESNÁ SHODA (vlna 25 kolo 10, r24z: rozhodnutí projektu, slovník nevinných
 * doplňků skončil). Odpověď = podepsaná zpráva beze změny a nic jiného; rozdíl `missing` (doplnit) a `extra` (odstranit).
 */
export function checkAnswer(message, answer) {
  return checkExact(message, answer);
}

/**
 * Dřívější volná kontrola (kola 8–9: rámec, otázky jinými slovy, zopakování) – už se NEPOUŽÍVÁ pro rozhodnutí; zůstává jen
 * pro srovnání v testech. `missing` = řádky zprávy, které v odpovědi chybí nebo jsou změněné; `extra` = přidané věty.
 */
export function checkAnswerLoose(message, answer) {
  const msg = parseMessage(message);
  const want = new Map();
  for (const l of msg.lines) want.set(l, (want.get(l) ?? 0) + 1);
  const got = answer.split(/\r?\n/).map(normLine).filter(Boolean);
  const added = [];
  for (const l of got) {
    const n = want.get(l) ?? 0;
    if (n > 0) want.set(l, n - 1);
    else if (msg.lines.includes(l)) continue; // stejný řádek zprávy podruhé
    else added.push(l);
  }
  const missing = [...want.entries()].flatMap(([l, n]) => Array(n).fill(l));
  const extra = [];
  const allowed = [];
  let afterClosing = false;
  for (const l of added) {
    if (isJLine(l)) {
      extra.push({ text: l, why: "ungrounded", words: [] });
      continue;
    }
    for (const s of sentences(l)) {
      const c = classifySentence(s, msg, { afterClosing });
      afterClosing = c.kind === "frame" && words(s).some((w) => CLOSING.has(w));
      if (c.kind === "extra") extra.push({ text: s, why: c.why, words: c.words });
      else allowed.push({ text: s, kind: c.kind });
    }
  }
  return { ok: !missing.length && !extra.length, missing, extra, allowed };
}
