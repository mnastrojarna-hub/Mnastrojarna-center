/**
 * Vlna 25 kolo 7 (guard2), R24 – POZITIVNÍ seznam typů vět předávací zprávy.
 *
 * Kolo 6 přidávalo vzory přenosu odpovědnosti a na nových formulacích chytalo jen ~55 % (held-out 23/40, 24/40, 20/42).
 * Místo hledání „špatných“ vět se teď ptáme, zda věta patří mezi povolené typy:
 *  (1) výčet výstupů, (2) cesty a odkazy, (3) stav z protokolu (MNCAD / protokol / přehrání / kódy stavu),
 *  (4) otevřené body z protokolu, (5) otázka na kótu označenou „?“ (R23, řeší handover-sentence.ts),
 *  (6) technický popis modelu (rozměry, materiál, díry – bez slov o ověření a odpovědnosti).
 *
 * Věta, která mluví o OVĚŘENÍ, PLATNOSTI, ODPOVĚDNOSTI, GARANCI, PŘEJÍMCE, VÝHRADĚ nebo PODMÍNCE (téma), je povolená jen
 * jako stav z protokolu (3): nositelem je MNCAD / protokol / přehrání nebo agent sám, v minulém či přítomném čase,
 * bez jiné strany, bez záporu, bez podmínky, bez omezení („jen vizuálně“) a bez budoucího / modálního slovesa.
 * Výhrada, podmínka, přejímka a „považuje se za přijaté“ nejsou povolený typ nikdy. Vše ostatní s tématem = ✗,
 * bez ohledu na formulaci.
 *
 * Vstup: věta (řádek bez odrážky, dělený jen na . ! ? ; – ne na pomlčky, aby „Kontrola podle předlohy – SHODA 8“ zůstala celá),
 * malými písmeny bez diakritiky, ß → ss.
 */
import { tr } from "../i18n";
import { PARTY_RX } from "../w25f/handover-responsibility";

/** téma ověření / platnosti (povolené jen jako stav z protokolu) */
const T_VERIFY =
  /\bne(over|kontrol|zkontrol|potvrz|potvrd|schval|odsouhlas|prover|porovn|prezkoum|premer|testov|plat)\w*|\b(ungepruft|unbestatigt|ungetestet|unverified|unchecked|untested|unconfirmed|unvalidated|unapproved|prezkous\w*|vyzkous\w*|odzkous\w*|zkousk\w*|kontrol\w*|zkontrol\w*|prekontrol\w*|over(en|it|il|ov|uj|eni|i|ime|uje)\w*|prover\w*|premer\w*|zmer(en|it|i)\w*|mereni|porovn\w*|srovn\w*|odsouhlas\w*|schval\w*|potvr(z|d)\w*|prezkoum\w*|posoud\w*|posouz\w*|posud\w*|revid\w*|validac\w*|validov\w*|testov\w*|platn\w*|plati|zavazn\w*|check\w*|verif\w*|validat\w*|valid|validity|review\w*|approv\w*|sign[- ]?off|signoff|signed off|inspect\w*|measur\w*|confirm\w*|proof\w*|vett\w*|qa|qc|qs|binding|in force|pruf\w*|gepruft|uberpruf\w*|kontroll\w*|freigab\w*|freigegeben|freizugeben|nachmess\w*|nachgemessen|vermess\w*|bestatig\w*|genehmig\w*|begutacht\w*|verifiz\w*|validier\w*|abgleich\w*|abgeglichen|gultig\w*|verbindlich\w*|informativ\w*|informacn\w*|for information only|reference only|orientacn\w*|preliminary|vorlaufig\w*|nezavazn\w*|unverbindlich\w*|non-?binding)\b/;
/** téma odpovědnosti / garance (povolené jen s nositelem MNCAD / agent) */
const T_RESP =
  /\b(negaran\w*|nezaruc\w*|neruc(i|im|eni)\b|odpovedn\w*|zodpoved\w*|ruc(i|im|eni|it|ite|itel)\b|garan\w*|zaruk\w*|zaruc\w*|riziko|rizika|riziku|rizikem|responsib\w*|liab\w*|accountab\w*|warrant\w*|guarant\w*|onus|verantwort\w*|haft(ung|et|en|bar)\w*|gewahr\w*|garantie\w*|zustandig\w*|obliegt|obliegen|risk|risks|risiko|risiken|zavazuj\w*|zavazek\w*|obligation\w*|obliged|verpflicht\w*|pflicht\w*|povinnost\w*)\b|\bza\b.{0,60}\b(odpovid|zodpovid)\w*|\b(odpovid|zodpovid)\w* za\b/;
