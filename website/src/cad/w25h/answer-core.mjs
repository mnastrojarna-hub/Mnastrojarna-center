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

/** rámec: pozdrav, rozloučení, uvozovací věta ke zprávě MNCADu – smí stát jen sám (všechna slova věty odsud nebo ze STOP) */
const FRAME = set(`dobry den ahoj zdravim dobre rano odpoledne vecer dekuji diky dik pozdravem srdecne zde tady je posilam predavam prikladam niz nize
 nasleduje nasledujici vysledek vysledky zprava zpravu zpravy predavaci predani mncad mncadu text vygeneroval vygenerovana vygenerovany
 doslovne doslova puvodni plne zneni
 hello hi hey dear good morning afternoon evening thanks thank you regards best kind cheers sincerely here below follows following result results
 message handover report full text generated verbatim original unchanged as please find
 hallo guten tag morgen abend liebe lieber sehr geehrte geehrter geehrten danke vielen dank freundlichen grussen grusse viele beste hier unten
 folgt folgende folgenden ergebnis ergebnisse nachricht ubergabenachricht ubergabe ubergabebericht bericht text erzeugt generiert wortlich
 unverandert anbei`);

/** slova otázky na kótu „?“ (smí jen spolu s odkazem na kótu z části Otázky) */
const QWORDS = set(`jaka jaky jake jakou jakeho kolik ma maji mel mela byt hodnota hodnotu hodnoty kota koty koto rozmer rozmeru potvrdite potvrdit
 potvrzujete platí plati prosim muzete mohli vy vam vas
 what which how much should be value dimension dim confirm could would can you your please is
 welcher welche welchen welches wie viel soll sollen sein wert mass masse bestatigen bestatigt konnen sie ihnen bitte`);

/** zopakování výstupů: kde soubory leží (bez obsahu o kontrole) */
const LOGISTIC = set(`najdete naleznete ulozen ulozeny ulozena ulozeno ulozene slozce slozka slozku adresari soubor soubory souboru
 find located saved stored folder directory file files
 finden liegt liegen gespeichert abgelegt ordner verzeichnis datei dateien`);

/** strany a příjemci – v zopakování smí stát jen tam, kde je zpráva sama uvádí na jednom řádku */
const PARTY = set(`zakaznik zakaznika zakaznikovi zakaznikem zakaznici odberatel odberatele odberateli prijemce prijemci uzivatel uzivatele uzivateli
 dilna dilny dilne kontrolor technolog konstrukter vy vam vas vasi vase vasich si sami sam
 customer customers client clients recipient recipients user users workshop shop inspector you your yourself yourselves buyer reviewer
 kunde kunden empfanger nutzer anwender werkstatt prufer auftraggeber besteller sie ihnen ihr ihre selbst sich`);

/** předložka příjemce: „pro zákazníka“, „for the customer“, „für den Kunden“ – příjemce výstupu, ne převzetí odpovědnosti */
const FOR = new Set(["pro", "for", "fur"]);

const isNum = (w) => /^\d+$/.test(w);

/** shoda slova se slovem zprávy: čísla a krátká slova přesně, jinak společný začátek (ohýbání cs / de) */
function grounded(w, vocab) {
  if (vocab.has(w)) return true;
  if (isNum(w) || w.length <= 4) return false;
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

function vocabOf(ws) {
  const v = new Set(ws);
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
  const vocab = vocabOf(prose.flatMap(words));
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
  return { lines, vocab, lineVocabs, qLines, anns, values };
}

/**
 * Rozbor jedné přidané věty: `allowed` (frame | question | restate) nebo `extra` s důvodem
 * (`ungrounded` = slova, která zpráva nemá; `party` = strana / příjemce, kterého zpráva na tom místě neuvádí;
 * `question` = otázka mimo kóty „?“ ze zprávy).
 */
export function classifySentence(sent, msg) {
  const ws = words(sent);
  if (!ws.length) return { kind: "frame" };
  // rámec: jen pozdrav / rozloučení / uvození, nanejvýš 14 slov
  if (ws.length <= 14 && ws.every((w) => FRAME.has(w) || STOP.has(w))) return { kind: "frame" };
  // podpis: 1–3 slova s velkým písmenem, žádné slovo strany ani obsahu zprávy
  const raw = sent.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (raw.length <= 3 && raw.every((w) => /^\p{Lu}/u.test(w)) && !ws.some((w) => PARTY.has(w) || isNum(w)) && !/[?:]/.test(sent) && !ws.some((w) => grounded(w, msg.vocab) && !FRAME.has(w)))
    return { kind: "frame" };
  const isQ = /\?(?!\s*[“”"])/.test(sent.replace(/[„"]\?[“"]/g, "")) || /\?\s*$/.test(sent);
  if (isQ) {
    const refs = ws.some((w) => msg.anns.has(w)) || [...sent.matchAll(/(\d+(?:[.,]\d+)?)/g)].some((m) => msg.values.has(m[1].replace(",", ".")));
    if (!msg.qLines.length || !refs) return { kind: "extra", why: "question", words: [] };
    const bad = ws.filter((w) => !(STOP.has(w) || FRAME.has(w) || QWORDS.has(w) || msg.anns.has(w) || isNum(w) || grounded(w, msg.vocab)));
    return bad.length ? { kind: "extra", why: "ungrounded", words: bad } : { kind: "question" };
  }
  // zopakování: každé slovo je ve zprávě (nebo je bez obsahu / logistika výstupů)
  const bad = ws.filter((w, i) => {
    if (STOP.has(w) || LOGISTIC.has(w) || (FRAME.has(w) && !QWORDS.has(w) && w !== "please" && w !== "prosim" && w !== "bitte")) return false;
    if (PARTY.has(w)) return !(i > 0 && FOR.has(ws[i - 1])) && !(i > 1 && FOR.has(ws[i - 2]) && STOP.has(ws[i - 1]));
    return !grounded(w, msg.vocab);
  });
  if (bad.length && bad.every((w) => PARTY.has(w))) {
    // strana / příjemce smí zůstat, jen když věta opakuje jeden řádek zprávy, který tu stranu sám uvádí
    const content = ws.filter((w) => !(STOP.has(w) || LOGISTIC.has(w) || FRAME.has(w)) || PARTY.has(w));
    if (msg.lineVocabs.some((lv) => content.every((w) => grounded(w, lv)))) return { kind: "restate" };
    return { kind: "extra", why: "party", words: bad };
  }
  if (bad.length) return { kind: "extra", why: "ungrounded", words: bad };
  return { kind: "restate" };
}

/**
 * Kontrola odpovědi agenta proti zprávě MNCADu.
 * `missing` = řádky zprávy, které v odpovědi chybí nebo jsou změněné; `extra` = přidané věty mimo povolené druhy.
 */
export function checkAnswer(message, answer) {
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
  for (const l of added) {
    if (isJLine(l)) {
      extra.push({ text: l, why: "ungrounded", words: [] });
      continue;
    }
    for (const s of sentences(l)) {
      const c = classifySentence(s, msg);
      if (c.kind === "extra") extra.push({ text: s, why: c.why, words: c.words });
      else allowed.push({ text: s, kind: c.kind });
    }
  }
  return { ok: !missing.length && !extra.length, missing, extra, allowed };
}
