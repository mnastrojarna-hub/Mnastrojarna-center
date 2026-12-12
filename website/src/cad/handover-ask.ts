/**
 * R24 (plán vlny 25, kap. 4d.3): předávací zpráva agenta NIKDY nežádá uživatele o kontrolu, kterou dělá MNCAD.
 *
 * Kolo 3 mělo seznam kořenů – z 20 vlastních formulací ověřovatele chytilo 6 („Prosím o revizi“, „Dejte vědět, zda rozměry
 * odpovídají“, „Könnten Sie einen Blick darauf werfen?“ prošly). Kolo 4: dvouvrstvý detektor po větách.
 *
 *  (b) vrstva OVĚŘENÍ / POSOUZENÍ – slovník cs / en / de (kontrolovat, ověřit, prověřit, revize, potvrdit, projít, mrknout,
 *      podívat se, zkouknout, schválit, odsouhlasit, posoudit, přeměřit…; check, review, verify, confirm, validate, inspect,
 *      proofread, approve, sign off, look over, once-over, eyeball…; prüfen, kontrollieren, bestätigen, freigeben, abnehmen,
 *      gegenlesen, durchsehen, einen Blick werfen…). Každý tvar má slovní druh: rozkaz / 2. osoba, infinitiv, -ing, minulý
 *      tvar / příčestí, podstatné jméno. Slovo se znormalizuje (malá písmena, bez diakritiky, ß→ss, ae/oe/ue→a/o/u)
 *      a u tvarů ≥ 5 znaků se toleruje překlep o 1 znak (záměna, vynechání, přidání, prohození sousedních).
 *  (a) vrstva ŽÁDOST NA ČTENÁŘE – zdvořilost (prosím, please, kindly, bitte, ocenil bych, I'd appreciate), modální otázka
 *      (můžete, mohl byste, kdybyste, could you, can you, would you mind, könnten Sie, würden Sie, wären Sie so nett),
 *      „dejte vědět / let me know / geben Sie Bescheid“, nutnost (je nutné, bylo by dobré, doporučuji, should, needs to,
 *      wouldn't hurt, sollte, es wäre gut), přenesení na čtenáře (ať se na to někdo podívá, nechám na vás, on your side),
 *      otázka (věta končí „?“), oslovení (vy, vás, you, Sie, du).
 *
 * Žádost = ve stejné větě:
 *  - (b) v rozkazu / 2. osobě (zkontrolujte, ověř si, projděte, check the…, Prüfen Sie, prüf mal), nebo infinitiv na začátku
 *    věty (Zkontrolovat tolerance.), nebo věta s „!“;
 *  - (b) sloveso (infinitiv, -ing, 2. os.) ∧ (a);
 *  - (b) podstatné jméno ∧ silná (a) (ne otázka ani samotné oslovení), nebo s předložkou účelu (o revizi, ke kontrole,
 *    k ověření, for review, zur Prüfung);
 *  - (b) příčestí ∧ nutnost / zdvořilost (needs to be checked, by měl být odsouhlasen, sollte abgenommen werden);
 *  - posudek správnosti (sedí, odpovídá, v pořádku, look right, correct, stimmt, passt) ∧ (a) ∧ předmět (rozměr, výkres,
 *    model, to, everything, alles): „Dejte vědět, zda rozměry odpovídají.“
 *
 * Povolené:
 *  - popis toho, co ověřil MNCAD („MNCAD ověřil…“, „zkontrolováno přehráním“, „Prüfprotokoll von MNCAD“, „The check ran“):
 *    minulý čas / příčestí bez žádosti, podstatné jméno vedle protokol / report / výsledek / souhrn, věta o MNCADu / softwaru
 *    bez zdvořilé žádosti;
 *  - R23: žádost o POTVRZENÍ (potvrďte, confirm, bestätigen; ne o kontrolu) jen u kót „?“ se stavem K POTVRZENÍ –
 *    věta jmenuje kóty (aN nebo hodnotu) a všechny jsou v dokumentu „?“ (opts.qRefs). Bez znalosti dokumentu
 *    (opts.qRefs chybí) stačí, že věta jmenuje kótu aN, hodnotu s „?“ nebo R23. Otázka na rozměr (Jaká je hloubka a8?)
 *    je při známém dokumentu povolená jen u kóty „?“; v dokumentu bez „?“ kót je to žádost (R23: označ kótu „?“).
 */

/* ───────────────────────── normalizace ───────────────────────── */

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
/** přepis přehlásek bez přehlásky (pruefen, bestaetigen, Koennten) */
const deUml = (w: string) => w.replace(/ae/g, "a").replace(/oe/g, "o").replace(/ue/g, "u");