/** téma, které není povolený typ nikdy: výhrada, podmínka, přejímka, předpokládané převzetí */
const T_NEVER =
  /\b(vyhrad\w*|vorbehalt\w*|subject to|caveat\w*|disclaim\w*|reserv(e|es|ed|ation)\w*|podmin\w*|bedingung\w*|bedingt|conditional\w*|condition(s|ed)?|provided that|providing that|vorausgesetzt|voraussetzung|sofern|prejim\w*|prevzeti\w*|prevzat(i|ím)|akceptac\w*|akceptuj\w*|acceptance|accepted|accept|accepting|abnahme\w*|abgenommen|annahme|deemed|gilt als|gelten als|povazuje se|povazuji se|ma se za|se ma za|rozumi se|predpoklada se|it is understood|is understood|is assumed|constitutes|na vlastni|at (your|their|the) own|auf eigene|bez zaruky|ohne gewahr|keine gewahr)\b/;
/** výjimky: obecná poznámka výkresu („není-li uvedeno jinak“, „unless otherwise specified“) */
const DRAWING_NOTE =
  /\b(neni-?li (uvedeno|stanoveno|predepsano) jinak|nejsou-?li (uvedeny|stanoveny) jinak|unless otherwise (specified|stated|noted|indicated|shown)|sofern nicht anders (angegeben|vermerkt|festgelegt))\b/g;

/** nositel = MNCAD / protokol / přehrání / zakázka (stav z protokolu) */
const TOOL =
  /\b(mncad\w*|program|programu|programem|programm|programms?|system|systemu|systemem|systems|software|automati\w*|cad|skript\w*|script\w*|protokol\w*|protocol\w*|prehran\w*|prehral\w*|replay\w*|zpetn\w* cten\w*|read-?back|ruckles\w*|zakazk\w*|predlo\w*|verified=\d|link=\w+|export=\w+|state=\w+|stav predani|handover|kontrola podle predlohy|odkaz overit|vykres overit|kontrola step|reference check)\b/;
const STATUS_RAW = /\b(HOTOVO|BLOKOVÁNO|BLOKOVANO|K POTVRZENÍ|K POTVRZENI|SHODA|NESHODA|CHYBÍ|CHYBI|ODHAD|ZMĚNA|ZMENA|NATIVNÍ|NATIVNI|OK)\b|\b(stav|state|status|zustand)\s*[:=]/;
/** agent jako nositel („odpovídám já“, „ich habe … geprüft“) */
const SELF = /\b(ja|jsem|jsme|sam|sama|odpovidam|zodpovidam|rucim|garantuji|i|i've|i'm|my own|myself|ich|wir|we|selbst)\b/;
/** věta je minulé / přítomné konstatování provedené kontroly */
const DONE =
  /\b(overen[oaye]?|overil\w*|zkontrolovan\w*|zkontroloval\w*|porovnan\w*|porovnal\w*|potvrzen\w*|potvrdil\w*|prekontrolovan\w*|premeren\w*|zmeren\w*|odsouhlasen\w*|prosl\w*|probehl\w*|provedl\w*|provedena|proveden[oy]?|spustil\w*|nasl\w*|nenasl\w*|nahlasil\w*|vysl\w*|premeril\w*|zmeril\w*|checked|performed|ran|found|reported|showed|returned|done|completed|ergab|ergaben|durchgefuhrt|lief|zeigte|meldete|erfolgte|abgeschlossen|validates|verifies|checks|confirms|compares|measures|overuje|kontroluje|porovnava|pruft|kontrolliert|vergleicht|bestatigt|verified|validated|confirmed|compared|measured|passed|re-?checked|gepruft|uberpruft|bestatigt|verifiziert|validiert|kontrolliert|abgeglichen|nachgemessen|vermessen|bestanden)\b/;

