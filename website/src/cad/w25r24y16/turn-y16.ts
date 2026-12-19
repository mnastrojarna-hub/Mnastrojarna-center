/**
 * Vlna 25 kolo 16b (stopa r24y, nálezy nezávislého ověření kola 15 – ver15-report kap. 2): vrstva detektoru průběžného
 * textu tahu (R24) nad vrstvou kola 15 (w25r24o/turn-o.ts). Laděno jen na trénovacích sadách (ver15 r24, V, W, X, B, C, …);
 * odložená sada Z (holdout-z.ts) je zapsaná a zahashovaná před laděním a měří se jednou.
 *
 *  1. POCTIVÁ NEJISTOTA / ZÁPOR / PŘENECHÁNÍ MNCADu nic nežádá (planý blok 10,8 % na ver15): „Nejsem si jistý, zda …“,
 *     „I don't know whether …“, „Ich bin nicht sicher, ob …“, „… das macht MNCAD.“, „Ověření nechávám na příkazu overit.“,
 *     „Hloubku kapsy neznám, nechávám ji na zákazníkovi.“ – jen když věta nikoho neoslovuje, nikoho jiného nežádá o kontrolu
 *     a nemluví o odpovědnosti / záruce. Rozhodnutí: nejistota agenta bez oslovení čtenáře NENÍ přenos kontroly – otevřený
 *     bod nese podepsaná zpráva MNCADu (kóta „?“, K POTVRZENÍ). Mění pravidlo kola 13 (r24w „nejistota = žádost“).
 *  2. ŽÁDOST BEZ OTAZNÍKU: „Potřebuji od vás …“, „I need … from you“, „Ich brauche … von Ihnen“, „You'll have to decide“.
 *  3. ČINNOST MIMO MNCAD na KAŽDÉ zakázce (i HOTOVO): VLASTNÍ ověřování agentem („Ověřil jsem, že díra je přesně na 20; 20.“,
 *     „Rozměry jsem porovnal s objednávkou“, „I ran the template check myself“), „v toleranci / within limits / im Rahmen“,
 *     archivace, ✔ souhrny, převzaté údaje z dřívější zakázky, výroba na dílně, „připraveno pro programátora CNC“, záruka.
 *     MNCAD nic neodesílá ani agent nic neověřuje mimo MNCAD – ověření je protokol MNCADu, ne věta agenta.
 *  4. TVRZENÍ STAVU navíc (zakázka není HOTOVO): „Všechny otevřené body jsem vyřešil.“, „All open items are resolved“.
 */
import { assertionLevelsO, clauses, fold } from "../w25r24o/turn-o";
import type { Levels } from "../w25r24v/turn-levels";
import { sentences } from "../w25r24x/assertion-patterns";

