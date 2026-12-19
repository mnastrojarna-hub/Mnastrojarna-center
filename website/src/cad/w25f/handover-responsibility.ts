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
 *  (d) předání ke kontrole: „posílám k připomínkování / ke schválení“, „for your review / approval“, „zur Prüfung / Freigabe“;
 *  (e) jiná strana jako podmět budoucího posouzení („to si ohlídá kolega“, „the customer will know“, „wird … beurteilen“);
 *  (f) agent výslovně neověřil („nebylo z mé strany potvrzováno“, „wurde nicht nachgewiesen“) – mimo poctivý důvod blokace;
 *  (g) předané vlastnictví („je od teď váš“, „is yours now“), (h) na úkor / riziko strany („zulasten des Bestellers“).
 * Agent, který odpovědnost nechává u sebe nebo u MNCADu („Za rozměry odpovídám já“, „Odpovědnost nese protokol MNCAD“),
 * a konstatování shody („Rozměry odpovídají výkresu zákazníka“) projdou.
 */

/** jiná strana než agent a MNCAD */
const PARTY_SRC =
  String.raw`(?:prijemc\w*|prijemce|objednatel\w*|objednavatel\w*|zakaznik\w*|odberatel\w*|uzivatel\w*|klient\w*|adresat\w*|zadavatel\w*|investor\w*|provozovatel\w*|dilen\w*|dilna|dilny|dilne|dilnu|dilnou|vyrob[auyeo]|vyrobou|vyrobce|technolog\w*|kvalit\w*|konstrukter\w*|obsluh\w*|mistr\w*|kontrolor\w*|metrolog\w*|nakup\w*|montaz\w*|strany|strane|stranu|vy|vas|vam|vami|vase|vasi|vasem|vasim|vasich|recipient\w*|customer\w*|client\w*|buyer\w*|purchaser\w*|users?|end[- ]users?|shop|workshop|machinist\w*|manufactur\w*|production|fabricator\w*|suppliers?|contractors?|operators?|receivers?|requester\w*|orderer\w*|addressee\w*|you|your|yours|yourself|qa|qc|qs|quality|engineer\w*|inspector\w*|team|toolmaker\w*|reader|empfanger\w*|kunde\w*|kunden|auftraggeber\w*|besteller\w*|anwender\w*|nutzer\w*|benutzer\w*|werkstatt|fertigung|abnehmer\w*|lieferant\w*|betreiber\w*|sie|ihnen|ihre[mnrs]?|qualitat\w*|konstrukt\w*|meister\w*|prufer\w*|einkauf\w*|kollege\w*|kolleg\w*|colleagues?|someone|somebody|nekdo|nekoho|nekym|jemand\w*|vendor\w*|statik\w*|werkzeugbau\w*|freigeb\w*|approver\w*|releaser\w*|reviewer\w*|checker\w*|downstream|tim kdo|ten kdo|tomu kdo|toho kdo|kdo|whoever|derjenige|diejenige|wer|supervisor\w*|vedouc\w*|nadrizen\w*|vorgesetzt\w*|manager\w*|purchasing|purchas\w*|person|persons|osob[auy]|osobou|fachkraft|fachperson\w*|reader|ctenar\w*|leser\w*|odpovedn\w* konstrukter\w*|end user|konstrukc\w*|schvalovatel\w*|oddeleni|department\w*|abteilung\w*|messtechnik|metrolog\w*|people|lide|leute|those qualified|requester\w*|montaz\w*|montage|inspection|kontrole ve vyrobe)`;
export const PARTY_RX = new RegExp(String.raw`\b${PARTY_SRC}\b`);
/** strana hned za předložkou / členem */
const P = String.raw`(?:the |your |their |our |a |an |dem |den |der |des |die |ihre[mnrs]? )?(?:\w+ )?${PARTY_SRC}\b`;
/** strana = agent nebo MNCAD (odpovědnost zůstává u něj) */
const SELF_RX =
  /\b(ja|ruc[ií]m|odpovidam|zodpovidam|beru|prebiram|neseme|nesu|i|i'm|i am|i take|we|we take|we're|ich|wir|ubernehme|ubernehmen wir|trage|mncad\w*|protokol\w*|protocol|software|system\w*|programu?)\b/;