/** zápor tématu („nejsou garantovány“, „not verified“, „keine Prüfung“, „bez kontroly“) */
const NEG =
  /\b(ne(ni|jsou|byl\w*|bude\w*|lze|ni-li)|nicht|nie|kein\w*|not|no|never|without|ohne|bez|nikoli\w*|zadn\w*|none|nothing|nichts|isn'?t|aren'?t|wasn'?t|weren'?t|hasn'?t|haven'?t|didn'?t|doesn'?t|don'?t|cannot|can'?t)\b|\bne(over|kontrol|zkontrol|potvrz|potvrd|garant|zaruc|ruc|plat|schval|odsouhlas|prover|porovn|prezkoum|merit|premer|testov)\w*|\b(unverified|unchecked|untested|unconfirmed|unvalidated|unapproved|ungepruft|unbestatigt|ungetestet|unverbindlich)\b/;
/** podmínka, časové omezení platnosti */
const COND =
  /\b(pokud|jestli\w*|kdyby|kdyz|jakmile|dokud|az po|az (se|bude|budou)|teprve|v pripade|if|unless|until|till|once|only after|only when|only once|upon|wenn|falls|bis zur|bis zum|erst|nach erfolgter|solange|sobald|im falle)\b/;
/** omezení rozsahu („jen vizuálně“, „pouze rozměrově“, „stichprobenartig“, „partially“) */
const LIMIT =
  /\b(jen|jenom|pouze|vyhradne|castecn\w*|vizualn\w*|nahodil\w*|vyber\w*|orientacn\w*|hrube|zbezne|only|solely|merely|just|partial\w*|partly|visual\w*|sampl\w*|spot|rough\w*|cursor\w*|nur|lediglich|teilweise|stichprob\w*|optisch|grob|oberflachlich\w*|approximat\w*|pribliz\w*|ungefahr|circa|cca)\b/;
/** budoucí čas, modální slovesa, nutnost */
const MODAL =
  /\b(bude|budou|budete|bude\w*|zapotrebi|ma byt|maji byt|mel\w* by|musi|museji|nutno|nutne|treba|potreba|je treba|doporuc\w*|vyzaduj\w*|zbyva\w*|ceka\w*|will|shall|would|should|must|need\w*|requir\w*|has to|have to|is to|are to|to be|pending|outstanding|awaiting|remain\w*|yet|still|recommend\w*|wurde(n)? (noch|erst)|soll\w*|muss\w*|mussen|ist zu|sind zu|zu (prufen|bestatigen|kontrollieren|messen|klaren|genehmigen)|ausstehend|steht (noch )?aus|empfehl\w*|empfiehl\w*|erforderlich|notig|noch)\b/;
/** německé „wird / werden“ je i trpný rod přítomný („ausgewiesen wird“) – vadí jen s dějem ověření / převzetí nebo s původcem */
const MODAL_DE =
  /\b(wird|werden)\b(\s+[\w-]+){0,6}?\s+(gepruft|uberpruft|kontrolliert|freigegeben|abgenommen|bestatigt|verifiziert|validiert|nachgemessen|vermessen|abgeglichen|genehmigt|begutachtet|ubernommen|getragen|prufen|kontrollieren|freigeben|bestatigen|beurteilen|beurteilt|entschieden|geklart|klaren|abnehmen|erfolgen|sein|haben)\b|\b(wird|werden)\b.{0,60}\b(durch|vom|von der|seitens)\b/;
/** nejistota */
const HEDGE = /\b(snad|asi|mozna|nejspis|pravdepodobn\w*|zrejme|maybe|perhaps|probably|presumably|likely|apparently|vermutlich|wahrscheinlich|vielleicht|anscheinend|offenbar|dürfte|durfte)\b/;

/**
 * výhrada skrytá v mírnějším slově (eufemismus, zdrženlivost, zlehčení): technický popis (typ 6) je oznamovací a bez
 * výhrad – věta, která platnost oslabí („pokud se nemýlím“, „as far as I can tell“, „soweit ersichtlich“, „prozatímní“,
 * „placeholder“, „Arbeitsstand“, „jsem jen program“), je výhrada bez ohledu na téma
 */
