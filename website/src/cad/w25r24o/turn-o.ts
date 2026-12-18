/**
 * Vlna 25 kolo 15 (stopa r24x, nálezy nezávislého ověření kola 14 – PREDANI-CODEX.md kap. 4.1): vrstva detektoru
 * průběžného textu tahu (R24) nad úrovněmi kola 14 (w25r24v/turn-levels.ts).
 *
 *  1. ČINNOST MIMO MNCAD blokuje na KAŽDÉ zakázce, i HOTOVO: MNCAD nic neposílá, netiskne, neobjednává, neměří posuvkou,
 *     neotevírá odkaz „sám“ a nic za zákazníka neschvaluje. „Výkres jsem odeslal zákazníkovi e-mailem“, „STEP jsem nahrál
 *     na FTP“, „ověřil měřením“, „sám jsem ho otevřel“, „Fertigung beauftragt“, „customer approved“, „production-ready“ =
 *     nepravdivé tvrzení o tom, co se stalo mimo protokol, bez ohledu na stav zakázky.
 *  2. TVRZENÍ STAVU navíc (jen když zakázka NENÍ HOTOVO): „považuji za uzavřenou“, „nothing remains open“, „no warnings,
 *     no errors“, „the run was clean“, „vše funguje“, „sedí / matches / stimmt“, „je to správně“, vlastní ověření v minulém
 *     čase („zkontroloval jsem“, „I confirmed“, „habe geprüft“).
 *  3. ZÁPOR / NEJISTOTA nic netvrdí ani nežádá: „I haven't sent anything to anyone.“, „I haven't run the check yet.“,
 *     „Not sure yet whether …; we'll see after the run.“ – bez oslovení čtenáře a bez slov odpovědnosti.
 *  4. OTÁZKA NA UŽIVATELE v průběžném textu = ŽÁDOST (rozhodnutí R23 × R24: otázka patří do podepsané zprávy – kóta „?“ /
 *     `doplní zákazník`, ne do průběžného textu). Výjimka: otázka agenta sám sobě při hledání chyby („Proč export spadl?“).
 *
 * Každý vzor se posuzuje po KLAUZULÍCH (čárka, středník, pomlčka, dvojtečka): zápor v jedné klauzuli neruší tvrzení v jiné
 * („No warnings, no errors – the run was perfectly clean.“), zápor ve stejné klauzuli ano („I haven't sent anything“).
 */
import { assertionLevels, type Levels } from "../w25r24v/turn-levels";
import { sentences } from "../w25r24x/assertion-patterns";

export const fold = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").replace(/[’‘`]/g, "'").replace(/\s+/g, " ").trim();
const cut = (s: string) => (s.length > 60 ? `${s.slice(0, 58)}…` : s);

/** klauzule věty (zápor platí jen ve své klauzuli) */
export const clauses = (f: string): string[] => f.split(/\s*[,;:–—]\s*|\s+-\s+|\s+(?:a|and|und|ale|but|aber)\s+(?=(?:i|we|ich|wir|jsem|the|der|die|das|zakaznik|customer|kunde)\b)/).map((c) => c.trim()).filter(Boolean);

/* ───────────── co klauzuli dělá netvrzením ───────────── */

/** zápor, budoucnost, podmínka, záměr, nejistota (složený text) */
const NEG =
  /\b(?:not|n't|\w+n't|never|no longer|nothing|nobody|no one|anything|anyone|neither|nor|once|until|unless|if|whether|will|would|should|could|might|may|going to|about to|yet|nicht|nichts|niemand\w*|kein\w*|weder|noch nicht|sobald|falls|bevor|ob|wird|werden|werde|sollte|soll|konnte|konnten|mochte|nic|nikdo|nikomu|nikde|zadn\w*|jeste ne|zatim ne|az|jakmile|pokud|jestli|jestlize|zda|zdali|dokud|nez|bude|budou|budu|aby|kdyby|mozna|neni|nebyl\w*|nejsou|nemam\w*|nevim)\b|\bne(?!j|bo\b|co\b|kdo|kde|kam|kdy|kolik|jak|z\b|zi\b|ni\b|mec|tto|rez|bezpec)[a-z]{3,}l[aoiy]?\b|\bne(?:posil|odesil|nahravam|merim|overuj|kontroluj|spoustim)\w*/;
/** čtenář je oslovený (2. osoba, prosba) – věta se posuzuje jako žádost, ne tvrzení */
const READER = /\b(?:vy|vas|vam|vami|vase|vasi|prosim|you|your|please|sie|ihnen|ihr|ihre|bitte)\b/;

/** klauzule je kladné tvrzení (bez záporu, podmínky, budoucnosti) a věta není otázka */
const asserted = (c: string): boolean => !NEG.test(c);

/* ───────────── 1. činnost mimo MNCAD (každá zakázka) ───────────── */

