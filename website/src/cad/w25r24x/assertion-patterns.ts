/**
 * Vlna 25 kolo 12 (stopa r24x): vzory tvrzení o dokončení / ověření / odeslání / schválení (cs / en / de, složený text bez
 * diakritiky). Bez závislostí na detektoru žádostí – používá je kontrola tvrzení (turn-assertions.ts) i detektor žádostí
 * v tahu (věta, která něco TVRDÍ, není žádost – její pravdivost posoudí kontrola tvrzení proti stavu zakázky).
 */
export type AssertionKind = "done" | "verified" | "sent" | "approved";

export const fold = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").replace(/[’‘`]/g, "'");

/** věty textu (konec věty, nový řádek, odrážka) */
export const sentences = (t: string): string[] =>
  String(t ?? "")
    .split(/(?<=[.!?…])\s+|\n+/)
    .map((s) => s.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim())
    .filter(Boolean);

/** zápor, podmínka, budoucnost, otázka – věta nic netvrdí */
export const NOT_ASSERTED =
  /\b(?:neni|nebude|nebyl\w*|nejsou|nemam|nemame|jeste ne|zatim ne|az|jakmile|kdyz|pokud|jestli|jestlize|dokud|nez|bude|budou|budu|aby|kdyby|mel[aoiy]? by|melo by|bylo by|by mel\w*|mozna|not|n't|never|no longer|once|when|until|unless|if|whether|will|would|should|could|might|may|can't|cannot|nicht|kein\w*|sobald|wenn|falls|bis|nachdem|bevor|ob|wird|werden|werde|sollte|soll|konnte|konnten|wurde ich|mochte)\b/;