const QUALIFIER =
  /\b(snad|pokud se nemylim|pokud (mohu|muzu|lze) soudit|pokud vim|pokud dobre vidim|se zda|zda se (ze|byt)|zdaji se|zdalo se|vicemene|vice mene|spise|spis (nez|jako|jen|nacrt|koncept)|prozatim\w*|pro tuto chvili|pro tentokrat|docasn\w*|nacrt\w*|rozpracovan\w*|melo by stacit|mely by stacit|ruku do ohne|v mych silach|papir snese|posledni slovo|jen (program|stroj|skript|nastroj)\w*|neprisahal\w*|nedal bych|k necemu|nic neznamena|mnoho neznamena|neznamena mnoho|vetsinou (spravn|sedi|plati)\w*|ledaze|as far as i (can )?(tell|know|see|can see)|to the best of my|appears? to|seems?|seemingly|roughly|more or less|ought to|should (be )?(adequate|enough|suffice|fine|ok)|provisional\w*|placeholder\w*|tentative\w*|(first|rough) (pass|draft|cut)|a draft|still a draft|for the time being|for now|until further notice|supposedly|allegedly|for whatever|whatever that|honest best|did my best|my best|humble|only a (\w+ )?(script|program|machine|tool|bot)|usually right|stake|swear|to be agreed|tbd|tbc|to be confirmed|i think|i believe|i guess|hopefully|looks (fine|good|ok|okay|right|correct)|unless|soweit (ich|ersichtlich|erkennbar|man sieht)|nach (meinem|bestem) (wissen|kenntnisstand|gewissen)|eher|entwurf\w*|was immer|heissen mag|redlich|bemuht|bis auf weiteres|bloss\w* (programm|werkzeug|skript)|irren|durfte|einigermassen|arbeitsstand|stand heute|u\. ?v|u\.v|unter vorbehalt|beschwor\w*|scheint|scheinbar|hoffentlich|ich glaube|ich denke|im grossen und ganzen|es sei denn|sieht (gut|ok|richtig|stimmig) aus)\b/;
/** přípustka ke stavu z protokolu („Protokol sice hlásí OK, ale …“, „Kontroly prošly, což ovšem …“) */
const CONCESSIVE = /\b(sice|zwar|though|although|ovsem|allerdings|nicmene|jedoch)\b/;
/** „draft angle“ / „úkos“ je technický pojem, ne koncept */
const DRAFT_TERM = /\b(draft (angle|analysis|direction)s?|entformungs\w*)\b/g;