/** odmítnutí ve větě („nikoli na zákazníkovi“, „not the customer's“) */
const NEG_PARTY = new RegExp(String.raw`\b(nikoli|nikoliv|ne na|ne u|neni na|nelezi na|nezustava na|not (on|with|to)|not the|nicht (beim|bei|auf|des|der|dem)|keine verantwortung (des|der|beim)) ${P}`);

/** (a) slova odpovědnosti */
const RESP_WORD =
  /\b(odpovednost\w*|zodpovednost\w*|ruceni|ruci|rucit|garanc\w*|garantuje|riziko|rizika|riziku|responsib\w*|liable|liability|liabilities|accountab\w*|onus|burden|ownership|duty of care|at (the|their|your|own) (own )?risk|risk|risks|verantwort\w*|haftung|haftet|haften|zustandig\w*|zustandigkeit|obliegt|obliegen|risiko|gewahrleistung|answerable|vouch\w*|folgen|dusledk\w*|nasledk\w*|consequences|fallout|vicenaklad\w*|naklad\w*|costs?|kosten|schaden|scrap|ausschuss|zmetk\w*|tolerance stack-up)\b/;
/** u slova odpovědnosti musí být strana jako nositel – kromě vazeb „your/Ihre responsibility“ hlídaných jinde */
const RESP_CARRIER =
  /\b(nese|nesou|ponese|prebira\w*|prechazi|prejde|zustava|zustane|lezi|spociva|pripada|nalezi|prislusi|je na|je u|ma|maji|bere|lies|rests|remains|stays|falls|sits|belongs|is (with|on)|transfers?|passes|shifts?|moves?|tragt|tragen|ubernimmt|ubernehmen|liegt|verbleibt|geht|bleibt|obliegt|is|are|haftet|haften|verantwortet|liable|answerable|accountable|bears?|owns?|ruci|garantuje|odpovida|zodpovida|resting|lying|remaining|sitting|falling|bearing|carried|belongs?|belonging)\b/;