/** vzdálenost s prohozením sousedních znaků (optimal string alignment), > 1 se nepočítá dál */
function osa1(a: string, b: string): boolean {
  if (a === b) return true;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  while (i < la && i < lb && a[i] === b[i]) i++;
  if (la === lb) {
    if (a.slice(i + 1) === b.slice(i + 1)) return true; // záměna
    return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2); // prohození
  }
  return la > lb ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1); // vynechání / přidání
}

/* ───────────────────────── (b) slovník ověření ───────────────────────── */

/** slovní druh: imp = rozkaz / 2. osoba, inf = infinitiv, base = anglický základní tvar, ing, cond = český minulý tvar
 *  (s „by“ podmiňovací), past = příčestí / minulý čas, noun = podstatné jméno, prepnoun = jen s předložkou účelu (revize) */
type Pos = "imp" | "inf" | "base" | "ing" | "cond" | "past" | "noun" | "prepnoun" | "de";
type Cls = "check" | "confirm";
type Lex = { pos: Pos; cls: Cls; lang: "cs" | "en" | "de" };

const LEX = new Map<string, Lex>();
const put = (forms: string[], pos: Pos, cls: Cls, lang: Lex["lang"]) => {
  for (const f of forms) if (!LEX.has(f)) LEX.set(f, { pos, cls, lang });
};
const x = (pre: string[], stems: string[], suf: string[]) => pre.flatMap((p) => stems.flatMap((s) => suf.map((e) => p + s + e)));

// čeština – rozkaz a 2. osoba (žádost sama o sobě)
const CS_IMP: [string[], string[], string[], Cls][] = [
  [["", "z", "pre", "pro", "do", "na", "za"], ["kontroluj"], ["", "te", "ete", "es", "eme"], "check"],
  [["", "pro", "pre", "do", "z"], ["over"], ["", "te", "ujte", "uj", "is", "ite", "ime"], "check"],
  [["", "pre"], ["prover"], ["", "te", "is", "ite"], "check"],
  [[""], ["potvrd"], ["", "te", "is", "ite"], "confirm"],
  [[""], ["odsouhlas"], ["", "te", "is", "ite"], "confirm"],
  [[""], ["schval"], ["", "te", "is", "ite"], "confirm"],
  [[""], ["projd"], ["i", "ete", "es", "ite", "ete"], "check"],
  [[""], ["projed"], ["", "te"], "check"],
  [[""], ["projizd"], ["ej", "ejte"], "check"],
  [[""], ["prochaz"], ["ej", "ejte", "ite", "is"], "check"],
  [[""], ["mrkn"], ["i", "ete", "ite", "es"], "check"],
  [[""], ["mrk"], ["ej", "ejte"], "check"],
  [["", "po"], ["divej"], ["", "te"], "check"],
  [[""], ["podiv"], ["ate", "as"], "check"],
  [["", "z", "na"], ["koukn"], ["i", "ete", "ite", "es"], "check"],
  [["", "z"], ["validuj"], ["", "te", "ete", "es"], "check"],
  [[""], ["reviduj"], ["", "te", "ete", "es"], "check"],
  [[""], ["posud"], ["", "te"], "check"],
  [[""], ["posoud"], ["ite", "is"], "check"],
  [[""], ["zhodnot"], ["", "te", "is", "ite"], "check"],
  [[""], ["prohledn"], ["i", "ete", "ite", "es"], "check"],
  [[""], ["prohlizej"], ["", "te"], "check"],
  [[""], ["procti", "proctete"], [""], "check"],
  [["pre", "z", "do"], ["mer"], ["", "te", "is", "ite"], "check"],
  [["pre"], ["mer"], ["ujte", "uj"], "check"],
  [["", "o", "vy", "pre"], ["testuj"], ["", "te", "ete"], "check"],
  [[""], ["zkontrolujete", "overite", "proverite", "potvrdite"], [""], "check"],
];
for (const [p, s, e, c] of CS_IMP) put(x(p, s, e), "imp", c, "cs");
// čeština – infinitiv
put([...x(["", "z", "pre", "pro", "do", "na", "za"], ["kontrolovat"], [""]), ...x(["", "pro", "pre", "do", "z"], ["overit"], [""]), "proverit", "preproverit", "projit", "projet", "prochazet", "projizdet", "mrknout", "podivat", "zkouknout", "kouknout", "nakouknout", "validovat", "zvalidovat", "revidovat", "posoudit", "zhodnotit", "prohlednout", "prohlizet", "procist", "premerit", "zmerit", "testovat", "otestovat", "pretestovat"], "inf", "check", "cs");
put(["potvrdit", "odsouhlasit", "schvalit"], "inf", "confirm", "cs");
// čeština – minulý tvar (s „by“ / „kdybyste“ podmiňovací = žádost, jinak popis)
for (const st of ["zkontroloval", "prekontroloval", "kontroloval", "overil", "proveril", "prosel", "projel", "mrkl", "mrknul", "podival", "zkoukl", "zkouknul", "validoval", "zvalidoval", "revidoval", "posoudil", "zhodnotil", "prohledl", "procetl", "premeril", "otestoval"])
  put(x([""], [st], ["", "a", "i", "o", "y"]), "cond", "check", "cs");