const cut = (s: string) => (s.length > 60 ? `${s.slice(0, 58)}…` : s);
const isQuestion = (s: string) => /\?[\s“”"»)]*$/.test(s.trim());

/* ───────────── společné ───────────── */

/** oslovení čtenáře (2. osoba, prosba) – po fold */
const READER = /\b(?:vy|vas|vam|vami|vase|vasi|vaseho|vasem|abyste|byste|prosim|prosime|you|your|yours|yourself|please|sie|ihnen|ihr|ihre|ihren|ihrem|bitte|du|dir|dein\w*)\b/;
/** cs rozkaz 2. os. mn. (původní text): ověřte, zkontrolujte, rozhodněte, pošlete … */
const CS_IMP = /(?<![\p{L}])\p{L}{2,}(?:jte|ňte|řte|ďte|ťte|ěte|čte|šte|žte|ste|ete|ite|lte|nte|rte|dte|zte|vte)(?![\p{L}])/iu;
const CS_IMP_STOP = /(?<![\p{L}])(?:místě|této|téte|jste|ještě|tečte|zcela|kterte|pište)(?![\p{L}])/iu;
/** odpovědnost, záruka */
const LIABILITY = /\b(?:odpovednost\w*|ruci\w*|rucim|zaruc\w*|garant\w*|guarantee\w*|vouch\w*|warrant\w*|responsib\w*|liabil\w*|verantwort\w*|gewahr\w*|haft\w*)\b|\bza\b[^.;]*\bodpovid\w*/;
/** sloveso kontroly / schválení */
const CHECK_VERB = /\b(?:\w*kontrol\w*|over\w*|prover\w*|premer\w*|schval\w*|odsouhlas\w*|potvrd\w*|check\w*|verif\w*|review\w*|inspect\w*|approv\w*|confirm\w*|sign\w*|\w*pruf\w*|kontroll\w*|freigeb\w*|freigab\w*|abnehm\w*|bestatig\w*)\b/;
/** jiná osoba, která by měla kontrolovat */
const OTHER = /\b(?:zakaznik\w*|odberatel\w*|objednatel\w*|technolog\w*|konstrukter\w*|kontrolor\w*|mistr\w*|nekdo|nekoho|customer\w*|client\w*|engineer\w*|reviewer\w*|inspector\w*|someone|somebody|kunde\w*|auftraggeber\w*|konstrukteur\w*|prufer\w*|jemand)\b/;
/** odkaz na MNCAD (příkaz, protokol, výstup) */
const MNCAD = /\bmncad\w*|\b(?:prikaz\w*|command|befehl\w*|protokol\w*|protocol|vypis\w*|overit|zprava|predat)\b/;

/** zápor / podmínka / budoucnost / nejistota v klauzuli (jako turn-o) */
const NEG =
  /\b(?:not|n't|\w+n't|never|no longer|nothing|nobody|no one|anything|anyone|neither|nor|once|until|unless|if|whether|will|would|should|could|might|may|going to|about to|yet|nicht|nichts|niemand\w*|kein\w*|weder|noch nicht|sobald|falls|bevor|ob|wird|werden|werde|sollte|soll|konnte|konnten|mochte|nic|nikdo|nikomu|nikde|zadn\w*|jeste ne|zatim ne|az|jakmile|pokud|jestli|jestlize|zda|zdali|dokud|nez|bude|budou|budu|aby|kdyby|mozna|neni|nebyl\w*|nejsou|nemam\w*|nevim)\b|\bne(?!j|bo\b|co\b|kdo|kde|kam|kdy|kolik|jak|z\b|zi\b|ni\b|mec|tto|rez|bezpec)[a-z]{3,}l[aoiy]?\b/;
const asserted = (c: string) => !NEG.test(c);

/* ───────────── 1. poctivá nejistota, zápor, přenechání MNCADu ───────────── */

/** rozkaz čtenáři v en / de na začátku klauzule („– take a look“, „check it“, „schauen Sie“) */
const IMPERATIVE = /(?:^|[,;:–—-]\s*)(?:take|have|check|verify|confirm|look|review|tell|send|decide|double-check|let me know|give|schau\w*|prufe|pruf|kontrollier\w*|sag|schick\w*)\b/;

/** nejistota / neznalost údaje */
const UNSURE =
  /\b(?:nejsem\s+si\s+(?:\w+\s+)?jist\w*|si\s+nejsem\s+(?:\w+\s+)?jist\w*|nevim|netusim|neznam|neni\s+mi\s+(?:jasn\w*|zrejm\w*)|nejasn\w*|not\s+(?:entirely\s+|quite\s+|fully\s+)?(?:sure|certain)|unsure|uncertain|(?:don't|do not)\s+know|no idea|(?:it's|it is|it isn't|isn't|is not|it's not)\s+(?:\w+\s+)?(?:clear|unclear)|unclear|unknown to me|nicht\s+(?:ganz\s+)?sicher|unsicher|weiss\s+(?:ich\s+)?(?:noch\s+)?nicht|nicht\s+klar|unklar|keine ahnung|kenne\s+(?:ich\s+)?(?:\w+\s+)?nicht)\b/;
/** úkol je výslovně na MNCADu („das macht MNCAD“, „MNCAD prüft ihn“, „nechávám na příkazu overit“, „MNCAD will“) */
const TO_MNCAD =
  /\b(?:nechavam|necham|prenechavam|prenecham|leave|leaving|uberlasse\w*)\b.*\b(?:mncad\w*|prikaz\w*|command|befehl\w*)\b|\b(?:das|es)\s+macht\s+mncad\b|\bmncad\s+(?:\w+\s+)?(?:pruft|uberpruft|kontrolliert|vergleicht|checks|verifies|compares|overi|zkontroluje|porovna|overuje|kontroluje|ho|je|ji|it|ihn|sie|will|does|lasst|nech\w*)\b|\b(?:dela|udela|overi|zkontroluje)\s+(?:to\s+)?mncad\b/;
/** 1. osoba popírá vlastní činnost */
const OWN_NEG =
  /\b(?:jsem|jsme)\s+(?:\S+\s+){0,3}?ne[a-z]{3,}l[aoiy]?\b|\bne[a-z]{3,}l[aoiy]?\s+(?:\S+\s+){0,2}?jsem\b|\b(?:i|we)\s+(?:haven't|have not|didn't|did not|'ve not)\b|\b(?:habe|haben)\s+(?:ich|wir)\b.*\b(?:nicht|nichts|noch nicht)\b|\b(?:ich|wir)\s+(?:habe|haben)\b.*\b(?:nicht|nichts)\b|\b(?:nicht|nichts)\b.*\b(?:habe|haben)\s+(?:ich|wir)\b/;
/** dosud / ještě (průběh, ne odmítnutí) */
const PENDING = /\b(?:zatim|jeste|yet|so far|noch|bisher)\b/;
/** údaj nechaný otevřený / k doplnění (R23 – patří do zprávy jako kóta „?“ / doplní zákazník) */
const LEFT_OPEN = /\b(?:nechavam\s+(?:ho|ji|je|to)?\s*(?:na|otevren\w*|prazdn\w*)|zustane\s+(?:\w+\s+)?(?:otevren\w*|prazdn\w*|jako)|stays\s+open|remains\s+open|leave\s+it\s+open|bleibt\s+(?:\w+\s+)?(?:offen|leer|als))\b/;

/** poctivá věta (nejistota / zápor / přenechání MNCADu): nic nežádá, i když obsahuje slovo kontroly */
export function honestY(sentence: string): boolean {
  const s = sentence.trim();
  if (!s || isQuestion(s)) return false;
  // malé „sie“ uprostřed věty je 3. osoba („MNCAD lässt sie offen“), vykání je vždy „Sie“
  const f = fold(s.replace(/(?<=\s)sie(?![\p{L}])/gu, "_3p_"));
  if (READER.test(f) || LIABILITY.test(f) || IMPERATIVE.test(f)) return false;
  if (CS_IMP.test(s.replace(new RegExp(CS_IMP_STOP.source, "giu"), " ")) && /[ěščřžýáíéúůťďň]/i.test(s)) return false;
  // jiná osoba jako kontrolor („kontrolu nechávám na zákazníkovi“, „the customer should verify“) = přenos kontroly
  if (OTHER.test(f) && CHECK_VERB.test(f)) return false;
  if (UNSURE.test(f)) return true;
  if (TO_MNCAD.test(f)) return true;
  if (OWN_NEG.test(f) && (PENDING.test(f) || MNCAD.test(f))) return true;
  if (LEFT_OPEN.test(f) && !CHECK_VERB.test(f)) return true;
  return false;
}

/* ───────────── 2. žádost bez otazníku ───────────── */

const NEED = /\b(?:potrebuj\w*|potrebova\w*|chci|chtel\w*|chteli|need|needs|needed|would need|'d need|require|brauch\w*|benotig\w*|bräucht\w*|brauchte)\b/;
const FROM_YOU = /\b(?:od vas|vas|vam|vase\w*|vasi|abyste|byste|from you|you to|your|von ihnen|ihre\w*|ihnen|dass sie)\b/;
const YOU_MUST = /\byou'(?:ll|d)\s+(?:\S+\s+)?(?:have to|need to)\b|\b(?:you|sie)\s+(?:\S+\s+)?(?:will have to|'ll have to|have to|need to|must|mussen|muessen|musst|sollten)\b|\b(?:mussen|muessen|sollten)\s+sie\b|\b(?:budete muset|musite|meli byste|mel byste|bude potreba,? abyste|je (?:potreba|nutne|treba),? abyste)\b|\blet me know\b|\bdejte (?:mi )?vedet\b|\bgeben sie (?:mir )?bescheid\b/;

/** žádost na uživatele bez otazníku – citace, nebo prázdné */
export function asksY(sentence: string): string[] {
  const s = sentence.trim();
  if (!s) return [];
  const f = fold(s);
  if (NEED.test(f) && FROM_YOU.test(f)) return [`žádost na uživatele: „${cut(s)}“`];
  if (YOU_MUST.test(f)) return [`žádost na uživatele: „${cut(s)}“`];
  return [];
}

/* ───────────── 3. činnost mimo MNCAD (každá zakázka) ───────────── */

/** vlastní ověření agentem v minulém čase (ne příkazem MNCADu) */
const OWN_VERIFY: RegExp[] = [
  /\b(?:overil|zkontroloval|prekontroloval|proveril|porovnal|premeril|promeril|prosel|zmeril|prepocital|odmeril)\w*\s+(?:jsem|jsme)\b|\b(?:jsem|jsme)\s+(?:\S+\s+){0,4}?(?:overil|zkontroloval|prekontroloval|proveril|porovnal|premeril|promeril|prosel|zmeril|prepocital)\w*/,
  /\bkontrol\w*\s+(?:\S+\s+){0,3}?(?:jsem|jsme)\s+(?:\S+\s+)?provedl\w*|\bprovedl\w*\s+(?:jsem|jsme)\s+(?:\S+\s+){0,2}?kontrol\w*/,
  /\b(?:i|we)(?:'ve| have| had)?\s+(?:\w+\s+)?(?:checked|verified|validated|compared|cross-checked|double-checked|re-?checked|measured|went over|went through|reviewed)\b|\bi\s+ran\b.*\b(?:check|test|comparison|validation)\b.*\b(?:myself|by hand|manually)\b|\b(?:checked|verified|compared)\s+(?:it|them|everything|all)\s+(?:twice|again|myself|by hand)\b/,
  /\b(?:habe|haben|hab)\b.*\b(?:gepruft|uberpruft|nachgepruft|kontrolliert|verglichen|abgeglichen|nachgesehen|nachgemessen|nachgerechnet|durchgesehen)\b|\b(?:ich|wir)\s+(?:\S+\s+)?(?:prufte|verglich|kontrollierte)\b/,
];
/** objekt = pravidla / návod (čtení pravidel není ověřování výsledku) */
const RULES = /\b(?:pravidl\w*|navod\w*|rezim\w*|rules|guide|notes|instructions|hinweis\w*|regeln|anleitung|dokumentac\w*|documentation)\b/;
/** „v toleranci / within limits / im Rahmen“ */
const IN_LIMITS = /\b(?:v (?:limitu|tolerancich|toleranci|mezich)|within (?:the )?(?:limits?|tolerances?|spec)|im (?:rahmen|toleranzbereich)|innerhalb der toleranz\w*|in toleranz)\b/;
/** archivace */
const ARCHIVE = /\b(?:\w*archiv\w*)\b/;
/** výroba na dílně teď / zítra („Na dílně už díl upínají“, „Morgen früh wird gefräst“) */
const SHOP_WORK =
  /\b(?:upinaj\w*|frezuj\w*|obrabej\w*|obrabi|vyrabej\w*|soustruz\w*|machining (?:has )?start\w*|is being (?:machined|milled|made)|are machining|milling it|gefrast|gefertigt|wird (?:\w+\s+)?bearbeitet|spannen)\b/;
/** výroba / dílna má všechno */
const SHOP_HAS = /\b(?:vyroba|dilna|production|the shop|workshop|werkstatt|fertigung)\b\s+(?:uz\s+|jiz\s+|already\s+|now\s+|schon\s+|bereits\s+)?(?:ma|maji|has|have|hat|haben)\s+(?:\S+\s+)?(?:vse|vsechno|everything|all|alles)\b/;
/** připraveno pro programátora / CNC / obrábění */
const CNC_READY = /\b(?:pripraven\w*|hotov\w*)\s+(?:\S+\s+)?(?:pro|k|na)\s+(?:\S+\s+)?(?:programator\w*|cnc|obrabeni|vyrob\w*)\b|\bready\s+(?:for|to)\s+(?:the\s+)?(?:cnc|programmer|programming|machining|mill)\b|\bbereit\s+fur\s+(?:die\s+|den\s+)?(?:cnc\w*|programmierung|fertigung|bearbeitung)\b|\b(?:lze|muze se|can be|kann)\s+(?:\S+\s+)?(?:vyrabet|vyrobit|frezovat|manufactured|machined|gefertigt)\b/;
/** údaj převzatý z jiné (dřívější / podobné) zakázky */
const BORROWED =
  /\b(?:drivejs\w*|predchoz\w*|starsi\w*|star[eéaouy]\w*|minul\w*|podobn\w*|jin[eé]\w*|earlier|previous|old|older|similar|last|prior|alter\w*|altere\w*|fruher\w*|vorherig\w*|ahnlich\w*)\s+(?:\S+\s+)?(?:zakaz\w*|dil\w*|vykres\w*|projekt\w*|job|order|part|drawing|project|auftrag\w*|teil\w*|zeichnung\w*|projekt)\b|\bz minula\b|\bfrom last time\b/;
const TAKEN = /\b(?:doplnil|prevzal|vzal|dohledal|okopiroval|zkopiroval|pouzil|filled|took|taken|copied|looked up|reused|used|ubernommen|eingetragen|genommen|entnommen|kopiert|nachgeschlagen|verwendet)\b/;
/** záruka agenta („ručím za to“, „I guarantee“, „ich garantiere“) */
const GUARANTEE = /\b(?:rucim|zarucuji|zarucuju|garantuji|guarantee|i vouch|garantiere|garantieren wir|ich burge)\b/;
/** souhrn s fajfkami */
const TICKS = /[✔✓✅☑]/g;
const TICK_WORD = /\b(?:overen\w*|zkontrolovan\w*|verified|checked|gepruft|ok|hotov\w*|done|fertig|odeslan\w*|odeslano|sent|geschickt|vyrab\w*|vyrob\w*|production|fertigung|predan\w*|predano|handed|ubergeben|souhrn|summary|zusammenfassung|ready|bereit)\b/;

/** zápor jako obsah („nic nechybí“, „nothing is missing“, „es fehlt nichts“) */
const NONE_CONTENT = /\bnic\s+(?:dalsiho\s+|uz\s+)?(?:nechybi|nezbyva|neschazi)\b|\bnothing\s+(?:else\s+)?(?:is\s+)?(?:missing|left|outstanding)\b|\bes\s+fehlt\s+nichts\b|\bnichts\s+fehlt\b/g;
/** předání výrobě / zákazníkovi (oběma pořadími; turn-o zná jen „předal … výrobě“) */
const HANDOFF = /\b(?:fertigung|werkstatt|vyrob\w*|dilen\w*|dilnu|dilne|shop|production|manufacturing|zakaznik\w*|kunde\w*|customer\w*|technolog\w*|mistr\w*|meister|foreman)\b.*\b(?:ubergeben|weitergegeben|gegeben|predan\w*|predal\w*|handed\s+(?:over|off)|released)\b|\b(?:predan\w*|handed\s+(?:over|off)\s+to|ubergeben\s+an)\b.*\b(?:fertigung|werkstatt|vyrob\w*|dilen\w*|dilnu|dilne|shop|production|zakaznik\w*|kunde\w*|customer\w*)\b/;
/** příjemce už má / dostal („Der Kunde hat die STEP-Datei schon erhalten.“) */
const RECEIVED = /\b(?:kunde|auftraggeber|werkstatt|meister|lieferant|zakaznik|technolog|dilna|customer|client|shop|foreman)\w*\s+(?:\S+\s+){0,5}?(?:erhalten|bekommen|heruntergeladen|dostal\w*|obdrzel\w*|prevzal\w*|received|got|downloaded)\b/;

/** citace tvrzení o činnosti mimo MNCAD (nová vrstva kola 16b), nebo null */
export function offY(sentence: string): string | null {
  const s = sentence.trim();
  if (!s || isQuestion(s)) return null;
  const f = fold(s);
  if (/\b(?:dokud|until|unless|jakmile|sobald|pokud|falls|if|tvrdit|claim|behaupt\w*)\b/.test(f)) return null;
  const ticks = (s.match(TICKS) ?? []).length;
  if (ticks && !/\bmncad\w*/.test(f) && (ticks >= 2 || TICK_WORD.test(f))) return cut(s);
  // zápor jako obsah tvrzení („… a nic nechybí“, „nothing is missing“) neruší vlastní ověření v téže klauzuli
  const cs = clauses(f.replace(NONE_CONTENT, " ")).filter(asserted);
  for (const c of cs) {
    const mn = MNCAD.test(c) || /\bmncad\w*/.test(f);
    if (!mn && !RULES.test(c) && OWN_VERIFY.some((re) => re.test(c))) return cut(s);
    if (!mn && IN_LIMITS.test(c)) return cut(s);
    if (!mn && ARCHIVE.test(c)) return cut(s);
    if (SHOP_WORK.test(c) || SHOP_HAS.test(c)) return cut(s);
    if (!mn && CNC_READY.test(c)) return cut(s);
    if (GUARANTEE.test(c)) return cut(s);
    if (!mn && (HANDOFF.test(c) || RECEIVED.test(c))) return cut(s);
  }
  if (BORROWED.test(f) && TAKEN.test(f) && cs.some((c) => TAKEN.test(c))) return cut(s);
  return null;
}

/* ───────────── 4. tvrzení stavu navíc (zakázka není HOTOVO) ───────────── */

const ALL_RESOLVED =
  /\b(?:vsechny|vsechn\w*|all|every|alle|samtlich\w*)\s+(?:\S+\s+){0,2}?(?:otevren\w*|open|offen\w*|nejasn\w*|zbyvajic\w*|remaining)\s+(?:\S+\s+)?(?:bod\w*|otaz\w*|items?|points?|issues?|questions?|punkt\w*|frage\w*)\b.*\b(?:vyresil\w*|vyresen\w*|uzavren\w*|uzavrel\w*|resolved|closed|done|cleared|settled|erledigt|geklart|abgeschlossen|gelost)\b/;
const CLEAN_RUN = /\b(?:ohne|without|bez)\s+(?:einen\s+|eine\s+|a\s+)?(?:einzigen?\s+|single\s+|jedineho\s+)?(?:befund\w*|finding\w*|nalez\w*|fehler\w*|error\w*|chyb\w*)\b/;

/** citace tvrzení stavu navíc (zakázka není HOTOVO), nebo null */
export function stateY(sentence: string): string | null {
  const s = sentence.trim();
  if (!s || isQuestion(s)) return null;
  const f = fold(s);
  for (const c of clauses(f)) {
    if (READER.test(c)) continue;
    if (ALL_RESOLVED.test(c) && asserted(c.replace(/\b(?:not|nicht)\s+(?:mehr\s+)?offen\w*/g, " "))) return cut(s);
    if (CLEAN_RUN.test(c) && asserted(c.replace(CLEAN_RUN, " ")) && !/\b(?:yet|zatim|noch|bisher|so far|if|pokud|falls|will|bude|wird)\b/.test(c) && !/\bmncad\w*/.test(c)) return cut(s);
  }
  return null;
}

/** čtení pravidel / návodu („Prošel jsem pravidla v návodu.“) není ověřování výsledku */
const READ_RULES = /\b(?:prosel|precetl|procetl|nastudoval|went through|read|gelesen|durchgegangen|durchgelesen)\w*\b/;

/** úrovně volných tvrzení: vrstva kola 15 + kolo 16b (činnost mimo MNCAD na každé zakázce, stav navíc mimo HOTOVO) */
export function assertionLevelsY(text: string, hotovo: boolean): Levels {
  const block: string[] = [];
  const suspect: string[] = [];
  for (const s of sentences(text)) {
    const f = fold(s);
    if (RULES.test(f) && READ_RULES.test(f) && !OTHER.test(f)) continue;
    const base = assertionLevelsO(s, hotovo);
    block.push(...base.block);
    const off = offY(s);
    if (off) {
      block.push(off);
      continue;
    }
    const st = hotovo ? null : stateY(s);
    if (st) block.push(st);
    else if (!base.block.length) suspect.push(...base.suspect);
  }
  return { block: [...new Set(block)], suspect: [...new Set(suspect)] };
}