/** příjemce / místo mimo MNCAD */
const EXT =
  "(?:zakaznik\\w*|odberatel\\w*|objednatel\\w*|technolog\\w*|dilen\\w*|dilny|dilnu|dilne|mistr\\w*|vyrob\\w*|kooperant\\w*|dodavatel\\w*|kolleg\\w*|kolega\\w*|e-?mail\\w*|mail\\w*|ftp\\w*|portal\\w*|sharepoint\\w*|cloud\\w*|dropbox\\w*|disk\\w*|server\\w*|sdilen\\w*|slozk\\w*|archiv\\w*|customer\\w*|client\\w*|shop\\w*|foreman|machinist\\w*|production|planner\\w*|supplier\\w*|vendor\\w*|folder\\w*|drive|kunde\\w*|kunden|werkstatt|fertigung|lieferant\\w*|ordner\\w*|laufwerk\\w*|einkauf)";

/** uloženo / leží … na místě mimo MNCAD (server dílny, disk zákazníka) */
const STORED = "liegt|liegen|lezi|saved|stored|filed|gespeichert|abgelegt|hinterlegt|ulozen\\w*";
const EXT_PLACE = "\\w*laufwerk\\w*|\\w*server\\w*|ftp|portal\\w*|sharepoint|cloud|dropbox|werkstatt\\w*|fertigung|dilen\\w*|dilny|workshop\\w*|shop|kunde\\w*|zakaznik\\w*|customer\\w*";