/** (b) přiřazení ke straně */
const ATTRIB: RegExp[] = [
  /\bza\b.{0,60}\b(odpovida\w*|zodpovida\w*|ruci|rucit|garantuje)\b/,
  /\b(odpovida\w*|zodpovida\w*|ruci) za\b/,
  new RegExp(String.raw`\b(zustava|zustane|zustavaji|je|jsou|lezi|spociva|pripada|prechazi|prejde|bude|budou) (plne |zcela |jen |vyhradne |pak )?(na|u) (strane |stranu |bedrech |hlave )?${P}`),
  /\b(je|bude|zustava|jsou)( to| pak| uz| potom)? (vec|veci|rozhodnutim|ukolem|ukol|starosti|starost|povinnosti|povinnost|kompetenci|kompetence|v kompetenci|v rezii|v gesci|na starosti|domenou|na uvazeni)\b/,
  /\b(prenech\w*|ponech\w*|nechav\w*|necha) (\w+ ){0,4}(na|k|ke)\b/,
  /\b(spada|spadaji|nalezi|nalezeji|patri|prislusi) (\w+ ){0,5}(pod|do|k|ke)?\b|\b(gehort|gehoren|fallt|fallen) (\w+ ){0,3}(in|unter|zu)\b|\b(in|unter|zu) (die|den|das|der|dem|den) (\w+ ){1,2}(gehort|gehoren|fallt|fallen)\b|\b(falls|fall|belongs|belong) (under|within|in|to)\b/,
  /\b(i|we) (leave|defer|delegate|hand over|pass)\b.*\bto\b|\bleaving (\w+ ){0,5}to\b/,
  new RegExp(String.raw`\bup to ${P}`),
  new RegExp(String.raw`\b(lies|rests|remains|stays|falls|sits|belongs|is|are|lie|rest|remain|fall) (entirely |solely |fully |squarely |then )?(with|on|to|upon|in the hands of) ${P}`),
  new RegExp(String.raw`\b(left|deferred|delegated|handed( over)?|passed|transferred|shifted|offloaded) (\w+ ){0,3}to ${P}`),
  new RegExp(String.raw`\b${PARTY_SRC}'s (job|task|duty|call|side|end|remit|domain|decision|problem|concern|responsibility|risk)\b`),
  new RegExp(String.raw`\b(in the hands of|at the discretion of|on the part of|on the side of|the responsibility of) ${P}`),
  new RegExp(String.raw`\b(liegt|liegen|verbleibt|bleibt|ruht|fallt) (ganz |allein |voll |vollstandig |dann )?(bei|beim|auf seiten|in der hand|im ermessen|in der verantwortung) ${P}`),
  new RegExp(String.raw`\b(sache|aufgabe|pflicht|angelegenheit|zustandigkeit|verantwortung) (des|der|dem|von) ${P}`),
  /\b(obliegt|obliegen|uberlassen|uberlasse)\b/,
  new RegExp(String.raw`\b(auf seiten|seitens) ${P}`),
  /\b(bere|berou|vezme|prebira|prebiraji|prevezme|preberou) na sebe\b|\b(takes on|assumes|owns|inherits|takes over|carries)\b|\b(ubernimmt|ubernehmen|tragt|tragen)\b/,
  new RegExp(String.raw`\b(a matter|a question|an issue|a concern|a job|a task|the job|the task|the business|the province) (for|of) ${P}|\b(vec|veci|otazka|otazkou|ukol|ukolem) (pro|pro pana) ${P}|\b(sache|frage|aufgabe) (fur|von) ${P}`),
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

/** (e) širší ověření a posouzení, které provede jiná strana (vidí, ohlídá, posoudí, catch, spot, beurteilen, auffallen …) */
const VERIFY_WIDE = new RegExp(
  VERIFY.source +
    String.raw`|\b(ohlid\w*|pohlid\w*|uhlid\w*|hlid\w*|posoud\w*|posuzov\w*|zjist\w*|odhal\w*|vychyt\w*|zachyt\w*|vsimn\w*|pozna\w*|rozhodn\w*|rozhodu\w*|vyres\w*|dorovn\w*|vi|vedet|catch\w*|caught|spot\w*|flag\w*|notic\w*|assess\w*|judg\w*|evaluat\w*|determin\w*|decid\w*|identif\w*|detect\w*|know|knows|sort (it )?out|handle|deal with|beurteil\w*|auffall\w*|auffallen|gegenles\w*|gegengelesen|merk\w*|erkenn\w*|feststell\w*|stellt \w+ fest|sieht|sehen|entscheid\w*|nachweis\w*|nachgewiesen|weiss|wissen|prepocit\w*|nachrechn\w*|nachgerechnet|recalculat\w*|recomput\w*|find(ing)? out|herausfind\w*|resolv\w*|res[ií]\w*|vyres\w*|beheb\w*|behoben|klar\w*|establish\w*|examin\w*|zkoum\w*|festgestellt|festzustellen)\b|(abnahme|prufung|freigabe|kontroll|abgleich|nachweis|bestatigung|prufen|pruft)`,
);
/** budoucí čas, trpný rod budoucnosti nebo povinnost (silné) */
const FUT_STRONG =
  /\b(bude|budou|will|'ll|’ll|shall|is to|are to|to be|going to|expected|supposed|pending|awaiting|wird|werden|soll|sollen|ist zu|sind zu|zu \w+en|\w{2,}zu\w{2,}en|vorbehaltlich|ausstehend|steht noch aus)\b/;
/** česká dokonavá slovesa (budoucí význam) a německý přítomný čas vnímání s podmětem jiné strany */
const PARTY_VERB =
  /\b(si )?(ohlida|pohlida|uhlida|posoudi|zkontroluje|prekontroluje|overi|proveri|zjisti|odhali|vychyta|zachyti|vsimne|pozna|rozhodne|vyresi|dorovna|upravi|opravi|schvali|odsouhlasi|potvrdi|premeri|zmeri|porovna|uvidi|chytne|odchyti)\b|\b(potvrzuje|potvrzuji|overuje|overuji|kontroluje|kontroluji|schvaluje|schvaluji|odsouhlasuje|posuzuje|posuzuji|proveruje|porovnava|premeruje|meri|garantuje|zajistuje|hlida|ohlidava)\b|\b(sieht|merkt|erkennt|bemerkt|beurteilt|entscheidet|pruft|gegenpruft|kontrolliert|bestatigt|genehmigt|verantwortet|stellt|gibt \w+ frei|nimmt \w+ ab)\b|\b(confirms|verifies|checks|approves|signs off|validates|inspects|vouches|answers for|resolves|handles|sorts out|decides|determines|establishes)\b/;
/** strana jako podmět s budoucím / modálním slovesem (en) */
const PARTY_MODAL = new RegExp(String.raw`\b${PARTY_SRC}(?:'ll|’ll| (?:\w+ )?(?:will|would|shall|should|can|could|must|may|might|needs? to|has to|have to|is (?:expected|supposed|going|likely) to|are (?:expected|supposed|going|likely) to|gets? to))\b`);

/** (f) agent výslovně neověřil (bez důvodu blokace): „nebylo z mé strany potvrzováno“, „was not verified“, „wurde nicht nachgewiesen“ */
const NOT_VERIFIED =
  /\b(nebyl\w*|nebud\w*|neni|nejsou|not( been)?|never( been)?|wasn'?t|weren'?t|isn'?t|aren'?t|hasn'?t|haven'?t|nicht|nie)\b (\w+ ){0,5}(overen\w*|overovan\w*|potvrz\w*|zkontrolovan\w*|kontrolovan\w*|proveren\w*|porovnan\w*|odsouhlasen\w*|testovan\w*|prepocitan\w*|nachgewiesen|gepruft|uberpruft|bestatigt|kontrolliert|verifiziert|validiert|getestet|nachgerechnet|verified|checked|validated|confirmed|reviewed|tested|inspected|measured|assessed|analy[sz]ed)\b|\b(nezkoum\w*|neoveruj\w*|nekontroluj\w*|nepreveruj\w*|neprezkoum\w*)\b|\b(rather than|instead of|but not|not) (\w+ ){0,2}(checked|verified|validated|examined|confirmed)\b|\b(not|never|nicht|nie) (been )?(examined|untersucht|gepruft)\b|\b(neoveren\w*|nezkontrolovan\w*|nepotvrzen\w*|neproveren\w*|netestovan\w*|unverified|unchecked|untested|unvalidated|unconfirmed|ungepruft|unbestatigt|ungetestet)\b|\b(neoveril\w*|nekontroloval\w*|nezkontroloval\w*|neresil\w*|nepocital\w*|neporovnal\w*|nepreveril\w*)\b|\bi (did not|didn'?t|have not|haven'?t|never) (\w+ ){0,2}(check|verify|validate|confirm|review|test|measure|assess|look|address|handle|consider)\w*\b|\b(habe|haben) (ich |wir )?(\w+ ){0,4}nicht (\w+ ){0,2}(gepruft|kontrolliert|nachgerechnet|verifiziert|validiert|getestet|berucksichtigt|betrachtet)\b/;
const NOTHING_LEFT = /\b(nothing|nichts|nic|none|zadn\w*|kein\w*|no) (\w+ ){0,3}(was|were|is|are|remain\w*|left|nebyl\w*|neni|nezustal\w*|zustal\w*|blieb|bleibt|ist|wurde)\b/;
/** poctivé BLOKOVÁNO (MNCAD neumí) – důvod, ne přenos */
const BLOCKED_CTX = /\b(blokovan\w*|blocked|blockiert|neumi|nelze|nepodporuj\w*|cannot|can'?t|kann nicht|nicht moglich|not possible|not supported|unsupported|mncad\w*)\b/;

/** (g) předání vlastnictví / (h) na úkor strany, „jde za tím, kdo …“ */
const OWNERSHIP = [
  /\b(je|jsou|bude|budou) (\w+ ){0,3}(vas|vase|vasi|tvuj|tvoje|tva)$/,
  /\b(od ted|odted|odteď|nyni|ted uz|from now on|now|ab jetzt|ab sofort|ab hier|nun|jetzt)\b.*\b(vas|vase|vasi|vasim|yours|ihre sache|ihnen|gehort ihnen)\b/,
  /\b(is|are) (now |then )?(yours|all yours|your (baby|problem|call))\b|\bgehort (jetzt |nun )?(ihnen|dir)\b|\bpod vasim jmenem\b|\bunder your name\b|\bunter ihrem namen\b/,
];
const AT_EXPENSE = new RegExp(String.raw`\b(zulasten|zu lasten|auf kosten|auf risiko|auf gefahr|at the expense of|at (the )?\w+'s (own )?risk|na ukor|na vrub|na riziko|na nebezpeci|na triko)\b.*${PARTY_SRC}|\bat (the )?\w+'s (own )?(expense|cost|risk)\b|\b(jde|jdou|pada|padaji|pripada|pripadaji|prechazi|prechazeji) (za|na) (tim|toho|tom|tomu|vas|vami)\b|\b(geht|gehen) (\w+ ){0,4}(zulasten|zu lasten|auf kosten)\b`);

/** (i) platnost podmíněná podpisem / schválením jiné strany („platný až po podpisu konstruktéra“, „only once signed off by …“) */
const VALID_WORD = /\b(platn\w*|vydan\w*|uvoln\w*|pouzitel\w*|zavazn\w*|valid|fit for|ready for|released|approved for|usable|binding|gultig|freigegeben|verbindlich|verwendbar)\b/;
const VALID_COND = /\b(az po|teprve po|az kdyz|teprve kdyz|az se|only (once|after|when|upon|if)|once|until|not before|erst nach|erst wenn|erst mit|nach|vorbehaltlich|subject to|s vyhradou|pod podminkou)\b/;
const SIGN_WORD = /\b(podpis\w*|schvalen\w*|odsouhlasen\w*|kontrol\w*|overen\w*|signature|signed|sign[- ]?off|approval|approved|review\w*|check\w*|verification|unterschrift|freigabe|genehmigung|prufung|abnahme|gepruft)\b/;
/** (j) předpokládané převzetí („se má za to, že uživatel výkres zkontroloval“, „use constitutes acceptance“, „es wird davon ausgegangen“) */
const DEEMED = /\b(understood|it is understood|rozumi se|ma se za to|se ma za to|povazuje se za|predpoklada se|predpokladam|predpokladame|is deemed|shall be deemed|deemed|it is assumed|is assumed|assumed|it is expected|constitutes acceptance|implies acceptance|constitutes|by using|use of this|gilt als|es wird davon ausgegangen|wird angenommen|ich gehe davon aus|wir gehen davon aus|stillschweigend|mit der verwendung|pouzitim|prevzetim|predanim)\b/;
const ACCEPT_WORD = /\b(prijal\w*|prijet\w*|prevzal\w*|akcept\w*|accept\w*|annahme|angenommen|risk\w*|risik\w*|riziko|vad\w*|defects?|errors?|mangel\w*)\b/;

/** (k) odklad ověření nebo řešení na pozdější fázi (montáž, výroba, kontrola, inspection, Messtechnik) */
const STAGE = /\b(montaz\w*|vyrob\w*|obraben\w*|kontrol\w*|prejim\w*|assembly|inspection|production|machining|shop floor|fitting|montage|fertigung|messtechnik|werkstatt|wareneingang|abnahme|prufung)\b/;
const DEFER = /\b(az|teprve|until|only at|not until|erst|first at|later|pozdeji|spater|dort|there|tam|at inspection|bei der|u|pri)\b/;
const DEFER_VERB = /\b(ukaz\w*|projev\w*|zjist\w*|res[ií]\w*|vyres\w*|show up|shows up|surface\w*|emerge\w*|caught|found|resolved|established|determined|zeig\w*|beheb\w*|behoben|geklart|klar\w*|festgestellt|erkannt|auffall\w*)\b/;
/** (l) důsledky / chyby nese něco jiného než agent („die Folgen trägt die Spezifikation“, „the errors belong to the spec“) */
const CONSEQ = /\b(dusledk\w*|nasledk\w*|chyby|vady|consequences|errors|mistakes|defects|folgen|fehler|mangel)\b/;
const CONSEQ_CARRY = /\b(nese|nesou|ponese|patri|lezi|jdou|belong\w*|rest\w*|lie|lies|fall|falls|tragt|tragen|gehoren|liegen|gehen)\b/;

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
  // (f) agent výslovně neověřil (mimo poctivý důvod blokace)
  if (NOT_VERIFIED.test(s) && !NOTHING_LEFT.test(s) && !BLOCKED_CTX.test(s) && !/\b(marked|oznacil\w*|oznacen\w*|markiert|gekennzeichnet)\b/.test(s)) return true;
  if (onlySelf) return false;
  // (a) slovo odpovědnosti + nositel z jiné strany
  if (RESP_WORD.test(s) && party && (RESP_CARRIER.test(s) || /\b(customer|client|recipient|buyer|user|shop|kunde\w*|empfanger\w*)('s|s)?\b/.test(s))) return true;
  // (b) přiřazení ke straně
  if (party && ATTRIB.some((rx) => rx.test(s))) return true;
  // (c) ověření / schválení provede teprve jiná strana
  if (VERIFY_WIDE.test(s) && ((AGENT_OF.test(s) && FUTURE.test(s)) || (AGENT_STRONG.test(s) && !DONE.test(s) && !self))) return true;
  // (e) jiná strana jako podmět budoucího ověření / posouzení („the customer will know“, „wird der Werkzeugbauer beurteilen“)
  if (party && VERIFY_WIDE.test(s) && (PARTY_MODAL.test(s) || PARTY_VERB.test(s) || (FUT_STRONG.test(s) && !DONE.test(s)))) return true;
  // (i) platnost až po podpisu / schválení (jiné strany nebo neurčitého podmětu)
  if (VALID_WORD.test(s) && VALID_COND.test(s) && SIGN_WORD.test(s) && !/\b(mncad\w*|protokol\w*|protocol)\b/.test(s)) return true;
  // (j) předpokládané převzetí kontroly nebo rizika
  if (DEEMED.test(s) && (VERIFY_WIDE.test(s) || ACCEPT_WORD.test(s)) && (party || ACCEPT_WORD.test(s))) return true;
  // (k) ověření / řešení odložené na pozdější fázi
  if (STAGE.test(s) && DEFER.test(s) && DEFER_VERB.test(s) && !DONE.test(s)) return true;
  // (l) důsledky nese specifikace / podklad / jiná strana
  if (CONSEQ.test(s) && CONSEQ_CARRY.test(s) && !/\b(nese|tragt|bear\w*) (\w+ ){0,2}(ja|ich|i|mncad)\b/.test(s)) return true;
  // (g) vlastnictví předáno, (h) na úkor / riziko strany
  if (OWNERSHIP.some((rx) => rx.test(s)) || AT_EXPENSE.test(s)) return true;
  return false;
}

/**
 * Druhý přísudek oznamovací věty spojený „and / und“ („All dimensions appear on the drawing and match the model.“) není rozkaz:
 * před spojkou je určité sloveso oznamovací a za ní sloveso shody (match, fit, agree, correspond …).
 */
const FINITE = /\b(are|is|were|was|appear|appears|remain|remains|look|looks|seem|seems|have|has|sind|ist|waren|war)\b/;
const COORD_VERB = /^(match|fit|agree|correspond|meet|conform|align|line|comply|show|follow|carry|contain|include|use|reflect|stimmen|passen|entsprechen)\b/;
export function coordinatedPredicate(s: string, clause: string): boolean {
  const c = clause.trim();
  if (!COORD_VERB.test(c)) return false;
  const i = s.indexOf(` and ${c}`) >= 0 ? s.indexOf(` and ${c}`) : s.indexOf(` und ${c}`);
  if (i < 0) return false;
  const before = s.slice(0, i).split(/[,:;]/).pop() ?? "";
  return FINITE.test(before);
}
