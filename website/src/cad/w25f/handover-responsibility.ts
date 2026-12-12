/**
 * Vlna 25 kolo 6 (guard), R24 – vrstva „přenos odpovědnosti“ pro OZNAMOVACÍ věty předávací zprávy.
 *
 * Ověření kola 5 ukázalo, že bez rozkazu, prosby nebo „na vás“ projde věta, která odpovědnost, kontrolu nebo riziko
 * přenese na příjemce nebo třetí stranu ve 3. osobě či trpným rodem:
 *  „Za rozměry odpovídá objednatel.“, „Responsibility … lies with the recipient.“, „Die Verantwortung … trägt der Kunde.“,
 *  „Kontrola rozměrů zůstává na straně dílny.“, „Výkres posílám k připomínkování.“
 *
 * Vrstvy (vstup = věta malými písmeny bez diakritiky, ß → ss):
 *  (a) slovo odpovědnosti (odpovědnost, ručení, responsibility, liable, Verantwortung, obliegt …) + jiná strana než agent
 *      nebo MNCAD (příjemce, zákazník, dílna, technolog, you, Kunde, Empfänger …);
 *  (b) přiřazení ke straně: „za X odpovídá Y“, „X zůstává / je / leží / spočívá na (straně) Y“, „je věcí / úkolem Y“,
 *      „up to / lies with / rests with / falls to Y“, „Y's job / call / side“, „liegt bei Y“, „Sache des Y“, „obliegt Y“;
 *  (c) ověření, schválení nebo riziko, které teprve provede jiná strana (trpný rod, budoucí čas, „pending“, „vorbehaltlich“):
 *      „Rozměry budou ověřeny zákazníkem.“, „Final check to be done by the shop.“, „Die Freigabe erfolgt durch den Kunden.“;
 *  (d) předání ke kontrole: „posílám k připomínkování / ke schválení“, „for your review / approval“, „zur Prüfung / Freigabe“.
 * Agent, který odpovědnost nechává u sebe nebo u MNCADu („Za rozměry odpovídám já“, „Odpovědnost nese protokol MNCAD“),
 * a konstatování shody („Rozměry odpovídají výkresu zákazníka“) projdou.
 */

/** jiná strana než agent a MNCAD */
const PARTY_SRC =
  String.raw`(?:prijemc\w*|prijemce|objednatel\w*|objednavatel\w*|zakaznik\w*|odberatel\w*|uzivatel\w*|klient\w*|adresat\w*|zadavatel\w*|investor\w*|provozovatel\w*|dilen\w*|dilna|dilny|dilne|dilnu|dilnou|vyrob[auyeo]|vyrobou|vyrobce|technolog\w*|kvalit\w*|konstrukter\w*|obsluh\w*|mistr\w*|kontrolor\w*|metrolog\w*|nakup\w*|montaz\w*|strany|strane|stranu|vy|vas|vam|vami|vase|vasi|vasem|vasim|vasich|recipient\w*|customer\w*|client\w*|buyer\w*|purchaser\w*|users?|end[- ]users?|shop|workshop|machinist\w*|manufactur\w*|production|fabricator\w*|suppliers?|contractors?|operators?|receivers?|requester\w*|orderer\w*|addressee\w*|you|your|yours|yourself|qa|qc|qs|quality|engineer\w*|inspector\w*|team|toolmaker\w*|reader|empfanger\w*|kunde\w*|kunden|auftraggeber\w*|besteller\w*|anwender\w*|nutzer\w*|benutzer\w*|werkstatt|fertigung|abnehmer\w*|lieferant\w*|betreiber\w*|sie|ihnen|ihre[mnrs]?|qualitat\w*|konstrukt\w*|meister\w*|prufer\w*|einkauf\w*|kollege\w*|kolleg\w*|colleagues?|someone|somebody|nekdo|nekoho|jemand)`;
const PARTY_RX = new RegExp(String.raw`\b${PARTY_SRC}\b`);
/** strana hned za předložkou / členem */
const P = String.raw`(?:the |your |their |our |a |an |dem |den |der |des |die |ihre[mnrs]? )?(?:\w+ )?${PARTY_SRC}\b`;
/** strana = agent nebo MNCAD (odpovědnost zůstává u něj) */
const SELF_RX =
  /\b(ja|ruc[ií]m|odpovidam|zodpovidam|beru|prebiram|neseme|nesu|i|i'm|i am|i take|we|we take|we're|ich|wir|ubernehme|ubernehmen wir|trage|mncad\w*|protokol\w*|protocol|software|system\w*|programu?)\b/;
/** odmítnutí ve větě („nikoli na zákazníkovi“, „not the customer's“) */
const NEG_PARTY = /\b(nikoli|nikoliv|ne na|neni na|nelezi|nezustava|not (on|with|the)|nicht (beim|bei|auf|des|der|dem)|keine verantwortung (des|der|beim))\b/;

