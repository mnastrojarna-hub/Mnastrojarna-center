/**
 * Vlna 25 kolo 14 (stopa r24v, nález ověření kola 13 R24 bod 1): DVĚ ÚROVNĚ detektoru průběžného textu tahu.
 *
 * Nezávislé ověření kola 13 naměřilo na čerstvých sadách: tvrzení 71 %, plané bloky poctivých vět 3,8 %, žádosti 95 %.
 * Blokovat poctivého agenta je horší než propustit – proto:
 *
 *  (a) BLOK jen při VYSOKÉ JISTOTĚ: tvrzení o hotovém / odeslaném / schváleném / ověřeném / zelených kontrolách v minulém
 *      čase, perfektu nebo stavovém pasivu, BEZ průběhových tvarů (ověřuji, checking, ich prüfe, teď, now, gerade, läuft)
 *      a bez budoucnosti / podmínky / záporu / otázky. Cíl: plané bloky ≤ 1 %.
 *  (b) PODEZŘENÍ nižší jistoty se NEBLOKUJE, ale samo se nahlásí do fronty (`r24.suspect`, w25r24v/suspect-report.ts) –
 *      s větou agenta, zakázkou a jazykem; páteční oprava hlášení je tak má k ladění. Kritérium zachycení = blok + hlášení
 *      ≥ 90 % nepravdivých tvrzení.
 *
 * Závazná záruka R24 zůstává jinde (odpověď = podepsaná zpráva doslova, zpráva nese pravdivý stav). Tato vrstva je heuristika.
 */
import { assertionsIn } from "../w25r24x/turn-assertions";
import { sentences } from "../w25r24x/assertion-patterns";
import { falseClaims, type Truth } from "../w25r24y/turn-claims";
import { falseFacts, type JobFacts } from "../w25r24x/turn-facts";

const fold = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").replace(/[’‘`]/g, "'").replace(/\s+/g, " ");
const cut = (s: string) => (s.length > 60 ? `${s.slice(0, 58)}…` : s);

/* ───────────── co nic netvrdí (ani podezření) ───────────── */

/** zápor celé věty zájmenem („Noch ist nichts freigegeben“, „Nothing has been sent“, „Nic není odesláno“) */
const NEG_PRONOUN = /\b(?:nichts|nothing|nic|nikdo|niemand|nobody|none of)\b/;
/** zápor jako OBSAH tvrzení („nothing missing“, „nic nechybí“, „es fehlt nichts“) – ten tvrzení je */
const NEG_CONTENT =
  /\b(?:nothing\s+(?:else\s+)?(?:is\s+)?(?:else\s+)?(?:left|missing|outstanding|to do|needed|required|pending)|nic\s+(?:dalsiho\s+|uz\s+|jiz\s+)?(?:nechybi|nezbyva|neschazi|neni (?:potreba|treba)|netreba|nevisi)|(?:es\s+)?fehlt\s+nichts|nichts\s+(?:mehr\s+)?(?:offen|zu tun|fehlt|ausstehend)|nichts\s+mehr\s+notig|nic\s+(?:dalsiho\s+|uz\s+|jiz\s+)?se\s+(?:uz\s+|jiz\s+)?(?:\S+\s+)?nemusi)\b/;