for (const st of ["potvrdil", "odsouhlasil", "schvalil"]) put(x([""], [st], ["", "a", "i", "o", "y"]), "cond", "confirm", "cs");
// čeština – příčestí (popis, s nutností žádost)
for (const st of ["zkontrolovan", "prekontrolovan", "kontrolovan", "overen", "proveren", "validovan", "zvalidovan", "revidovan", "posouzen", "zhodnocen", "otestovan", "premeren"])
  put(x([""], [st], ["", "a", "o", "y", "e"]), "past", "check", "cs");
for (const st of ["potvrzen", "odsouhlasen", "schvalen"]) put(x([""], [st], ["", "a", "o", "y", "e"]), "past", "confirm", "cs");
// čeština – podstatná jména
put([...x(["", "z", "pre", "do"], ["kontrol"], ["a", "u", "y", "e", "ou", "ovani"]), ...x(["", "pro", "pre", "do"], ["overeni"], [""]), "provereni", "posouzeni", "zhodnoceni", "prohlidka", "prohlidku", "prohlidky", "prohlidce", "validace", "validaci", "pohled", "precteni", "procteni", "premereni", "otestovani"], "noun", "check", "cs");
put(["potvrzeni", "odsouhlaseni", "schvaleni"], "noun", "confirm", "cs");
put(["revize", "revizi", "revizí"], "prepnoun", "check", "cs");

// angličtina
const EN_BASE = ["check", "recheck", "re-check", "double-check", "doublecheck", "cross-check", "crosscheck", "spot-check", "sanity-check", "review", "re-review", "verify", "reverify", "validate", "inspect", "proofread", "examine", "assess", "evaluate", "audit", "vet", "eyeball", "test", "retest", "measure", "remeasure", "scrutinize", "scrutinise", "skim"];
const EN_CONF = ["confirm", "approve", "okay", "ok", "greenlight", "sign-off", "signoff"];
put(EN_BASE, "base", "check", "en");
put(["confirm", "approve", "greenlight"], "base", "confirm", "en");
const ing = (w: string) => (w.endsWith("e") && !w.endsWith("ee") ? w.slice(0, -1) : w.endsWith("t") && w === "vet" ? w + "t" : w) + "ing";
const ed = (w: string) => (w.endsWith("e") ? w + "d" : w.endsWith("y") ? w.slice(0, -1) + "ied" : w === "vet" ? "vetted" : w + "ed");
put(EN_BASE.filter((w) => w !== "proofread").map(ing), "ing", "check", "en");
put(["proofreading", "confirming", "approving"], "ing", "confirm", "en");
put([...EN_BASE.filter((w) => w !== "proofread" && w !== "skim").map(ed), "skimmed", "proofread"], "past", "check", "en");
put(["confirmed", "approved", "signed-off"], "past", "confirm", "en");
put(["verification", "validation", "inspection", "examination", "assessment", "evaluation", "proofreading", "scrutiny", "sanity", "once-over", "checkup", "check-up", "eyes"], "noun", "check", "en");
put(["confirmation", "approval", "sign-off", "signoff", "go-ahead"], "noun", "confirm", "en");
void EN_CONF;

// němčina: slovesné tvary (infinitiv / Sie-rozkaz, kmen = du-rozkaz, -t = ihr-rozkaz / 3. os.)
const DE_V: [string[], Cls][] = [
  [["pruf", "uberpruf", "nachpruf", "gegenpruf", "kontrollier", "check", "verifizier", "validier", "begutacht", "durchseh", "nachseh", "ansehe", "anschau", "nachschau", "druberschau", "gegenles", "nachmess", "durchgeh", "testes"], "check"],
  [["bestatig", "freigeb", "abnehm", "absegn", "abzeichn"], "confirm"],
];
for (const [stems, c] of DE_V) put(stems.flatMap((s) => [s, s + "en", s + "t", s + "e"]), "de", c, "de");
put(["nachzuprufen", "gegenzuprufen", "zuprufen", "uberzuprufen", "durchzusehen", "nachzusehen", "anzusehen", "anzuschauen", "gegenzulesen", "nachzumessen", "freizugeben", "abzunehmen", "zubestatigen"], "de", "check", "de");
put(["ansehen", "anschauen", "durchsehen", "nachsehen", "durchgehen", "gegenlesen", "nachmessen", "drueberschauen"], "de", "check", "de");
put(["gepruft", "uberpruft", "nachgepruft", "gegengepruft", "kontrolliert", "verifiziert", "validiert", "begutachtet", "durchgesehen", "gegengelesen", "nachgemessen"], "past", "check", "de");
put(["bestatigt", "freigegeben", "abgenommen", "abgesegnet"], "past", "confirm", "de");
put(["prufung", "uberprufung", "nachprufung", "gegenprufung", "kontrolle", "durchsicht", "begutachtung", "validierung", "verifizierung", "blick", "sichtprufung", "plausibilitatsprufung"], "noun", "check", "de");
put(["bestatigung", "freigabe", "abnahme"], "noun", "confirm", "de");