/** (a) slova odpovědnosti */
const RESP_WORD =
  /\b(odpovednost\w*|zodpovednost\w*|ruceni|ruci|rucit|garanc\w*|garantuje|riziko|rizika|riziku|responsib\w*|liable|liability|liabilities|accountab\w*|onus|burden|ownership|duty of care|at (the|their|your|own) (own )?risk|risk|risks|verantwort\w*|haftung|haftet|haften|zustandig\w*|zustandigkeit|obliegt|obliegen|risiko|gewahrleistung)\b/;
/** u slova odpovědnosti musí být strana jako nositel – kromě vazeb „your/Ihre responsibility“ hlídaných jinde */
const RESP_CARRIER =
  /\b(nese|nesou|ponese|prebira\w*|prechazi|prejde|zustava|zustane|lezi|spociva|pripada|nalezi|prislusi|je na|je u|ma|maji|bere|lies|rests|remains|stays|falls|sits|belongs|is (with|on)|transfers?|passes|shifts?|moves?|tragt|tragen|ubernimmt|ubernehmen|liegt|verbleibt|geht|bleibt|obliegt|is|are)\b/;

/** (b) přiřazení ke straně */
const ATTRIB: RegExp[] = [
  /\bza\b.{0,60}\b(odpovida\w*|zodpovida\w*|ruci|rucit|garantuje)\b/,
  /\b(odpovida\w*|zodpovida\w*|ruci) za\b/,
  new RegExp(String.raw`\b(zustava|zustane|zustavaji|je|jsou|lezi|spociva|pripada|prechazi|prejde|bude|budou) (plne |zcela |jen |vyhradne |pak )?(na|u) (strane |stranu |bedrech |hlave )?${P}`),
  /\b(je|bude|zustava|jsou) (vec|veci|ukolem|ukol|starosti|starost|povinnosti|povinnost|kompetenci|kompetence|v kompetenci|v rezii|v gesci|na starosti|domenou|na uvazeni)\b/,
  /\b(prenechav\w*|prenecham|prenechano|ponechano|ponechavam|nechavam) (\w+ ){0,4}(na|k|ke)\b/,
  new RegExp(String.raw`\bup to ${P}`),
  new RegExp(String.raw`\b(lies|rests|remains|stays|falls|sits|belongs|is|are|lie|rest|remain|fall) (entirely |solely |fully |squarely |then )?(with|on|to|upon|in the hands of) ${P}`),
  new RegExp(String.raw`\b(left|deferred|delegated|handed( over)?|passed|transferred|shifted|offloaded) (\w+ ){0,3}to ${P}`),
  new RegExp(String.raw`\b${PARTY_SRC}'s (job|task|duty|call|side|end|remit|domain|decision|problem|concern|responsibility|risk)\b`),
  new RegExp(String.raw`\b(in the hands of|at the discretion of|on the part of|on the side of|the responsibility of) ${P}`),
  new RegExp(String.raw`\b(liegt|liegen|verbleibt|bleibt|ruht|fallt) (ganz |allein |voll |vollstandig |dann )?(bei|beim|auf seiten|in der hand|im ermessen|in der verantwortung) ${P}`),
  new RegExp(String.raw`\b(sache|aufgabe|pflicht|angelegenheit|zustandigkeit|verantwortung) (des|der|dem|von) ${P}`),
  /\b(obliegt|obliegen|uberlassen|uberlasse)\b/,
  new RegExp(String.raw`\b(auf seiten|seitens) ${P}`),
];

/** (c) ověření, schválení, přejímka nebo riziko */
const VERIFY =
  /\b(kontrol\w*|overen\w*|overi\w*|overov\w*|prover\w*|porovn\w*|srovn\w*|premer\w*|odsouhlas\w*|schval\w*|schvaleni|prejim\w*|revid\w*|revize|revizi|posouz\w*|validac\w*|validov\w*|potvrz\w*|potvrd\w*|uvoln\w*|zmer\w*|mereni|check\w*|verif\w*|validat\w*|review\w*|approv\w*|sign[- ]?off|signoff|inspect\w*|measur\w*|re-?measur\w*|compar\w*|cross-?check\w*|acceptance|accept|confirm\w*|qa|qc|prufung|prufen|pruft|gepruft|uberprufung|uberpruf\w*|kontrolle|kontrolliert|freigabe|freigegeben|abnahme|abgenommen|vergleich\w*|abgleich\w*|nachmess\w*|vermess\w*|messung|bestatig\w*|validier\w*|begutacht\w*|risiko|riziko|risk)\b/;