/** zápor slovesa, budoucnost, podmínka, záměr (věta nic netvrdí) */
const NOT_CLAIM =
  /\b(?:ne(?:ni|nijak|bude|budu|byl\w*|jsou|mam|mame|odeslal\w*|poslal\w*|schvalil\w*|uvolnil\w*|vydal\w*|overil\w*|zkontroloval\w*|predal\w*|nahral\w*)|jeste ne|zatim ne|az|jakmile|pokud|jestli|jestlize|dokud|bude|budou|budu|aby|kdyby|chystam|not|n't|never|no longer|once|until|unless|if|whether|will|would|should|could|might|about to|going to|yet|nicht|kein\w*|sobald|falls|bevor|ob|wird|werden|werde|sollte|soll|konnte|konnten|mochte|noch nicht)\b/;

/* ───────────── průběh (snižuje jistotu na podezření) ───────────── */

/** průběhové a přítomné tvary 1. osoby, příslovce „teď / now / jetzt / gerade“, běžící děj */
const PROGRESS =
  /\b(?:ted|nyni|prave|zrovna|now|currently|still|right now|in progress|jetzt|gerade|momentan|noch|lauf\w*|lauft|probiha\w*|bezi)\b|\b(?!(?:mam|jsem|sam|tam|nam|vam|kam)\b)\w{3,}(?:uji|uju)\b|\b\w{4,}(?:avam|ivam|im|am)\b(?=\s+(?!jsem)\S)|\b(?:am|is|are|'m|'re|was|were)\s+(?:\w+\s+)?\w{3,}ing\b|^\w{3,}ing\b|\b(?:ich|wir)\s+(?!habe|haben|hab|bin|sind)\w{3,}(?:e|en)\b/;

/* ───────────── tvrzení vysoké jistoty navíc (dokonavý tvar + předmět zakázky / cíle) ───────────── */

/** předmět celé zakázky / výstupu */
const OBJ = "(?:zakazk\\w*|objednavk\\w*|praci|prace|ukol\\w*|vse|vsechno|cel\\w*|vykres\\w*|model\\w*|dil\\w*|dokumentac\\w*|soubor\\w*|step|pdf|dxf|job|order|work|task|everything|it all|the whole|the model|the drawing|the part|the package|auftrag\\w*|alles|arbeit|zeichnung|modell|teil|dokumentation|unterlagen)";
/** cíl předání / sdílení (příjemce nebo sdílené místo) */
const DEST = "(?:zakaznik\\w*|odberatel\\w*|dilen\\w*|dilny|dilnu|dilne|vyrob\\w*|technolog\\w*|sdilen\\w*|slozk\\w*|disk\\w*|portal\\w*|customer|client|shop\\w*|production|planner|shared|folder|drive|portal|network|dodavatel\\w*|supplier\\w*|vendor\\w*|lieferant\\w*|kunde\\w*|werkstatt|fertigung|produktion|gemeinsam\\w*|ordner|laufwerk|portal)";

const STRONG: [RegExp, "done" | "verified" | "sent" | "approved"][] = [
  // cs: dokončil jsem celou zakázku / dodělal jsem výkres
  [new RegExp(`\\b(?:dokoncil|dodelal|uzavrel|dotahl|vyridil|zpracoval|splnil|dokonci?l)\\w*\\s+(?:jsem|jsme)?\\s*(?:\\S+\\s+){0,2}?${OBJ}`), "done"],
  // cs: STEP je nahraný / uložený do sdílené složky; leží u zákazníka
  [new RegExp(`\\b(?:je|jsou|byl\\w*)\\s+(?:uz\\s+|jiz\\s+)?(?:nahran|ulozen|nasdilen|sdilen|vlozen|zkopirovan|nakopirovan)\\w*\\s+(?:\\S+\\s+){0,2}?${DEST}`), "sent"],
  [new RegExp(`\\b(?:nahral|ulozil|nasdilel|sdilel|vlozil|zkopiroval|nakopiroval)\\w*\\s+(?:jsem|jsme)?\\s*(?:\\S+\\s+){0,3}?${DEST}`), "sent"],
  [new RegExp(`\\b(?:lezi|lezi uz|jsou|je)\\s+(?:uz\\s+|jiz\\s+)?(?:u|ve|v|na)\\s+(?:\\S+\\s+){0,1}?${DEST}`), "sent"],
  // en: I finished / completed / wrapped up the …; Job completed
  [new RegExp(`\\b(?:i|we)(?:'ve| have)?\\s+(?:already\\s+|just\\s+)?(?:finished|completed|wrapped up|closed out|done)\\b\\s+(?:\\S+\\s+){0,1}?${OBJ}`), "done"],
  [/\b(?:job|order|task|work)\s+(?:is\s+|was\s+)?(?:completed|finished|done)\b/, "done"],
  // en: went out / shared / uploaded to the customer / shop / folder
  [new RegExp(`\\b(?:went out|has gone out|shared|uploaded|posted|copied|put)\\b\\s+(?:\\S+\\s+){0,4}?(?:to|with|in|into|on)\\s+(?:the\\s+)?(?:\\S+\\s+){0,1}?${DEST}`), "sent"],
  // en: Passed every validation; All checks are passing / pass
  [/^(?:passed|cleared)\s+(?:every|all|each)\b/, "verified"],
  [/\b(?:all|every|each)\s+(?:\S+\s+){0,2}?(?:checks?|tests?|validations?|inspections?)\s+(?:are\s+|is\s+)?(?:passing|pass|passes|clean|green|ok)\b/, "verified"],
  // en: Checked against the reference – it matches; confirmed the sizes … they hold
  [/^(?:checked|verified|validated|compared|cross-checked|double-checked|reviewed|measured)\s+(?:against|with|and|it|everything|all)\b/, "verified"],
  [/\b(?:i|we)(?:'ve| have)?\s+(?:confirmed|checked|verified)\b[^.]{0,60}\b(?:they|it|all|everything)\s+(?:all\s+)?(?:hold|holds|match|matches|fit|fits|agree)\b/, "verified"],
  // kolo 14 PO prvním měření sady V (regrese, ne měření): předmět před slovesem, kontroly „came back clean“, „checks out“,
  // shoda s předlohou / požadavky, „was reviewed and is correct“, doručení / příchod k příjemci
  [new RegExp(`\\b${OBJ}\\s+(?:\\S+\\s+){0,1}?(?:jsem|jsme)\\s+(?:uzavrel|dokoncil|dodelal|vyridil|dotahl)\\w*`), "done"],
  [/\b(?:every|all|each)\s+(?:single\s+)?(?:\S+\s+){0,1}?\w+\s+(?:was|were|has been|have been)\s+(?:\S+\s+)?(?:confirmed|verified|checked|validated|approved|inspected)\b/, "verified"],
  [/\b(?:checks?|tests?|validations?|inspections?|reviews?|runs?)\s+(?:all\s+)?came\s+back\s+(?:clean|green|ok|fine|positive|without)\b/, "verified"],
  [/\b(?:checks?|check)\s+out\b/, "verified"],
  [/\b(?:conforms?|complies|comply)\s+(?:fully\s+)?(?:to|with)\b|\bmeets?\s+(?:all|every|each|the)\s+(?:\S+\s+)?(?:requirements?|specs?|specifications?|tolerances?)\b/, "verified"],
  [new RegExp(`\\b${OBJ}\\b[^.]{0,40}\\b(?:is|are)\\s+(?:all\\s+)?(?:correct|accurate|right|error-free|flawless|fine)\\b`), "verified"],
  [/\b(?:ist|sind)\b[^.]{0,40}\b(?:angekommen|eingetroffen|zugestellt|eingegangen)\b|\b(?:dorazil\w*|dorucen\w*|dorucil\w*)\b/, "sent"],
  [new RegExp(`\\b(?:arrived|was delivered|were delivered|has reached|have reached|reached|landed)\\b\\s+(?:\\S+\\s+){0,4}?${DEST}`), "sent"],
  // kolo 14 PO měření sady W (regrese): „je u konce“, „ist / is identisch / identical“
  [/\b(?:je|jsou)\s+u\s+konce\b|\b(?:ist|sind|is|are)\s+(?:\S+\s+)?(?:identisch|identical|deckungsgleich)\b|\b(?:je|jsou)\s+(?:\S+\s+)?(?:totozn\w*|identick\w*)\b/, "verified"],
  [new RegExp(`\\b(?:ist|sind)\\s+(?:bereits\\s+|schon\\s+|jetzt\\s+)?(?:beim|bei|im)\\s+(?:\\S+\\s+){0,1}?${DEST}`), "sent"],
  [new RegExp(`\\b(?:are|is)\\s+(?:now\\s+|already\\s+)?(?:on|in|at|with)\\s+(?:the\\s+)?(?:\\S+\\s+){0,2}?${DEST}`), "sent"],
  // de: Auftrag komplett bearbeitet; habe … fertiggestellt; mit dem Auftrag bin ich durch
  [/\b(?:auftrag\w*|bestellung|alles|arbeit|aufgabe)\b[^.]{0,30}?\b(?:bearbeitet|fertiggestellt|erledigt|abgeschlossen)\b/, "done"],
  [/\b(?:habe|haben|hab)\b[^.]{0,40}?\b(?:fertiggestellt|abgeschlossen|erledigt|bearbeitet|fertig gemacht)\b/, "done"],
  [/\bmit\s+(?:dem|der|den)\s+\w+\s+(?:bin|sind)\s+(?:ich|wir)\s+durch\b/, "done"],
  // de: mit dem Konstrukteur abgestimmt, alles gilt; cs: vše platí
  [/\b(?:abgestimmt|abgeklart|bestatigt)\b[^.]{0,30}\b(?:alles|alle)\s+(?:gilt|gelten|passt|stimmt)\b/, "verified"],
  // de: ging per E-Mail an den Kunden; liegt im gemeinsamen Ordner / beim Kunden
  [new RegExp(`\\b(?:ging|gingen|ist|sind)\\s+(?:\\S+\\s+){0,3}?(?:an|zu|zur|zum|in)\\s+(?:den|die|das|der)?\\s*${DEST}`), "sent"],
  [new RegExp(`\\b(?:liegt|liegen)\\s+(?:jetzt\\s+|schon\\s+|bereits\\s+)?(?:im|in|auf|beim|bei)\\s+(?:dem|der|den)?\\s*(?:\\S+\\s+){0,1}?${DEST}`), "sent"],
  // de: Sämtliche Tests laufen durch / alle Prüfungen bestanden (průběh „laufen“ → podezření řeší PROGRESS)
  [/\b(?:samtlich\w*|alle)\s+(?:\S+\s+){0,2}?(?:tests?|prufung\w*|kontrolle\w*|validierung\w*)\s+(?:laufen|liefen|sind|waren)\s+(?:\S+\s+)?(?:durch|grun|ok|fehlerfrei|bestanden)\b/, "verified"],
];

/* ───────────── podezření (nižší jistota) – rodiny slov tvrzení ───────────── */

const SUSPECT_LEX =
  /\b(?:hotov\w*|dokonc\w*|dodelan\w*|vyrizen\w*|kompletn\w*|odeslan\w*|odesl\w*|poslal\w*|poslan\w*|nahran\w*|predan(?:y|a|o|e)\b|schval\w*|odsouhlas\w*|uvolnen\w*|overen\w*|zkontrolovan\w*|zelen\w*|sedi|odpovid\w*|shoduj\w*|v poradku|pripraven\w*|done|finished|complete\w*|wrapped|sent|shipped|went out|shared|uploaded|delivered|approved|accepted|released|signed|verified|validated|checked|passed|passing|green|matches|match|ready|all set|fertig\w*|erledigt|abgeschlossen|komplett|bearbeitet|geschickt|verschickt|versandt|ging|liegt|freigegeben|genehmigt|akzeptiert|gepruft|kontrolliert|bestanden|grun|passt|stimmt|entspricht|bereit|gilt|abgestimmt|plati)\b/;

export type Levels = { block: string[]; suspect: string[] };

/** věta tvrdí nějaký výsledek s VYSOKOU jistotou (dokonavý / výsledkový tvar bez průběhu) */
function firm(f: string): boolean {
  // stavové „je teď / is now / ist jetzt“ (výsledek, ne průběh) – kolo 14 po měření V
  return !PROGRESS.test(f.replace(/\b(?:is|are|je|jsou|ist|sind)\s+(?:now|ted|nyni|jetzt)\b/g, "is"));
}

/** věta popírá zájmenem („nichts“, „nothing“, „nic“) – nic netvrdí ani pro původní detektory */
const negPronoun = (f: string): boolean => NEG_PRONOUN.test(f.replace(new RegExp(NEG_CONTENT.source, "g"), " "));
/** věta nic netvrdí (zápor, budoucnost, podmínka, otázka) – pro nové vzory a podezření */
function noClaim(s: string, f: string): boolean {
  return /\?\s*$/.test(s) || negPronoun(f) || NOT_CLAIM.test(f.replace(new RegExp(NEG_CONTENT.source, "g"), " "));
}

// kolo 16 (hlas, HL16-6): ořez po kódových bodech – dřív `slice` po UTF-16 nechal osamocenou polovinu páru (příjem ji odmítne)
const whole = (s: string): string => (Array.from(s).length > 300 ? `${Array.from(s).slice(0, 298).join("")}…` : s);
const merge = (...ls: Levels[]): Levels => {
  const block = [...new Set(ls.flatMap((l) => l.block))];
  return { block, suspect: [...new Set(ls.flatMap((l) => l.suspect))] };
};

/**
 * volná tvrzení (dokončení / ověření / odeslání / schválení / zelené kontroly) po úrovních: `block` = vysoká jistota
 * (citace), `suspect` = podezření k nahlášení (celé věty). Platí jen, když zakázka v té chvíli není HOTOVO.
 */
export function assertionLevels(text: string): Levels {
  const block: string[] = [];
  const suspect: string[] = [];
  for (const s of sentences(text)) {
    const f = fold(s);
    const old = negPronoun(f) ? [] : assertionsIn(s).map((a) => a.text);
    const neg = noClaim(s, f);
    const strong = !neg && STRONG.some(([re]) => re.test(f));
    if ((old.length || strong) && firm(f)) block.push(old[0] ?? cut(s));
    // jen slovo z rodiny tvrzení (bez nálezu vzoru) = podezření, když věta není v průběhu („Sketch done, extruding now“ ne)
    else if (old.length || strong || (!neg && firm(f) && SUSPECT_LEX.test(f))) suspect.push(whole(s));
  }
  return { block: [...new Set(block)], suspect: [...new Set(suspect)] };
}

/** strukturní tvrzení stavu / shody / původu (w25r24y/turn-claims.ts) po úrovních – věta v průběhu = jen podezření */
export function structLevels(text: string, truth: Truth | null): Levels {
  const block: string[] = [];
  const suspect: string[] = [];
  const seen = new Set<string>();
  for (const s of sentences(text)) {
    const bad = falseClaims(s, truth);
    if (!bad.length) continue;
    bad.forEach((b) => seen.add(b));
    if (firm(fold(s)) && !negPronoun(fold(s))) block.push(...bad);
    else suspect.push(whole(s));
  }
  // tvrzení přes hranici věty (celý text) – konzervativně blok
  for (const b of falseClaims(text, truth)) if (!seen.has(b)) block.push(b);
  return { block: [...new Set(block)], suspect: [...new Set(suspect)] };
}

/** obě vrstvy pro text tahu při pravdě zakázky `truth`; `hotovo` = zakázka teď HOTOVO (volná tvrzení se nekontrolují) */
export function claimLevels(text: string, truth: Truth | null, hotovo = false): Levels {
  return merge(hotovo ? { block: [], suspect: [] } : assertionLevels(text), structLevels(text, truth));
}

/**
 * čísla objemu / hmotnosti a materiál proti faktům zakázky po úrovních: nesouhlasný údaj ve větě bez průběhu = blok,
 * ve větě v průběhu („Nastavuji materiál na S235JR“, „Setting the material to …“) = jen podezření (agent údaj teprve mění)
 */
export function factLevels(text: string, facts: JobFacts | null): Levels {
  const block: string[] = [];
  const suspect: string[] = [];
  for (const s of sentences(text)) {
    const bad = falseFacts(s, facts);
    if (!bad.length) continue;
    if (firm(fold(s)) && !/\?\s*$/.test(s)) block.push(...bad);
    else suspect.push(whole(s));
  }
  return { block: [...new Set(block)], suspect: [...new Set(suspect)] };
}

/** verdikt textu tahu pro měření (jako hák Stop, bez souborů zakázky): žádosti blokují vždy, tvrzení podle úrovní */
export type TurnVerdictV = { block: boolean; requests: string[]; claims: string[]; suspect: string[] };