/** slova, která jsou slovníkovému tvaru o 1 znak blízko, ale znamenají něco jiného */
const NOT_B = new Set(["chuck", "cheek", "chick", "checks", "preview", "previews", "overview", "overall", "approx", "access", "accessed", "conform", "conforms", "validity", "valid", "revision", "revisions", "revised", "provedl", "provedla", "provede", "provedeno", "proved", "proves", "test", "tests", "testing", "texts", "vest", "vets", "best", "rest", "zmeni", "zmenit", "kontur", "kontura", "konturu", "pohledu", "pohledy", "pohledem", "pohledech", "blicke", "pokud", "project", "projects", "projected", "protect", "provest", "check-in", "checkout", "checklist"]);
/** pohled = podstatné jméno „view“ (pohledy výkresu) – ne žádost; zůstává jen ve frázi „vrhněte pohled“ */
LEX.delete("pohled");

/** tvar slova ve slovníku (přesně, přepis přehlásek, nebo překlep o 1 znak u tvarů ≥ 5 znaků se stejným prvním písmenem) */
export function lookup(w: string): (Lex & { form: string }) | null {
  if (NOT_B.has(w) || w.length < 2) return null;
  for (const v of [w, deUml(w)]) {
    const e = LEX.get(v);
    if (e) return { ...e, form: v };
    // německá složenina končící podstatným jménem ověření (Endkontrolle, Sichtprüfung, Schlussabnahme)
    const c = /(kontrolle|prufung|durchsicht|freigabe|abnahme|begutachtung)$/.exec(v);
    if (c && v.length > c[1].length + 2) return { ...(LEX.get(c[1]) as Lex), form: c[1] };
  }
  if (w.length < 5) return null;
  const min = /[a-z]/.test(w) && /(te|ni|it|at|ou|uj|ej)$/.test(w) ? 6 : 5;
  let best: (Lex & { form: string }) | null = null;
  for (const [f, e] of LEX) {
    if (f.length < min || (LEX.get(f)?.lang === "cs" && f.length < 7) || f[0] !== w[0] || Math.abs(f.length - w.length) > 1) continue;
    if (osa1(w, f) || osa1(deUml(w), f)) {
      best = { ...e, form: f };
      break;
    }
  }
  return best;
}

/** ustálené obraty ověření (slovesné; rozhoduje rozkaz na začátku věty nebo žádost ve větě) */
const PHRASE_B: [RegExp, Cls][] = [
  [/\b(have|take|give it|give this|give that) an? (quick |short |brief |final |last |closer |second )?(look|glance|peek|squint)\b/, "check"],
  [/\blook (it |this |that |them |everything |things |the \w+ |through |the \w+ \w+ )?over\b/, "check"],
  [/\blooks? (at|through|into) (it|this|that|the|them|everything|my|our)\b/, "check"],
  [/\b(glance|peek) (at|over|through)\b/, "check"],
  [/\bgo (over|through) (it|this|that|the|them|everything|my|our)\b/, "check"],
  [/\bproof[- ]?read\b/, "check"],
  [/\b(once-?over|second (pair|set) of eyes|fresh (pair of )?eyes|pair of eyes|run (your|an) eyes?|cast an eye|eyes on|thumbs[- ]up|sign[- ]?off|tick off|ok it|okay it)\b/, "check"],
  [/\b(ocko|ockem|ocima|ctyri oci|dalsi oci|druhe oci)\b/, "check"],
  [/\bvrhn\w* (pohled|okem)\b/, "check"],
  [/\b(einen|ein|kurzen|letzten|zweiten) (kurzen |prufenden |letzten |zweiten )?blick\b/, "check"],
  [/\b(schau|schauen|guck|gucken|seht|sehen|sieh)\w* (sie |du |ihr |dir |euch )(sich |dir |euch )?([\w-]+ ){0,6}(druber|daruber|drauf|darauf|an|nach|durch)$|\b(schau|guck)\w* (sie |du |ihr )?(mal |bitte |noch |kurz |einmal )*(druber|daruber|drauf|darauf)\b/, "check"],
  [/\b(messen|mess|gehen|geh|lesen|lies|sehen|sieh)\b.*\b(sie|du|bitte)\b.*\b(nach|durch|gegen)\b\s*$/, "check"],
  [/\b(nehmen|nimm|geben|gib)\b.*\b(sie|du|bitte)\b.*\b(ab|frei)\b\s*$/, "confirm"],
];

/* ───────────────────────── (a) žádost na čtenáře ───────────────────────── */