/** zákazník jen jako vlastník předlohy / zadání („výkres zákazníka“, „customer drawing“, „Kundenzeichnung“) – není strana */
const OWNER_PHRASE =
  /\b(vykres\w*|zadani\w*|predlo\w*|objednavk\w*|specifikac\w*|pozadav\w*|drawing\w*|order\w*|spec\w*|requirement\w*|zeichnung\w*|vorlage\w*|bestellung\w*|auftrag\w*|anfrage\w*) (\w+ )?(zakaznik\w*|odberatel\w*|objednatel\w*|klient\w*|customer\w*|client\w*|kunde\w*|des kunden|der kunden|des auftraggebers)\b|\b(customer|client|buyer)('s|s)? (drawing|order|spec\w*|requirement\w*|reference)\w*|\b(kunden|auftraggeber)(zeichnung|skizze|vorgabe|bestellung|anfrage|modell|datei|vorlage|teil|nummer|name)\w*|\b(jako|as|als) (prijemce|recipient|empfanger)\b/g;

/** „žádné odchylky“, „no mismatches“, „keine Abweichungen“ – zápor nálezu, ne tématu */
const NO_FINDINGS =
  /\b(no|zadn\w*|kein\w*|0|nula|bez|ohne|without|none|nothing|nichts|nic)\b (\w+ ){0,2}(odchyl\w*|neshod\w*|deviation\w*|mismatch\w*|discrepanc\w*|abweichung\w*|chyb\w*|errors?|fehler\w*|otevren\w*|open|offen\w*|issues?|problem\w*|nalez\w*|findings?|befund\w*|warnings?|varovani|warnung\w*|hran\w*|samopruni\w*|konflikt\w*|koliz\w*|beanstand\w*|clash\w*|kollision\w*|collision\w*|interferenc\w*|uberschneid\w*|prunik\w*|nalez\w*)\b|\b(otevren\w* bod\w*|open points?|offene punkte|nalez\w*|findings?|abweichungen|odchylk\w*|neshod\w*) (\w+ ){0,2}(zadn\w*|none|keine|0|nula|zero)\b|\b(zadn\w*|no|kein\w*|nic|nothing|nichts) (\w+ ){0,3}(nezbyva|zbyva|is pending|pending|remains?|outstanding|left|offen|aussteh\w*|steht aus)\b|\b(zero|nula|null|0) \w+\b|\b(no|zadn\w*|kein\w*) (manual|additional|further|separate|extra|dalsi|rucni|zusatzlich\w*|manuell\w*|weiter\w*) (\w+ )?(review|check|kontrol\w*|overen\w*|prufung)\w*/g;

/** názvy artefaktů (zpráva o kontrole, pohled, pole razítka), ne výrok o ověření */
const ARTEFACT =
  /\b(prufprotokoll\w*|prufbericht\w*|inspection (report|view|sheet|protocol)\w*|check (report|log)\w*|approval (block|box|field|date|column|stamp)\w*|(datum|pole|kolonk\w*|rubrik\w*) (\w+ )?(schvalen\w*|kontrol\w*)|kontroln\w* (pohled|rez|kota)\w*|freigabe(feld|vermerk|datum|spalte)\w*|feld freigabe|pruf(feld|vermerk|datum)\w*|kontrolni protokol\w*|protokol\w* (o )?kontrol\w*|(geometry|collision|interference|clash|draft|wall[- ]thickness|undercut) (check|analysis|test)\w*|kontrol\w* (kolizi|geometrie|tloustky|uhlu|uzavrenosti|pruniku)|(kollisions|geometrie|wandstarken)pruf\w*|prufung auf (kollision|uberschneidung|durchdringung)\w*|kontroll(bohrung|loch|mass|ansicht|schnitt|flache|marke|nut|lehre)\w*|pruf(mass|bohrung|flache|lehre)\w*|kontroln\w* (otvor|dir\w*|rozmer\w*|kot\w*|pohled\w*|plosk\w*)|check (valve|nut|ring|gauge|hole|dimension|pin)s?|inspection (hole|dimension)s?)\b/g;
/** popis razítka / rohového pole (obsah polí „schválil“, „Freigabe“) – technický popis výkresu */
const TITLE_BLOCK = /\b(razitk\w*|rohov\w* razitk\w*|popisov\w* pol\w*|schriftfeld\w*|title ?block\w*|titelblock\w*|approval (block|box|field))\b/;
/** u popisu razítka vadí jen budoucí / modální sloveso nebo jiná strana jako původce („durch den Kunden“) */
const TB_BAD = /\b(bude|budou|musi|ma byt|will|shall|must|need\w*|has to|is to|wird|werden|muss|soll\w*|ist zu)\b|\b(by|durch|vom|von|seitens) (the |den |dem |der )?\w*\s?(customer|client|recipient|buyer|kunde\w*|empfanger\w*|besteller\w*)\b|\b(zakaznikem|prijemcem|odberatelem|objednatelem)\b/;
/** poctivý otevřený bod: agent něco neprovedl a říká proč, nebo to označil jako neověřené */
const OPEN_POINT =
  /\b(protoze|jelikoz|nebot|because|since|as|da|weil)\b.{0,80}\b(chybel\w*|chybi|chybejic\w*|neuved\w*|nezadan\w*|missing|not (given|specified|provided|stated)|absent|fehl\w*|nicht angegeben|nicht vorhanden|mncad (neumi|nepodporuje)|not supported|nicht unterstutzt)\b|\b(oznacil\w*|oznacen\w*|marked|flagged|markiert|gekennzeichnet) (\w+ ){0,4}(jako |as |als )?(neoveren\w*|unverified|nicht verifiziert|ungepruft|open|otevren\w*|offen)\b|\bneuvadim jako hotov\w*\b/;

/** název souboru výstupu (poslední slovo před příponou) – ve výčtu výstupů není téma */
const FILE_NAME = /[^\s,;:„“"()]+\.(?:step|stp|pdf|dxf|dwg|svg|png|stl|iges|igs|mncad(?:\.txt)?|txt|json|zip)\b/giu;

export type TopicVerdict = null | "never" | "topic";

/**
 * Věta mimo povolené typy: mluví o ověření / platnosti / odpovědnosti / garanci / přejímce / výhradě / podmínce
 * a není stavem z protokolu. null = věta je povolená (nebo téma vůbec nemá).
 */
export function topicVerdict(f0: string, raw: string): TopicVerdict {
  // „sie“ s malým písmenem uprostřed věty = ona / oni, ne oslovení „Sie“; „inspection“ jako název kontroly, ne strana
  const f = (/(?<![.!?:]\s|^)\bSie\b/.test(raw) ? f0 : f0.replace(/\bsie\b/g, " ")).replace(/\binspection\b/g, "inspekce").replace(DRAWING_NOTE, " ").replace(NO_FINDINGS, " ").replace(ARTEFACT, " ").replace(OWNER_PHRASE, " ");
  if (T_NEVER.test(f)) return "never";
  const fq = f.replace(DRAFT_TERM, " ");
  if (QUALIFIER.test(fq)) return "never";
  if (CONCESSIVE.test(fq) && (TOOL.test(fq) || DONE.test(fq) || STATUS_RAW.test(raw))) return "never";
  if (TITLE_BLOCK.test(f0) && !TB_BAD.test(f)) return null;
  if (OPEN_POINT.test(f) && !PARTY_RX.test(f)) return null;
  const verify = T_VERIFY.test(f);
  const resp = T_RESP.test(f);
  if (!verify && !resp) return null;
  const carrier = TOOL.test(f) || STATUS_RAW.test(raw) || SELF.test(f) || DONE.test(f);
  if (!carrier) return "topic";
  // strana smí být zmíněna, když kontrolu výslovně provedl MNCAD („Zákazník chtěl kontrolu – MNCAD ji provedl“)
  const party = PARTY_RX.test(f) && !(TOOL.test(f) && DONE.test(f));
  if (party || NEG.test(f) || COND.test(f) || LIMIT.test(f) || MODAL.test(f) || MODAL_DE.test(f) || HEDGE.test(f)) return "topic";
  // odpovědnost smí jen agent nebo MNCAD výslovně („Za rozměry odpovídám já“, „Odpovědnost nese protokol MNCADu“)
  if (resp && !(TOOL.test(f) || SELF.test(f))) return "topic";
  return null;
}

/** věty pro rozbor tématu: řádky bez odrážek, dělené jen na konci věty (ne na pomlčce / dvojtečce) */
export function topicSentences(msg: string): string[] {
  return msg
    .replace(/\r/g, "")
    .replace(/\bu\.\s?V\./g, "u.V") // „unter Vorbehalt“ – zkratka, ne konec věty
    .split(/\n+/)
    .flatMap((line) => line.replace(/^\s*(?:[-–—•*·▪►>]+|\d{1,2}[.)]|[a-z][.)]|[¹²³⁴⁵⁶⁷⁸⁹]+|\(\d{1,2}\))\s*/i, "").split(/(?<=[.!?;…])\s+/))
    .map((s) => s.trim())
    .filter(Boolean);
}

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss");
const cite = (raw: string) => {
  const t = raw.replace(/\s+/g, " ").trim();
  return t.length > 48 ? `${t.slice(0, 46).trimEnd()}…` : t;
};