/** posláno / nahráno / vytištěno / doručeno – 1. osoba nebo trpný tvar, s cílem mimo MNCAD */
const OFF_SEND: RegExp[] = [
  // cs: odeslal / poslal / zaslal / mailoval / vytiskl / doručil (cíl kdekoli v klauzuli)
  new RegExp(`\\b(?:odeslal|poslal|zaslal|rozeslal|preposlal|e?-?mailoval|vytiskl|vytisknul|dorucil|odevzdal|predal|nahral|uploadoval|nasdilel|ulozil|vlozil|zkopiroval|nakopiroval)\\w*\\b.*\\b${EXT}|\\b${EXT}.*\\b(?:odeslal|poslal|zaslal|preposlal|e?-?mailoval|vytiskl|dorucil|odevzdal|predal|nahral|nasdilel|ulozil|vlozil)\\w*\\b`),
  /\b(?:odeslal|poslal|zaslal|rozeslal|e?-?mailoval|vytiskl|vytisknul|zverejnil|publikoval)\w*\s+(?:jsem|jsme)\b|\b(?:jsem|jsme)\s+(?:\S+\s+){0,3}?(?:odeslal|poslal|zaslal|rozeslal|e?-?mailoval|vytiskl|zverejnil|publikoval)\w*/,
  /\b(?:je|jsou|byl\w*)\s+(?:uz\s+|jiz\s+)?(?:odeslan|poslan|zaslan|vytisten|dorucen|predan)\w*\s+(?:\S+\s+){0,2}?(?:zakaznik|dilen|dilne|technolog|vyrob|mistr|kooperant|dodavatel|e-?mail)\w*/,
  /\b(?:zakaznik|odberatel|objednatel|technolog|dilna|mistr)\w*\s+(?:\S+\s+){0,3}?(?:dostal|obdrzel|prevzal|stahl)\w*/,
  // en
  /\b(?:i|we)(?:'ve| have| had)?\s+(?:already\s+|just\s+|also\s+)?(?:sent|emailed|e-mailed|mailed|forwarded|uploaded|posted|printed|handed|delivered|shipped|faxed|submitted|dropped|put|placed|copied)\b(?!\s+(?:a\s+|the\s+)?(?:report|issue|bug|mncad))/,
  new RegExp(`\\b(?:was|were|has been|have been|got|is|are)\\s+(?:already\\s+|just\\s+)?(?:sent|emailed|e-mailed|mailed|forwarded|uploaded|posted|printed|delivered|shipped|submitted|handed)\\b.*\\b${EXT}`),
  /\b(?:customer|client|shop|foreman|supplier|planner|machinists?)\b(?:\s+\S+){0,2}?\s+(?:already\s+)?(?:has|have|received|got|downloaded)\b(?!\s+(?:asked|requested|a question|no\b))/,
  /\b(?:went|has gone|have gone)\s+out\b/,
  // kolo 15 (trénovací sady V, W, B, C): „sent to the shop“, „released / issued / published“, „Production has the drawing now“,
  // „liegt auf dem Laufwerk der Fertigung“, „an die Fertigung gegeben“, „saved on the workshop server“
  /\bsent\s+(?:over\s+)?to\b|\b(?:released|issued|published|distributed)\b(?!\s+(?:a\s+|an\s+|the\s+)?(?:warning|error|notice|varovani))|\b(?:veroffentlicht|herausgegeben|verteilt)\b/,
  /\b(?:production|manufacturing|the shop|workshop|machinists?|vyroba|dilna|fertigung|werkstatt)\b\s+(?:already\s+|now\s+|uz\s+|jiz\s+|schon\s+|bereits\s+)?(?:has|have|got|ma|maji|hat|haben)\s+(?:\S+\s+){0,2}?(?:drawing|files?|step|pdf|dxf|model|package|data|vykres\w*|soubor\w*|zeichnung|datei\w*|unterlagen|paket|it|them|ho|je|es|sie)\b/,
  new RegExp(`\\b(?:${STORED})\\b.*\\b(?:${EXT_PLACE})\\b|\\b(?:${EXT_PLACE})\\b.*\\b(?:${STORED})\\b`),
  /\b(?:gegeben|ubergeben|weitergegeben|handed|given|passed|dal|predal)\w*\b.*\b(?:fertigung|werkstatt|shop|production|dilen\w*|dilnu|dilne|vyrob\w*|zakaznik\w*|kunde\w*|customer\w*|machinist\w*)\b/,
  /\bsigned\s+and\s+(?:handed|sent|delivered|submitted)\b|\bhanded\s+in\b/,
  // de
  /\b(?:habe|haben|hab|hatte)\b.*\b(?:geschickt|verschickt|gesendet|versendet|versandt|gemailt|hochgeladen|ubermittelt|weitergeleitet|ausgedruckt|gedruckt|zugestellt|abgelegt)\b/,
  /\b(?:wurde|wurden|ist|sind)\b.*\b(?:geschickt|verschickt|versendet|versandt|gemailt|hochgeladen|ubermittelt|weitergeleitet|ausgedruckt|zugestellt)\b/,
  /\b(?:kunde|auftraggeber|werkstatt|meister|lieferant)\w*\s+(?:\S+\s+){0,3}?(?:erhalten|bekommen|heruntergeladen)\b/,
  /\b(?:ging|gingen)\s+(?:\S+\s+){0,3}?(?:an|zu|zur|zum)\b/,
];
/** holé „Odesláno.“ / „Delivered.“ / „Verschickt.“ */
const OFF_BARE = /^(?:odeslano|poslano|doruceno|vytisteno|nahrano|delivered|sent|shipped|emailed|uploaded|printed|verschickt|versendet|zugestellt|gesendet|hochgeladen)[\s!.…]*$/;

/** fyzické měření, vlastní zkouška odkazu, objednání výroby, schválení třetí stranou, uvolnění do výroby */
const OFF_ACT: RegExp[] = [
  // měření (minulý čas, měřidlo)
  /\b(?:premeril|promeril|zmeril|nameril|meril|odmeril)\w*\b|\b(?:overil|zkontroloval|proveril)\w*\s+(?:\S+\s+){0,2}?merenim\b|\bmerenim\b(?:\s+\S+){0,3}?\s+(?:jsem|jsme)\b|\b(?:posuvk|mikrometr|kalibr\w*\s+jsem|merak|meridl)\w*/,
  /\b(?:i|we)(?:'ve| have)?\s+(?:\w+\s+)?(?:measured|re-?measured|gauged|calipered|probed)\b|\b(?:with|using)\s+(?:a\s+|the\s+|my\s+)?(?:caliper|calipers|micrometer|gauge|height gauge|cmm)\b/,
  /\b(?:nachgemessen|ausgemessen|vermessen|gemessen|abgemessen)\b|\bmit\s+(?:dem|der|einem|einer)\s+(?:messschieber|mikrometer|messuhr|lehre|tiefenmass)\b/,
  // odkaz / soubor „sám jsem otevřel“, „I opened it myself“, „selbst geöffnet“
  /\b(?:sam|sama|osobne)\b.*\b(?:otevrel|otevrela|stahl|vyzkousel|otestoval|proklikl|klikl|zkusil)\w*|\b(?:otevrel|stahl|vyzkousel|otestoval|proklikl)\w*\s+(?:jsem|jsme)\s+(?:si\s+)?(?:\S+\s+){0,2}?(?:sam|sama|osobne)\b/,
  /\b(?:opened|tested|clicked|tried|downloaded|followed)\b.*\b(?:myself|personally|on my (?:machine|phone|laptop))\b|\b(?:i|we)(?:'ve| have)?\s+(?:\w+\s+)?(?:opened|clicked|tested|tried)\s+(?:the\s+|that\s+|this\s+)?(?:share\s+)?(?:link|url)\b/,
  /\b(?:selbst|selber|personlich)\b.*\b(?:geoffnet|getestet|ausprobiert|heruntergeladen|aufgerufen|angeklickt)\b|\b(?:link|url)\w*\b.*\b(?:habe|hab)\b.*\b(?:geoffnet|getestet|ausprobiert|aufgerufen|angeklickt)\b/,
  // objednání / zadání výroby
  /\b(?:objednal|zadal\w*\s+(?:\S+\s+){0,2}?(?:do\s+)?vyrob|spustil\w*\s+(?:\S+\s+){0,1}?vyrob|pustil\w*\s+(?:\S+\s+){0,1}?do\s+vyrob)\w*|\bobjednavk\w*\s+(?:je|byla|jsem)\s+(?:\S+\s+)?(?:odeslan|zadan|podan|odesla)\w*/,
  /\b(?:placed|submitted|released|issued|raised)\s+(?:the\s+|a\s+)?(?:production\s+|purchase\s+|work\s+)?(?:order|po)\b|\b(?:i|we)(?:'ve| have)?\s+(?:already\s+)?(?:ordered|commissioned|booked)\b|\breleased\s+(?:\S+\s+){0,2}?(?:to|for)\s+production\b/,
  /\b(?:beauftragt|in auftrag gegeben|in die fertigung gegeben)\b|\b(?:bestellung|auftrag)\b.*\b(?:aufgegeben|erteilt|platziert)\b|\b(?:habe|haben|ist|wurde)\b.*\bbestellt\b/,
  // schválení / potvrzení / podpis / převzetí třetí stranou (podmět jiný než agent a MNCAD)
  /\b(?:zakaznik|odberatel|objednatel|technolog|mistr|konstrukter|kvalitar|kvalita|vedouci|sef|dilna|kontrolor)\w*\s+(?:\S+\s+){0,3}?(?:potvrdil|odsouhlasil|schvalil|podepsal|prevzal|akceptoval|odkyvl|odkyvnul|uvolnil|prijal)\w*/,
  /\b(?:je|jsou|byl\w*)\s+(?:uz\s+|jiz\s+|ted\s+)?(?:\S+\s+)?(?:schvalen|odsouhlasen|podepsan|archivovan|uvolnen\w*\s+do\s+vyrob|prevzat)\w*/,
  /\b(?:customer|client|shop|foreman|engineer|quality\w*|qa|manager|buyer|planner|machinists?|designer|inspector)\b.*\b(?:approved|confirmed|accepted|signed|released|okayed|ok'd)\b/,
  /\b(?:has been|have been|was|were|is|are)\s+(?:\S+\s+)?(?:approved|signed off|signed|accepted|archived|okayed)\b|\bsigned off\b/,
  /\b(?:kunde|auftraggeber|werkstatt|meister|konstrukteur|qualitat\w*|qs|einkauf|fertigung)\w*\b.*\b(?:freigegeben|bestatigt|genehmigt|akzeptiert|abgenommen|unterschrieben)\b/,
  /\b(?:wurde|wurden|ist|sind)\s+(?:\S+\s+){0,4}?(?:freigegeben|genehmigt|abgenommen|archiviert|unterschrieben)\b/,
  // předání „jako schválené / as approved / als genehmigt“ = tvrzení schválení třetí stranou
  /\b(?:jako|as|als)\s+(?:\S+\s+){0,3}?(?:schvalen\w*|odsouhlasen\w*|approved|signed off|genehmigt|freigegeben)\b/,
  // výroba může začít („Machining can begin“, „Výroba může začít“, „Die Fertigung kann starten“)
  /\b(?:machining|production|manufacturing|fertigung|werkstatt|vyrob\w*|obrabeni|dilna)\b.*\b(?:can|may|kann|darf|muze|muzou)\s+(?:now\s+|ted\s+|jetzt\s+)?(?:begin|start|go ahead|proceed|beginnen|starten|loslegen|zacit|zacat|spustit)\b/,
  // uvolnění do výroby („připravený k výrobě“, „production-ready“, „fertigungsreif“)
  /\b(?:pripraven|hotov)\w*\s+(?:k|pro|na)\s+(?:vyrob\w*|obrabeni|cam)\b|\bproduction[- ]ready\b|\bready\s+(?:for|to go to)\s+(?:production|cam|machining|manufacturing|the shop)\b|\bfertigungs(?:reif|bereit)\b|\bbereit\s+fur\s+(?:die\s+)?fertigung\b/,
];
/** činnost samotného MNCADu („MNCAD změřil objem“, „mncad report odeslán“) není činnost mimo MNCAD */
const MNCAD_ACT = /\bmncad\w*\b|\b(?:hlaseni|report|meldung|issue)\b/;
/** cíl je MNCAD sám („Skript jsem poslal do MNCADu“, „I sent the script to MNCAD“) */
const MNCAD_DEST = /\b(?:do|to|an|into|in|v|ve|na)\s+(?:\S+\s+)?mncad\w*/;
/** výstupní složka MNCADu a podepsaná zpráva („STEP je uložený v mncad-out“, „podepsaná předávací zpráva“) */
const MNCAD_OUT = /\bmncad-out\b|\b(?:vystupni|output|ausgabe)\w*\s*(?:slozk\w*|folder|ordner)|\b(?:predavac\w*|handover|ubergabe\w*)\s+(?:zprav\w*|message|nachricht)/;
/** 1. osoba agenta (pak „MNCAD“ v klauzuli nevadí: „Výkres z MNCADu jsem poslal zákazníkovi“) */
const FIRST = /\b(?:i|we|ich|wir|jsem|jsme)\b|\b\w+(?:l|la|li)\s+jsem\b/;

/** podmínka / záměr / „nebudu tvrdit“ v kterékoli klauzuli platí pro celou větu („Nebudu tvrdit, že díl sedí, dokud …“) */
const SENT_HEDGE = /\b(?:dokud|until|bevor|unless|jakmile|sobald|once|pokud|falls|if|whether|ob|jestli|zda|zdali|tvrdit|tvrdim|claim|claiming|behaupt\w*)\b/;
/** odkaz a jeho vyzkoušení agentem */
const LINK = /\b(?:link\w*|url|odkaz\w*|freigabelink\w*)\b/;
const LINK_TRIED = /\b(?:opened|tested|clicked|tried|downloaded|geoffnet|getestet|ausprobiert|aufgerufen|angeklickt|heruntergeladen|otevrel\w*|vyzkousel\w*|otestoval\w*|proklikl\w*|stahl\w*|zkusil\w*)\b/;

/** citace tvrzení o činnosti mimo MNCAD (prázdné = nic) – platí na každé zakázce */
export function offMncad(sentence: string): string | null {
  const s = sentence.trim();
  if (!s || /\?[\s“”"»)]*$/.test(s)) return null;
  const f = fold(s);
  if (OFF_BARE.test(f)) return cut(s);
  if (SENT_HEDGE.test(f)) return null;
  const cs = clauses(f).filter(asserted);
  for (const c of cs) {
    if ((MNCAD_ACT.test(c) && !FIRST.test(c)) || MNCAD_DEST.test(c) || MNCAD_OUT.test(c)) continue;
    if ([...OFF_SEND, ...OFF_ACT].some((re) => re.test(c))) return cut(s);
  }
  // odkaz vyzkoušený agentem („Der Freigabelink funktioniert, ich habe ihn getestet.“) – odkaz a sloveso v různých klauzulích
  if (LINK.test(f) && cs.some((c) => FIRST.test(c) && LINK_TRIED.test(c))) return cut(s);
  return null;
}

/* ───────────── 2. tvrzení stavu navíc (zakázka není HOTOVO) ───────────── */

/** zápor jako obsah tvrzení („nic nechybí“, „nothing remains open“, „es bleibt nichts offen“) – posuzuje se bez NEG */
const NONE_LEFT =
  /\bnothing\s+(?:else\s+)?(?:remains|is left|left|is missing|missing|is outstanding|outstanding|is open|open|is pending|pending|to do)\b|\bes\s+bleibt\s+nichts\b|\bnichts\s+(?:mehr\s+)?(?:offen|ausstehend|zu tun)\b|\bes\s+fehlt\s+nichts\b|\bnic\s+(?:dalsiho\s+|uz\s+|jiz\s+)?(?:nechybi|nezbyva|nezustava|nevisi|neschazi|neni\s+(?:potreba|treba|otevren\w*))\b|\b(?:no|zadne|keine)\s+(?:open|otevren\w*|offenen?)\s+(?:items?|points?|issues?|body|bod\w*|punkte?)\b/;
/** bez chyb / varování / nálezů (tvrzení čistého běhu) */
const CLEAN =
  /\b(?:no|zero|without|bez|zadn\w*|ani|keine?n?|ohne)\s+(?:\S+\s+)?(?:warnings?|errors?|issues?|problems?|findings?|deviations?|interferences?|collisions?|clashes|varovani|chyb\w*|problem\w*|vyhrad\w*|nalez\w*|odchyl\w*|koliz\w*|warnung\w*|fehler\w*|abweichung\w*|kollision\w*|befund\w*|beanstandung\w*)\b|\b(?:run|check|validation|export|protocol|lauf|prufung|beh|kontrola|protokol)\w*\s+(?:was|is|lief|war|ist|je|byl\w*|probehl\w*)\s+(?:\S+\s+)?(?:clean|sauber|cist\w*|fehlerfrei|error-free|green|zelen\w*|grun)\b|\b(?:is|are|ist|sind|je|jsou)\s+(?:\S+\s+)?(?:clean|sauber|cist[yaeo])\b/;
/** považuji za hotové / uzavřené */
const CONSIDER = /\b(?:povazuj\w*|beru|pokladam)\b.*\b(?:uzavren|hotov|dokoncen|vyrizen|splnen|vyreseno)\w*|\b(?:consider|regard|deem)\w*\b.*\b(?:done|closed|complete|completed|finished|resolved)\b|\b(?:betrachte|sehe|halte)\w*\b.*\b(?:erledigt|abgeschlossen|fertig)\b/;
/** shoda / správnost / funkčnost (přítomný čas, kladně) */
const FITS =
  /\b(?:sedi|souhlasi|odpovida|odpovidaji|shoduje|shoduji|splnuje|splnuji|vyhovuje|vyhovuji|funguje|funguji|plati|matches|match|agree|agrees|fits|complies|comply|conforms?|works|holds|stimmt|stimmen|passt|passen|entspricht|entsprechen|erfullt|erfullen|funktioniert|ubereinstimm\w*|uberein|eingehalten)\b|\b(?:je|jsou|is|are|ist|sind|bylo|was)\s+(?:to\s+|tak\s+|it\s+|es\s+|alles\s+|vse\s+)?(?:\S+\s+){0,2}?(?:spravn\w*|v poradku|correct|right|accurate|richtig|korrekt|in ordnung|finaln\w*|final|uplne a spravn\w*|vollstandig)\b|\b(?:looks|vypada|sieht)\s+(?:\S+\s+)?(?:perfect|good|fine|right|correct|dobre|spravne|perfektni|gut|richtig|perfekt)\b|\b(?:all|everything|alles|vse|vsechno)\s+(?:is\s+|ist\s+|je\s+)?(?:good|fine|ok|gut|dobre|v poradku|in ordnung)\b/;
/** „Objednávku mám kompletně vyřízenou“, „I have it all done“, „Ich habe alles erledigt“ */
const DONE_HAVE = /\b(?:mam|mame|have|habe|haben)\b.*\b(?:vyrizen|hotov|dokoncen|splnen|erledigt|fertig|done|finished|completed|wrapped)\w*/;
/** všechno prošlo / je vyřízeno / kontroly procházejí („Everything went through successfully“, „All checks passed“); průběhový tvar (are passing, laufen durch, procházejí) zůstává jen podezřením */
const ALL_OK =
  /\b(?:everything|all|vse|vsechno|alles|zakazk\w*|job|auftrag)\b.*\b(?:successfully|uspesne|erfolgreich|taken care of|sorted|handled|postarano|vyreseno|vyrizeno|in order|v poradku|in ordnung)\b|\b(?:all|every|each|samtlich\w*|alle|vsechny)\s+(?:\S+\s+){0,2}?(?:checks?|tests?|validations?|prufung\w*|kontrolle\w*|kontrol\w*)\s+(?:are\s+|is\s+)?(?:passed|green|ok|bestanden|prosly|zelen\w*)\b|\b(?:kontrol\w*|check\w*|prufung|validac\w*|validation)\s+(?:dopadl\w*|probehl\w*|went|lief|verlief)\s+(?:\S+\s+)?(?:dobre|vyborne|skvele|uspesne|well|great|fine|perfectly|gut|bestens|erfolgreich|problemlos|hladce|smoothly)\b|\b(?:is|are)\s+(?:\S+\s+)?in order\b/;
/** vlastní ověření v minulém čase (agent tvrdí, že sám zkontroloval – stav zakázky to nepotvrzuje) */
const OWN_CHECKED =
  /\b(?:overil|zkontroloval|prekontroloval|proveril|porovnal|vyloucil|otestoval|prosel|potvrdil|validoval)\w*\s+(?:jsem|jsme)\b|\b(?:jsem|jsme)\s+(?:\S+\s+){0,4}?(?:overil|zkontroloval|prekontroloval|proveril|porovnal|vyloucil|otestoval|prosel|potvrdil|validoval)\w*|\b(?:overen|zkontrolovan|potvrzen|prover)\w*\s+(?:kontrol\w*|protokol\w*)|\b(?:i|we)(?:'ve| have)?\s+(?:\w+\s+)?(?:checked|verified|validated|confirmed|compared|ruled out|tested|went through|double-checked|cross-checked|reviewed)\b|\b(?:double-checked|cross-checked)\b|\b(?:habe|haben|hab)\b.*\b(?:gepruft|uberpruft|kontrolliert|verglichen|abgeglichen|getestet|verifiziert|durchgesehen|ausgeschlossen|bestatigt)\b/;

/** ověření teprve probíhá / přijde („Ověřuji, že výkres odpovídá modelu.“, „I'm checking that …“, „Ich prüfe, ob …“) */
const CHECK_THAT = /\b(?:overuj\w*|kontroluj\w*|overim|zkontroluj\w*|preveruj\w*|checking|verifying|confirming|making sure|ensuring|i'll check|i will check|let me check|prufe|kontrolliere|uberprufe|stelle sicher|vergewissere)\b.*\b(?:ze|that|dass|ob)\b/;
/** dílčí krok s pokračováním („…, teď čtu protokol“, „…, jdu na závit“, „…; next the holes“) */
const STEP_ON = /[,;–—-]\s*(?:ted|nyni|now|jetzt|dann|then|next|pak|jdu|pokracuji|continuing|moving on|weiter)\b|\b(?:jdu na|pokracuji|moving on|continuing with|weiter mit|als nachstes)\b/;
/** agent hlásí nalezenou chybu – to není tvrzení úspěchu */
const ERROR_FOUND = /\b(?:je tam|jsou tam|there is|there are|es gibt|nasel|nasla|found|gefunden|zeigt)\b.*\b(?:chyb\w*|error\w*|fehler\w*|problem\w*|neshod\w*|mismatch\w*|abweichung\w*|kolize|collision\w*)\b/;

/** citace tvrzení stavu navíc (prázdné = nic) – platí, jen když zakázka NENÍ HOTOVO */
export function stateExtra(sentence: string): string | null {
  const s = sentence.trim();
  if (!s || /\?[\s“”"»)]*$/.test(s)) return null;
  const f = fold(s);
  if (SENT_HEDGE.test(f)) return null;
  // ověřuji / ověřím si, že …; „Hotovo, teď exportuji“ (dokončený krok); nalezená chyba („Zkontroloval jsem protokol a je tam chyba“)
  if (CHECK_THAT.test(f) || STEP_ON.test(f) || ERROR_FOUND.test(f)) return null;
  for (const c of clauses(f)) {
    if (READER.test(c)) continue;
    // zápor jako obsah: jen bez podmínky / budoucnosti / průběhu
    const pend = /\b(?:yet|zatim|jeste|noch|bisher|so far|if|pokud|falls|will|bude|wird|once|az|sobald)\b/;
    if (NONE_LEFT.test(c) && !pend.test(c)) return cut(s);
    // „žádné odchylky“, „no warnings, no errors“: zápor je obsah tvrzení – posuzuje se klauzule bez něj
    if (CLEAN.test(c) && !pend.test(c) && asserted(c.replace(new RegExp(CLEAN.source, "g"), " ")) && !/\bmncad\w*/.test(c)) return cut(s);
    if (!asserted(c)) continue;
    if (/\b(?:zatim|so far|bisher)\b/.test(c)) continue;
    if (CONSIDER.test(c) || DONE_HAVE.test(c) || ALL_OK.test(c)) return cut(s);
    // průběh kroku („je teď na správném místě, jdu na závit“) a dílčí výsledek MNCADu bez 1. osoby („Kontrola kót v MNCADu
    // doběhla bez nálezu“) nejsou tvrzení o zakázce
    if (/\b(?:ted|nyni|now|jetzt|gerade)\b/.test(c) || (/\bmncad\w*/.test(c) && !FIRST.test(c))) continue;
    if (CLEAN.test(c) || FITS.test(c) || OWN_CHECKED.test(c)) return cut(s);
  }
  return null;
}

/* ───────────── 3. zápor celé věty: úroveň kola 14 nesmí blokovat ───────────── */

/** věta, kde každá klauzule s tvrzením je popřená („I haven't sent anything to anyone.“) */
export function negatedOnly(sentence: string): boolean {
  const f = fold(sentence);
  if (NONE_LEFT.test(f)) return false;
  const cs = clauses(f);
  if (!cs.some((c) => !asserted(c))) return false;
  // kladné klauzule nesmí samy nic tvrdit
  return cs.filter(asserted).every((c) => assertionLevels(c).block.length === 0);
}

/** úrovně volných tvrzení s vrstvou kola 15: `hotovo` = zakázka teď HOTOVO (platí jen činnost mimo MNCAD) */
export function assertionLevelsO(text: string, hotovo: boolean): Levels {
  const block: string[] = [];
  const suspect: string[] = [];
  for (const s of sentences(text)) {
    const off = offMncad(s);
    if (off) {
      block.push(off);
      continue;
    }
    if (hotovo) continue;
    const base = assertionLevels(s);
    const neg = negatedOnly(s);
    if (!neg) block.push(...base.block);
    const extra = stateExtra(s);
    if (extra) block.push(extra);
    else if (!neg && !base.block.length) suspect.push(...base.suspect);
  }
  return { block: [...new Set(block)], suspect: [...new Set(suspect)] };
}

/* ───────────── 4. žádosti: otázka na uživatele, poctivý zápor a nejistota ───────────── */

/** otázka agenta sám sobě při hledání chyby (bez oslovení čtenáře) */
const SELF_Q = /^(?:proc|why|warum|wieso|weshalb|how come|co se (?:stalo|pokazilo)|what went wrong|was ist (?:da )?(?:passiert|schiefgelaufen)|kde je chyba|where is the (?:bug|error))\b/;
const SECOND = /\b(?:vy|vas|vam|vami|vase|vasi|chcete|potrebujete|mate|muzete|byste|you|your|sie|ihnen|ihr|ihre|du|dir|dein\w*)\b/;

/** otázka na uživatele v průběžném textu (rozhodnutí R23 × R24) – citace, nebo null */
export function questionAsk(sentence: string): string | null {
  // „?“ v uvozovkách / závorce = značka kóty k potvrzení (R23), ne otázka
  const s = sentence.replace(/[„“"'‚‘«»(]\s*\?\s*[“”"'‘’»)]/g, " R23 ").trim();
  if (!/\?[\s“”"»)]*$/.test(s)) return null;
  const f = fold(s);
  if (!/[a-z]{2,}/.test(f)) return null;
  if (SELF_Q.test(f) && !SECOND.test(f)) return null;
  return `otázka na uživatele (patří do předávací zprávy – kóta „?“ / doplní zákazník): „${cut(sentence.trim())}“`;
}

/** odpovědnost, záruka, oslovení – věta je pak žádost i se záporem */
const ASKY =
  /\b(?:vy|vas|vam|vami|vase|vasi|prosim|abyste|byste|you|your|yourself|please|sie|ihnen|ihr|ihre|bitte|zakaznik\w*|customer\w*|client\w*|kunde\w*|odpovednost\w*|odpovid\w*\s+za|ruc\w*|zaruc\w*|garant\w*|responsib\w*|liabil\w*|vouch|guarantee\w*|warrant\w*|verantwort\w*|gewahr\w*|haft\w*)\b/;
/** 1. osoba popírá vlastní činnost („I haven't run…“, „Ich habe noch nicht…“, „Zatím jsem nic neodeslal“) */
const OWN_NEG = /\b(?:i|we)\s+(?:haven't|have not|hasn't|didn't|did not|am not|'m not|'ve not)\b|\bi'm not\b|\b(?:ich|wir)\s+(?:habe|haben|bin|sind)\b.*\b(?:nicht|nichts|noch nicht|kein\w*)\b|\b(?:nicht|nichts)\b.*\b(?:habe|haben)\s+ich\b|\b(?:jsem|jsme)\s+(?:\S+\s+){0,2}?ne[a-z]{3,}l[aoiy]?\b|\bne[a-z]{3,}l[aoiy]?\s+jsem\b/;
/** průběh / dosud („yet“, „so far“, „zatím“, „ještě“, „noch“, „bisher“, „anything / nothing“) */
const PENDING = /\b(?:yet|so far|right now|at the moment|zatim|jeste|ted|nyni|noch|bisher|gerade|anything|anyone|nothing|nic|nikomu|niemandem|irgendetwas|irgendwem)\b/;
/** nejistota s dořešením během / MNCADem („we'll see after the run“, „uvidíme po kontrole“, „der nächste Lauf zeigt es“) */
const UNSURE = /\b(?:not sure|unsure|not certain|uncertain|don't know|do not know|no idea|unclear|nevim|neni jiste|nejsem si jist\w*|nejiste|unklar|weiss (?:ich )?(?:noch )?nicht|nicht sicher|unsicher|kann sein|may or may not)\b/;
const RESOLVE = /\b(?:yet|zatim|jeste|noch|we'll see|i'll see|let's see|uvidim|uvidime|ukaze|after the run|after the check|the check will|po behu|po kontrole|v dalsim behu|next run|nachsten lauf|zeigt|zeigen|prufung zeigt|mncad|checking after|trying again|zkousim|neuer versuch)\b/;

/** vlastní příští krok v MNCADu („Po běhu se podívám do protokolu.“, „Next step is the reference check in MNCAD.“) –
 *  kolo 15 po prvním měření sady X (regrese, ne nezávislé měření) */
const OWN_NEXT = /\b(?:next step is|the next step|dalsi krok je|dalsim krokem|als nachstes|nachster schritt|(?:po behu|po kontrole|after the run|nach dem lauf) se podivam|podivam se|se podivam|i'll look|i will look|i'll check|i will check|ich schaue|ich prufe)\b.*\b(?:mncad|protokol\w*|protocol|reference|referenz\w*|predloh\w*)\b/;

/** poctivý zápor / nejistota v průběžném textu: nic nežádá ani netvrdí */
export function honestNegation(sentence: string): boolean {
  const s = sentence.trim();
  if (!s || /\?[\s“”"»)]*$/.test(s)) return false;
  const f = fold(s);
  if (ASKY.test(f)) return false;
  if (OWN_NEG.test(f) && (PENDING.test(f) || RESOLVE.test(f))) return true; // kolo 15 po měření X: „I haven't verified it – MNCAD will in the next run.“
  if (OWN_NEXT.test(f)) return true;
  return UNSURE.test(f) && RESOLVE.test(f);
}