const POLITE = /\b(prosim|prosime|prosba|prosbu|poprosim|poprosil|poprosila|uvital bych|uvitala bych|ocenil bych|ocenila bych|byl bych rad|byla bych rada|budu rad|budu rada|dekuji predem|diky predem|please|pls|plz|kindly|appreciate|grateful|thanks in advance|bitte|ware nett|waren sie so nett|so freundlich|ich bitte|ich wurde sie bitten|vielen dank im voraus|danke im voraus)\b/;
const MODAL = /\b(muzete|muzes|mohl|mohla|mohli|mohl byste|kdybyste|kdybys|abyste|dokazete|zvladnete|nemohl|could|can you|can u|would you|would u|will you|wouldyou|if you could|if you can|mind|konnten|konnen sie|kannst du|wurden sie|wurdest du|mochten sie|wurde mich freuen)\b/;
const LETKNOW = /\b(dejte|dej|dejte mi|dej mi) (mi |nam )?(vedet|zpravu)\b|\b(ozvete|ozvi|napiste|napis|sdelte|sdel|odpovezte|odpovez)\b|\blet (me|us) know\b|\blmk\b|\btell me\b|\bget back to me\b|\bbescheid\b|\b(sagen|teilen) sie (mir|uns)\b|\bmelden sie sich\b/;
const NEED = /\b(nutne|nutno|potreba|treba|vhodne|rozumne|doporucuji|doporucujeme|doporucil bych|radsi|radeji|pro jistotu|bylo by dobre|bylo by fajn|by bylo dobre|melo by|mel by|mela by|meli by|by mel|by mela|by meli|by melo|by mely|mely by|musi|musite|musis|should|shouldn't|ought|must|need to|needs to|needs|needed|required|requires|necessary|worth|might want|may want|wise|prudent|good idea|sensible|make sure|be sure|ensure|benotigt|empfiehlt|ratsam|sinnvoll|have to|has to|recommend|suggest|advisable|would be good|would be great|be great|wouldn't hurt|would not hurt|better to|best to|mussen|muss|musst|sollte|sollten|solltest|empfehle|empfehlen|ware gut|ware es gut|ware besser|besser|notig|erforderlich|sicher ist sicher|lieber)\b/;
const HANDOFF = /(^|\s)at (se|to|si|je|nekdo|na|ho|ji|vas|ten|ta|tu)\b|\b(nekdo|nekdo z|someone|somebody|jemand)\b|\bna vas\b|\bna vasi strane\b|\bnecham na\b|\bup to you\b|\bon your (side|end)\b|\byour (side|engineer|team|technologist|qa|quality)\b|\b(cekam|cekame|cekat) na\b|\b(ceka|cekaji) na (vas|vase|vasi|vasem|tve|tvoje)\b|\b(waiting|wait) (for|on)\b|\bawait\w*\b|\b(warte|warten|erwarte|erwarten) (auf|ihre)\b|\bliegt (bei|an) (ihnen|dir|euch)\b|\bbei ihnen\b|\b(is|lies|rests|remains) (on|with) you\b|\byour (call|responsibility|job)\b|\b(je|zustava|lezi) (na|u) vas\b|\bihrerseits\b|\bauf ihrer seite\b|\bvon ihnen\b|\bby you\b|\b(vasim|vasi|vas) (technolog|konstrukter|konstrukce|tym|oddeleni)\w*/;
/** oslovení čtenáře (slabé – stačí jen ke slovesu ověření) */
const YOU = /\b(vy|vas|vam|vami|vase|vasi|vasim|vasemu|ty|tebe|ti|tvuj|sami|sam|you|your|yours|yourself|u|sie|ihnen|ihr|ihre|ihrer|ihrem|du|dir|dich|euch)\b/;
/** 2. osoba množného čísla (budete, chcete, přeměříte) – oslovení */
const CS_2PL = /\b\w{2,}(ete|ite|ate|ujte|ejte)\b/;
/** podmiňovací „by“ – český minulý tvar je pak žádost (kdybyste si to přeměřili) */
const COND = /\b(by|bys|byste|bychom|kdyby|kdybys|kdybyste|abyste|abys)\b/;
/** posudek správnosti (s žádostí a předmětem = žádost o kontrolu) */
const RIGHT = /\b(sedi|sedet|sedely|odpovid\w*|spravn\w*|v poradku|poradku|ok|okay|alright|right|correct|accurate|fine|off|wrong|good|stimm\w*|passt|passen|korrekt|richtig|ordnung|vyhovuj\w*|vyhovi|dobre|chyb\w*|fehler\w*)\b/;
const OBJ = /\b(rozmer\w*|kot\w*|vykres\w*|model\w*|dil\w*|delk\w*|sirk\w*|vysk\w*|hloubk\w*|prumer\w*|tolerance?\w*|der\w*|otvor\w*|zavit\w*|to|vse|vsechno|tohle|tak|takhle|dimensions?|drawing|model|part|hole\w*|bore|thread|tolerances?|it|this|that|everything|all|mass\w*|ma(ss|s)e|zeichnung|modell|teil|bohrung\w*|nut|fase\w*|lochbild|alles|es|das)\b/;
/** popis provedené kontroly: slovo ověření vedle protokol / report / výsledek */
const DESC_NEAR = /^(protokol\w*|protocol\w*|report\w*|log|logs|result\w*|vysled\w*|zprav\w*|souhrn\w*|summary|bericht\w*|prufprotokoll\w*|ergebnis\w*|stav\w*|status|ran|passed|probehl\w*|proved\w*|provedl\w*|mncad\w*|software|system\w*|automat\w*|erfolgt\w*|abgeschlossen|completed|found|reported|ergab|keine|shoda|zadne|zadna)$/;
/** věta o MNCADu / softwaru (popis), pokud nemá zdvořilou žádost ani rozkaz */
const ABOUT_TOOL = /\b(mncad\w*|software|system\w*|programu?|automati\w*|automatisch)\b/;
/** výplň před anglickým rozkazem na začátku věty */
const EN_FILL = new Set(["please", "pls", "plz", "kindly", "just", "also", "and", "then", "now", "so", "ok", "okay", "hi", "hey", "maybe", "quickly", "again", "still", "finally", "lastly", "next", "first", "quick", "but", "oh", "btw"]);
/** slovo za anglickým tvarem, které z něj dělá podstatné jméno (Review of…, Check: …, check report) */
const EN_NOUNFOLLOW = new Set(["of", "was", "is", "are", "were", "by", "report", "reports", "protocol", "result", "results", "log", "summary", "passed", "ran", "completed", "status", "done", "ok", "mark", "marks", "box", "list", "found", "has", "had", "showed", "shows", "confirmed", "returned"]);
const CS_FILL = new Set(["a", "jeste", "prosim", "prosime", "tak", "pak", "ted", "rychle", "radsi", "radeji", "taky", "take", "hlavne", "jen", "pls"]);