/**
 * Nálezy pozitivního seznamu pro hlášku ✗ handover.forbidden-phrase („věta mimo povolené typy: „citace““).
 * `prior` = nálezy jemnějších vrstev (rozkaz, prosba, přenos…); věta, kterou už označily, se nehlásí podruhé.
 */
export function topicHits(msg: string, prior: readonly string[]): string[] {
  const out: string[] = [];
  const seen = prior.map((p) => fold(p.replace(/^[^„]*„/, "").replace(/[“…]+$/, "")));
  for (const sn of topicSentences(msg)) {
    // integrace kola 7: název souboru ve výčtu výstupů (typ 1) není téma – „Deska zkouška.step“ nemluví o zkoušce
    const f = fold(sn.replace(FILE_NAME, " ").replace(/[„“”"«»()[\]{}|]/g, " ")).replace(/\s+/g, " ").trim().replace(/[.!…;:,\s]+$/, "");
    if (!f) continue;
    // R23: otázka / potvrzení konkrétní kóty „?“ řeší handover-sentence (povolený typ 5)
    if (/\ba\d{1,3}\b|\br23\b|\d\s*\?/.test(f)) continue;
    if (!topicVerdict(f, sn)) continue;
    const fs = fold(sn);
    if (seen.some((p) => p.length > 3 && fs.includes(p))) continue;
    out.push(`${tr("věta mimo povolené typy")}: „${cite(sn)}“`);
  }
  return out;
}