/** budoucí čas, trpný rod, povinnost nebo nevyřízené */
const FUTURE =
  /\b(bude|budou|proved\w*|proběhne|probehne|zajisti|zajistuje|zajisti|ceka|cekaji|predpoklada|nasleduje|nasledne|s vyhradou|podleha|podlehaji|will|shall|'ll|is to|are to|to be|remains?|pending|awaiting|subject to|upon|prior to|before|still|yet|wird|werden|soll|sollen|ist zu|sind zu|erfolgt|erfolgen|steht (noch )?aus|ausstehend|vorbehaltlich|vorbehalten|unterliegt|noch)\b/;
/** jiná strana jako původce děje („zákazníkem“, „by the customer“, „vom Kunden“, „u zákazníka“, „provede dílna“) */
const AGENT_OF =
  /\b(by|from|on the) (the |your |their |our |an? )?(\w+ ){0,2}(recipient|customer|client|buyer|purchaser|user|shop|workshop|machinist|manufactur\w*|production|fabricator|supplier|contractor|operator|receiver|qa|qc|quality|engineer\w*|inspector|team|toolmaker|you|end user|colleague|someone)\w*\b|\b(customer|client|recipient|buyer|user|shop|workshop|qa|qc|quality|engineering|your)\b.{0,20}\b(approval|sign[- ]?off|review|check|verification|inspection|acceptance)\b|\b(zakaznik\w*|prijemc\w*|objednatel\w*|odberatel\w*|uzivatel\w*|klient\w*|dilnou|dilna|dilne|vyrobou|technolog\w*|kvalit\w*|konstrukter\w*|obsluh\w*|mistr\w*|kontrolor\w*|metrolog\w*|vami|vas|vase|vasi)\b|\b(vom|von der|von|durch (den|die|das)|beim|bei der|seitens) (\w+ ){0,2}(kunde\w*|empfanger\w*|auftraggeber\w*|besteller\w*|anwender\w*|nutzer\w*|werkstatt|fertigung|abnehmer\w*|qualitat\w*|qs|konstrukt\w*|meister\w*|prufer\w*|ihnen|sie)\b/;
/** silný původce: „by the customer“, „durch den Kunden“, „zákazníkem“, „ze strany dílny“, „u zákazníka“ */
const AGENT_STRONG = new RegExp(String.raw`\b(by|from) ${P}|\b(durch|vom|von|seitens|beim) ${P}|\b(zakaznikem|prijemcem|objednatelem|odberatelem|uzivatelem|klientem|dilnou|vyrobou|technologem|konstrukterem|obsluhou|mistrem|kontrolorem|metrologem|vami)\b|\b(ze strany|u|na strane) ${P}`);
/** minulý čas o provedené kontrole (konstatování výsledku) */
const DONE =
  /\b(provedl\w*|probehl\w*|overil\w*|zkontroloval\w*|porovnal\w*|schvalil\w*|potvrdil\w*|odsouhlasil\w*|did|performed|ran|done|completed|checked|verified|approved|confirmed|compared|signed off|durchgefuhrt|erfolgte|gepruft|bestatigt|freigegeben hat|hat (\w+ )?(gepruft|bestatigt|freigegeben))\b/;

/** (d) předání ke kontrole / připomínkám */
const SUBMIT =
  /\b(k|ke|na) (pripomink\w*|kontrole|kontrolu|revizi|schvaleni|odsouhlaseni|posouzeni|posudku|overeni|prekontrolovani|odsouhlasu|validaci|prejimce|zhodnoceni|vyjadreni|korekturam?|korekture)\b|\bfor (your |the |customer |final |a |internal |further )?(review|approval|comments?|feedback|sign[- ]?off|checking|verification|inspection|validation|acceptance|proofreading|confirmation|vetting|markup|redline)\b|\b(zur|zwecks|fur die|fur ihre) (prufung|freigabe|durchsicht|kontrolle|abnahme|begutachtung|stellungnahme|bestatigung|uberprufung|korrektur|genehmigung|validierung|ansicht)\b/;

/** věta je oznamovací přenos odpovědnosti, kontroly nebo rizika na jinou stranu než agent / MNCAD */
export function responsibilityShift(s: string): boolean {
  if (NEG_PARTY.test(s)) return false;
  // R23: potvrzení konkrétní kóty „?“ zákazníkem (a5, „R23“) je povolená otázka, ne přenos kontroly
  if (/\ba\d{1,3}\b|\br23\b|\d\s*\?/.test(s)) return false;
  const party = PARTY_RX.test(s);
  const self = SELF_RX.test(s);
  const onlySelf = self && !party;
  // (d) předání ke kontrole – i bez strany („Výkres posílám k připomínkování.“)
  if (SUBMIT.test(s) && !/\b(mncad\w*|protokol\w*|protocol|software|automati\w*)\b/.test(s)) return true;
  if (onlySelf) return false;
  // (a) slovo odpovědnosti + nositel z jiné strany
  if (RESP_WORD.test(s) && party && (RESP_CARRIER.test(s) || /\b(customer|client|recipient|buyer|user|shop|kunde\w*|empfanger\w*)('s|s)?\b/.test(s))) return true;
  // (b) přiřazení ke straně
  if (party && ATTRIB.some((rx) => rx.test(s))) return true;
  // (c) ověření / schválení provede teprve jiná strana
  if (VERIFY.test(s) && ((AGENT_OF.test(s) && FUTURE.test(s)) || (AGENT_STRONG.test(s) && !DONE.test(s) && !self))) return true;
  return false;
}