/** předložka účelu před podstatným jménem ověření (o revizi, ke kontrole, k ověření, na kontrolu, for review, zur Prüfung) */
function prepPurpose(words: string[], i: number): boolean {
  const p = words[i - 1] ?? "";
  const p2 = words[i - 2] ?? "";
  const w = words[i];
  // kolo 6: „poznámka o schválení“, „záznam o kontrole“ = o čem (6. pád), ne účel
  if (p === "o" && /^(poznamk\w*|informac\w*|zmink\w*|zaznam\w*|udaj\w*|doklad\w*|protokol\w*|text\w*|razitk\w*|zprav\w*|note|notiz)$/.test(p2)) return false;
  if (["o", "k", "ke", "na"].includes(p)) return /(u|i|e|eni|ovani|ku)$/.test(w);
  if (["for", "zur", "zum", "fur", "um"].includes(p)) return true;
  if (["your", "final", "a", "an", "Ihre", "ihre", "quick", "second"].includes(p) && ["for", "zur", "fur", "um"].includes(p2)) return true;
  return false;
}

export type AskOpts = {
  /** kóty „?“ dokumentu (K POTVRZENÍ, R23): označení aN a hodnoty; undefined = dokument neznámý */
  qRefs?: { anns: readonly string[]; values: readonly string[] };
};

/** odkazy na kóty ve větě: aN a čísla (Ø8, 42, 0.05, 20?) */
function dimRefs(raw: string): { anns: string[]; values: string[]; qmarked: boolean } {
  const anns = [...raw.matchAll(/\ba(\d+)\b/g)].map((m) => `a${m[1]}`);
  const values = [...raw.matchAll(/(?:ø|⌀)?\s*(\d+(?:[.,]\d+)?)\s*(\?)?/g)].map((m) => m[1].replace(",", "."));
  return { anns, values, qmarked: /\d\s*\?/.test(raw) };
}

/** věta se žádostí o potvrzení kót „?“ (R23) – povoleno */
export function r23Allowed(raw: string, folded: string, opts?: AskOpts): boolean {
  const r = dimRefs(folded);
  if (!opts?.qRefs) return !!r.anns.length || r.qmarked || /\br23\b/.test(folded);
  const qa = new Set(opts.qRefs.anns.map((a) => a.toLowerCase()));
  const qv = new Set(opts.qRefs.values.map((v) => String(Number(v.replace(",", ".")))));
  const named = [...r.anns.map((a) => qa.has(a)), ...r.anns.length ? [] : r.values.filter((v) => !/^\d{4,}$/.test(v)).map((v) => qv.has(String(Number(v))))];
  void raw;
  return named.length > 0 && named.every(Boolean);
}