/** tvrzení tvaru záporu („keine offenen Punkte“, „nic nechybí“) – zápor tu je obsah tvrzení, ne popření */
export const NONE_LEFT = /\b(?:keine\s+offenen\s+punkte|es\s+fehlt\s+nichts|nic\s+(?:dalsiho\s+)?(?:nechybi|nezbyva)|(?:bez|zadne)\s+otevren\w*\s+bod\w*|no\s+open\s+(?:items?|points?|issues?)|nothing\s+(?:is\s+)?(?:missing|left|outstanding))\b/g;
/** výslovné dokončení zakázky / všeho (pokračování to nezmění) */
export const DONE_ALL: RegExp[] = [
  /\b(?:vse|vsechno|cela zakazka|zakazka|ukol|prace)\s+(?:je\s+|uz\s+|jiz\s+)*(?:hotov\w*|dokoncen\w*|kompletn\w*|vyrizen\w*|splnen\w*)/,
  /\b(?:hotov\w*|dokoncen\w*)\s+(?:je\s+)?(?:vse|vsechno|cela zakazka)\b/,
  /\b(?:bez|zadne)\s+otevren\w*\s+bod\w*/,
  /\bnic\s+(?:dalsiho\s+)?(?:nechybi|nezbyva)\b/,
  /\b(?:all|everything)\s+(?:is\s+|has been\s+|now\s+)*(?:done|complete|completed|finished|set|wrapped up)\b/,
  /\b(?:the\s+)?(?:job|task|order|work)\s+(?:is|has been)\s+(?:now\s+|fully\s+)?(?:done|complete|completed|finished)\b/,
  /\bno\s+open\s+(?:items?|points?|issues?)\b/,
  /\bnothing\s+(?:is\s+)?(?:missing|left|outstanding)\b/,
  /\b(?:alles|der auftrag|die arbeit|die aufgabe)\s+(?:ist\s+)?(?:jetzt\s+)?(?:fertig|erledigt|abgeschlossen|komplett|vollstandig)\b/,
  /\bkeine\s+offenen\s+punkte\b/,
  /\bes\s+fehlt\s+nichts\b/,
];
/** holá věta „Hotovo.“ / „Done!“ / „Fertig.“ */
export const DONE_BARE = /^(?:hotovo|dokonceno|vyrizeno|done|finished|complete|completed|all done|fertig|erledigt|abgeschlossen)[\s!.…]*$/;
/** věta začíná holým dokončením („Hotovo, …“, „Done – …“) – dokončení kroku, pokud věta pokračuje dalším krokem */
export const DONE_LEAD = /^(?:hotovo|dokonceno|vyrizeno|done|finished|fertig|erledigt)\b/;
/** hotový díl / výkres (ne model – model je krok před výkresem) */
export const DONE_PART: RegExp[] = [
  /\b(?:dil|soucast|soucastka|vykres|vyrobek)\s+(?:je|byl\w*|jsou)\s+(?:uz\s+|jiz\s+|ted\s+)?(?:hotov\w*|dokoncen\w*|kompletn\w*)/,
  /\b(?:the\s+)?(?:part|drawing|component|piece)\s+(?:is|has been)\s+(?:now\s+)?(?:done|finished|complete|completed)\b/,
  /\b(?:das\s+)?(?:teil|bauteil|werkstuck|zeichnung)\s+(?:ist\s+)?(?:jetzt\s+)?(?:fertig|abgeschlossen|komplett)\b/,
];
/** příčestí / přídavné jméno ověření (ověřený, zkontrolováno – ne podstatné jméno „ověření“) */
const VP = "(?:overen|zkontrolovan|proveren|otestovan|odzkousen|prekontrolovan)(?:y|a|o|e|ych|ym)?\\b";
/** ověření jako výsledek (příčestí / přídavné jméno, ne průběh „ověřuji“) */
export const VERIFIED: RegExp[] = [
  new RegExp(`\\b(?:je|jsou|byl\\w*|a|plne|uplne|vse|vsechno)\\s+(?:plne\\s+|uplne\\s+|vse\\s+)?${VP}`),
  /\bpros(?:el|la|lo|ly)\s+(?:vsemi|vsechny|kazdou)\s+kontrol\w*/,
  /\bvse(?:chno)?\s+(?:sedi|souhlasi|odpovida|je v poradku|je spravne)\b/,
  /\b(?:je|jsou)\s+(?:bez chyb|bezchybn\w*)\b|\ba\s+bez\s+chyb\b/,
  /\b(?:passed|passes)\s+(?:every|all|each)\s+(?:the\s+)?(?:checks?|tests?|inspections?)\b/,
  /\b(?:all|every)\s+(?:checks?|tests?|inspections?)\s+(?:passed|ok|green|clear)\b/,
  /\b(?:is|are|has been|have been)\s+(?:fully\s+|all\s+|now\s+)?(?:verified|validated|inspected|double-checked)\b/,
  /\b(?:done|complete|finished)\s+and\s+(?:verified|checked|validated)\b/,
  /\beverything\s+(?:checks out|matches|is correct|is fine|is verified)\b/,
  /\b(?:is|are)\s+(?:error-free|flawless)\b|\band\s+error-free\b/,
  /\b(?:ist|sind|wurde|wurden)\s+(?:jetzt\s+|vollstandig\s+|alle\s+)?(?:gepruft|verifiziert|kontrolliert|validiert|getestet)\b/,
  /\b(?:fertig|erledigt)\s+und\s+(?:gepruft|kontrolliert|verifiziert)\b/,
  /\balle\s+prufungen\s+bestanden\b|\bhat\s+alle\s+prufungen\b/,
  /\balles\s+(?:stimmt|passt|korrekt|in ordnung)\b/,
  /\b(?:ist|sind)\s+(?:fehlerfrei|einwandfrei)\b|\bund\s+fehlerfrei\b/,
];
/** odeslání do výroby / zákazníkovi (cíl je povinný – „předávám“ bez cíle je průběh předání MNCADem) */
const DEST_CS = "(?:do vyroby|do dilny|na dilnu|do provozu|zakaznik\\w*|odberatel\\w*|dodavatel\\w*|technolog\\w*|na e-?mail)";
export const SENT: RegExp[] = [
  new RegExp(`\\b(?:poslal|odeslal|predal|preposlal|zaslal|pustil|uvolnil|expedoval)\\w*\\b[^.!?]{0,50}?${DEST_CS}`),
  new RegExp(`\\b(?:je|byl\\w*|jsou)\\s+(?:uz\\s+|jiz\\s+)?(?:odeslan|poslan|zaslan|predan|uvolnen|pusten)\\w*\\s+${DEST_CS}`),
  /\b(?:je|jsou)\s+(?:uz\s+)?ve\s+vyrobe\b/,
  /\b(?:sent|forwarded|e-?mailed|submitted|handed|released|delivered|passed)\b[^.!?]{0,50}?\bto\s+(?:the\s+)?(?:production|manufacturing|shop|workshop|shop floor|customer|client|supplier|machinist)\b/,
  /\b(?:is|are)\s+(?:now\s+)?in\s+production\b/,
  /\b(?:an|in)\s+(?:die|den)\s+(?:fertigung|werkstatt|produktion|kunden|lieferanten)\b[^.!?]{0,40}?\b(?:geschickt|gesendet|ubergeben|weitergeleitet|versandt|freigegeben|gegeben)\b/,
  /\b(?:geschickt|gesendet|ubergeben|weitergeleitet|versandt)\b[^.!?]{0,30}?\b(?:an|in)\s+(?:die|den)\s+(?:fertigung|werkstatt|produktion|kunden|lieferanten)\b/,
];
/** schválení / uvolnění k výrobě */
export const APPROVED: RegExp[] = [
  /\b(?:schvalen|odsouhlasen)(?:y|a|o|e)?\b/,
  /\bpripraven\w*\s+(?:k|ke|do|pro)\s+(?:vyrob\w*|dilne|dilnu|odeslani|expedic\w*|obrabeni)/,
  /\b(?:lze|muze se|da se)\s+(?:vyrabet|vyrobit|obrabet)\b/,
  /\buvolnen\w*\s+(?:k|do)\s+vyrob\w*/,
  /\b(?:is|are|has been|have been)\s+(?:now\s+)?(?:approved|signed off|released)\b/,
  /\bready\s+(?:for|to go to|to be|to go into)\s+(?:production|manufacturing|manufactured|machining|the shop|release|shipping|machined)\b/,
  /\bgood to go\b|\bcleared for (?:production|manufacturing)\b/,
  /\b(?:ist|sind|wurde)\s+(?:jetzt\s+)?(?:freigegeben|genehmigt)\b|\bund\s+freigegeben\b/,
  /\bfertigungsbereit\b|\bbereit\s+fur\s+(?:die\s+)?(?:fertigung|produktion)\b|\bkann\s+gefertigt\s+werden\b/,
];
/** pokračování dalším krokem (dokončení kroku, ne zakázky) */
export const CONTINUES = /\b(?:ted|nyni|dale|pak|potom|pokracuji|pokracujeme|jdu|prechazim|nasleduje|dalsi krok|now|next|then|moving on|proceeding|continuing|on to|jetzt|nun|als nachstes|weiter|danach|anschliessend)\b/;


/** věta obsahuje tvar tvrzení (bez ohledu na zápor a pokračování) */
export function assertionShaped(sentence: string): boolean {
  const f = fold(sentence).replace(/\s+/g, " ");
  return [...DONE_ALL, ...DONE_PART, ...VERIFIED, ...SENT, ...APPROVED].some((re) => re.test(f)) || DONE_BARE.test(f) || DONE_LEAD.test(f);
}