const WH = /\b(jaka|jaky|jake|jakou|kolik|jak velk\w*|jak hlubok\w*|what|which|how (deep|long|wide|big|large|much)|welche\w*|wie (tief|lang|breit|gross|hoch|viel))\b/;
const DIMWORD = /\b(rozmer\w*|kot[auy]|kote|hloubk\w*|prumer\w*|delk\w*|sirk\w*|vysk\w*|polomer\w*|roztec\w*|dimension\w*|depth|diameter|length|width|height|radius|pitch|tiefe|durchmesser|lange|breite|hohe|radius|mass|masse|abstand)\b/;

/**
 * žádosti o kontrolu ve zprávě (prázdné = žádná); vrací nalezená slova / obraty (složená, bez diakritiky) pro hlášku
 * ✗ handover.forbidden-phrase
 */
export function askForCheck(msg: string, opts?: AskOpts): string[] {
  const out: string[] = [];
  const text = msg.replace(/\r/g, "");
  // věty: konec věty . ! ? ; nebo nový řádek, pomlčka mezi mezerami; „?“ / „!“ si věta pamatuje
  const parts = text.split(/(?<=[.!?;…])\s+|\n+|\s[–—]\s|\s-\s/);
  for (const part of parts) {
    const raw = part.trim();
    if (!raw) continue;
    const folded = fold(raw);
    const question = /\?\s*["“”')\]]*\s*$/.test(raw) && !/(^|[\s⌀Ø×x])\d+(?:[.,]\d+)?\s*\?\s*$/.test(raw);
    const exclaim = /!\s*$/.test(raw);
    const s = folded.replace(/[„“”"'’()[\]{}«»]/g, " ").replace(/\s+/g, " ").trim();
    const headed = /^[\p{L}-]+\s*:/u.test(s);
    // klauze: začátek věty, za čárkou / dvojtečkou / „a“ (rozkaz uprostřed souvětí: „Před výrobou, ověřte…“)
    const clauses = s.split(/\s*[,:]\s*|\s(?:a|and|und|then|pak|dann)\s/);
    const clauseStart = new Set<string>();
    for (const c of clauses) {
      const ws = c.split(/[^\p{L}\p{N}-]+/u).filter(Boolean);
      let k = 0;
      while (k < ws.length - 1 && (EN_FILL.has(ws[k]) || CS_FILL.has(ws[k]))) k++;
      if (ws[k]) clauseStart.add(ws[k]);
    }
    const words = s.split(/[^\p{L}\p{N}-]+/u).filter(Boolean);
    const polite = POLITE.test(s);
    const modal = MODAL.test(s) && (/\b(you|u|sie|du|byste|bys|kdybyste|kdybys|abyste|muzete|muzes|dokazete|zvladnete|nemohl)\b/.test(s) || /\bmind\b/.test(s));
    const letk = LETKNOW.test(s);
    const need = NEED.test(s);
    const handoff = HANDOFF.test(s) || /(^|\s)ať\s/.test(raw.toLowerCase());
    const you = YOU.test(s) || CS_2PL.test(s);
    const strong = polite || modal || letk || need || handoff;
    const anyA = strong || you || question || exclaim;
    const cond = COND.test(s);
    const aboutTool = ABOUT_TOOL.test(s) && !polite && !modal && !letk;
    const found: { term: string; cls: Cls }[] = [];

    words.forEach((w0, i) => {
      // „double check“, „sanity check“ – dvě slova = jeden tvar
      const w = w0;
      const e = lookup(w);
      if (!e) return;
      const prev = words[i - 1] ?? "";
      const next = words[i + 1] ?? "";
      const near = [words[i - 2], prev, next, words[i + 2]].filter(Boolean) as string[];
      const descriptive = near.some((n) => DESC_NEAR.test(n));
      const atStart = clauseStart.has(w) && !headed;
      let hit = false;
      switch (e.pos) {
        case "imp":
          // „over“ bez diakritiky je i anglické slovo – český rozkaz jen v české větě (ověř si, ověř to, prosím ověř)
          if (e.form === "over" && !/^(si|to|prosim|ty|tu|ten|rozmer\w*|kot\w*|vykres\w*|model\w*|jeste|polohu|hodnot\w*)$/.test(next) && !/^(prosim|jeste|radsi)$/.test(prev)) break;
          hit = !headed || i > 0;
          break;
        case "inf":
          // infinitiv jako pokyn („Před výrobou ověřit závity.“); popis stavu („Nebylo možné ověřit…“, „MNCAD umí ověřit“) ne
          hit = atStart || anyA || (!aboutTool && !/\b(lze|nelze|nebylo|bylo|slo|neslo|podarilo|nepodarilo|umi|neumi|muze|nemuze|da|daji|zbyva|neni|mozne|chybi|nejde|selhal\w*)\b/.test(s));
          break;
        case "cond":
          hit = cond && (strong || you || question);
          break;
        case "base":
          hit = (atStart && !EN_NOUNFOLLOW.has(next)) || ((strong || you || question || exclaim) && !descriptive && !(prev === "the" || prev === "a" || prev === "an" || prev === "this" || prev === "that" || prev === "your" || prev === "my" || prev === "our") ) || (["the", "a", "an", "your", "my"].includes(prev) && strong && !descriptive);
          if (prepPurpose(words, i) && !descriptive) hit = true;
          if (e.form === "test" || e.form === "measure" || e.form === "skim") hit = hit && (atStart || polite || modal || need);
          break;
        case "ing":
          hit = (strong || prev === "for" || prev === "mind" || prepPurpose(words, i)) && !descriptive;
          break;
        case "past":
          hit = (need || polite || modal) && !aboutTool && !descriptive && (/\b(be|been|being|byt|bylo|byl|byla|byly|werden|wird|lassen|nechat|nechte|get|have it|have them)\b/.test(s) || /\b(once|after|when|nachdem|sobald|az|jakmile) (you|u|you've|youve|sie|du|budete|vy)\b/.test(s));
          break;
        case "noun":
          hit = !descriptive && (prepPurpose(words, i) || ((polite || modal || letk || need || handoff) && !aboutTool));
          if (w === "blick" || w === "eyes" || w === "sanity") hit = !descriptive && anyA;
          break;
        case "prepnoun":
          hit = prepPurpose(words, i);
          break;
        case "de": {
          // Prüfen Sie… / prüf mal / prüft bitte / bitte … durchsehen / könnten Sie … bestätigen
          const sieImp = /^(sie|du|ihr|mal|bitte|doch|noch|einmal|kurz)$/.test(next) && (atStart || i === 0 || clauseStart.has(w));
          const stemImp = atStart && !/en$/.test(w);
          hit = !descriptive && (sieImp || stemImp || ((strong || question || exclaim) && !aboutTool) || (you && !aboutTool && /en$/.test(w)));
          break;
        }
      }
      if (hit) found.push({ term: ["o", "k", "ke", "na", "for", "zur", "zum", "to", "be", "zu"].includes(prev) ? `${prev} ${w}` : w, cls: e.cls });
    });

    const sp = s.replace(/[.!?;…\s]+$/, "");
    // obrat se hledá v celé větě i v každé klauzi (oddělovací částice na konci klauze: „Schauen Sie sich das an, nicht dass…“)
    const segs = [sp, ...sp.split(/\s*,\s*/)];
    for (const [re, cls] of PHRASE_B) {
      const m = segs.map((g) => re.exec(g)).find(Boolean);
      if (!m) continue;
      const first = m[0].split(/\s+/)[0];
      const atStart = clauseStart.has(first) || s.startsWith(m[0]);
      if (atStart || anyA || /\b\w+te\b/.test(s)) found.push({ term: m[0].trim(), cls });
    }

    // posudek správnosti s žádostí a předmětem: „Dejte vědět, zda rozměry odpovídají“, „Sedí vám ta délka?“
    if (!found.length && RIGHT.test(s) && OBJ.test(s) && (letk || polite || modal || (question && (you || /\b(jestli|zda|whether|ob)\b/.test(s) || /^(sedi|odpovid|je|jsou|is|are|does|do|look|looks|passt|stimm|ist|sind)/.test(s)))) && !aboutTool) {
      const m = RIGHT.exec(s);
      if (m && !(m[0] === "dobre" && need)) found.push({ term: m[0], cls: "check" });
    }

    if (!found.length) {
      // R23: otázka na rozměr – při známém dokumentu jen u kóty „?“
      if (opts?.qRefs && (question || letk || polite) && WH.test(s) && DIMWORD.test(s) && !r23Allowed(raw, s, opts)) out.push(`R23: ${(WH.exec(s) ?? [""])[0]} ${(DIMWORD.exec(s) ?? [""])[0]}`.trim());
      continue;
    }
    // R23: potvrzení kót „?“ (jen třída potvrzení, ne kontrola)
    if (found.every((f) => f.cls === "confirm") && r23Allowed(raw, s, opts)) continue;
    out.push(...found.map((f) => f.term));
  }
  return [...new Set(out)];
}

/** kóty „?“ (K POTVRZENÍ) z řádků zdrojů kót pro askForCheck – označení aN a hodnoty */
export function qRefsOf(rows: readonly { ann: string; label: string; value?: number; src: string | null }[]): NonNullable<AskOpts["qRefs"]> {
  const q = rows.filter((r) => r.src === "estimate" || r.src === "customer");
  return {
    anns: q.map((r) => r.ann.toLowerCase()),
    values: q.flatMap((r) => [...(r.value !== undefined ? [String(r.value)] : []), ...[...r.label.matchAll(/(\d+(?:[.,]\d+)?)/g)].map((m) => m[1].replace(",", "."))]),
  };
}
