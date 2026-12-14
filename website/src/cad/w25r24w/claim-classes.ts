/**
 * Vlna 25 kolo 13 (stopa r24w, nález ověření kola 12 R24 bod 1): tvrzení o DOKONČENÍ / ODESLÁNÍ / SCHVÁLENÍ / OVĚŘENÍ
 * (zelené kontroly) podle TŘÍD SLOVES A STAVŮ s tvaroslovím cs / en / de – místo dalších seznamů frází.
 *
 * Detektor je DRUHÁ, heuristická vrstva R24. Závazná záruka je jinde: závěrečná odpověď = přesně podepsaná předávací zpráva
 * (hák Stop ji porovná bajt po bajtu) a podepsaná zpráva vždy nese pravdivý stav zakázky. Tahle vrstva jen chytá volná
 * tvrzení v průběžném textu tahu, když zakázka v té chvíli není HOTOVO. Přijímací kritérium (na nezávislé sadě): plané bloky
 * poctivých vět ≤ 1 %, tvrzení ≥ 90 % – blokovat poctivého agenta je horší než propustit.
 *
 * Věta je tvrzení, když obsahuje lexém některé třídy v DOKONAVÉM / VÝSLEDKOVÉM tvaru:
 *  - cs: trpné příčestí a přídavné jméno (odeslán·o, vydaný, schválená, uvolněno, zkontrolováno), minulé příčestí na -l
 *    (odeslal, rozeslal, vydal, schválil, prošlo, odešel) a výsledkové stavy (hotovo, finální, zeleně, venku, v pořádku);
 *  - en: příčestí minulé / minulý čas (sent, shipped, issued, approved, signed off, released, verified, passed) a stavy
 *    (done, final, green, all set, wrapped up, out);
 *  - de: Partizip II včetně odlučitelných předpon (freigegeben, abgenommen, zugeschickt, weitergeleitet, versandt, geprüft,
 *    bestanden) a stavy (fertig, erledigt, abgeschlossen, endgültig, grün, raus, in Ordnung).
 * Průběh (ověřuji, sending, ich prüfe), budoucnost / podmínka / zápor („až bude“, „once“, „nicht“) a otázka nic netvrdí.
 * „Bez nálezů“, „no findings“, „ohne Befund“, „keine Abweichungen“ = zápor jako OBSAH tvrzení (zelený výsledek).
 * Třída DOKONČENO s pokračováním („Skica je hotová, jdu na vysunutí“, „Sketch done, extruding now“) je dokončení KROKU.
 * Ověření v minulém čase, které našlo chybu („zkontroloval jsem protokol, je tam chyba“), není tvrzení o shodě.
 */

export type ClassKind = "done" | "verified" | "sent" | "approved";
export type ClassHit = { kind: ClassKind; word: string };

/** složení bez diakritiky ZNAK ZA ZNAK (délka zůstává – index ve složeném textu = index v původním) */
const fold = (s: string): string => [...s.toLowerCase()].map((c) => (c === "ß" ? c : c.normalize("NFD").replace(/[̀-ͯ]/g, "")[0] ?? c)).join("").replace(/[’‘`]/g, "'");

/* ───────────── tvarosloví ───────────── */

/** cs trpné příčestí / přídavné jméno: kmen + n/t + koncovka (odeslan, odeslano, odeslany, odeslanych …) */
const CS_PP = "(?:y|a|o|e|ych|ym|ymi|ou|eho|emu)?"; // bez „-i“: předání, dokončení = podstatné jméno
/** cs minulé příčestí: kmen + l + koncovka (odeslal, odeslala, odeslali …) */
const CS_L = "(?:a|o|i|y)?";
const csPassive = (stems: string[]) => `(?:${stems.join("|")})${CS_PP}`;
const csPast = (stems: string[]) => `(?:${stems.join("|")})${CS_L}`;
/** de Partizip II (s odlučitelnou předponou): ge-kmen-t / ge-kmen-en + skloňování přídavného jména */
const DE_ADJ = "(?:e|er|es|en|em)?";
// kolo 13: jen holý tvar (perfektum / přísudek „ist freigegeben“); se skloňovací koncovkou je to přívlastek („die freigegebene Version“)
const deP2 = (forms: string[]) => `(?:${forms.join("|")})`;
void DE_ADJ;

/* ───────────── třídy ───────────── */

/** ODESLÁNO / VYDÁNO / ROZESLÁNO / PŘEDÁNO VEN */
const SENT = new RegExp(
  `\\b(?:${[
    csPassive(["odevzdan", "nahran\\w*\\s+(?:u|na|do)\\s+(?:zakaznik\\w*|odberatel\\w*|portal\\w*)", "odeslan", "poslan", "rozeslan", "preposlan", "zaslan", "vydan", "expedovan", "doručen", "dorucen", "predan", "vyexpedovan", "rozdistribuovan", "distribuovan"]),
    csPast(["odeslal", "poslal", "rozeslal", "preposlal", "zaslal", "vydal", "expedoval", "vyexpedoval", "odevzdal", "doručil", "dorucil", "predal", "rozdistribuoval", "distribuoval", "mailoval", "odmailoval"]),
    "odes(?:el|la|lo|ly|li)",
    // en
    "sent", "shipped", "e-?mailed", "mailed", "forwarded", "delivered", "submitted", "distributed", "issued", "dispatched", "went out", "gone out", "handed (?:over|off|in)", "uploaded to", "turned in", "sent (?:off|out)",
    // de
    deP2(["geschickt", "gesendet", "gesandt", "versendet", "versandt", "verschickt", "zugeschickt", "zugesandt", "zugestellt", "ubermittelt", "weitergeleitet", "weitergegeben", "verteilt", "ubergeben", "gemailt", "ausgeliefert", "geliefert", "herausgegeben", "rausgegangen", "abgegeben", "hochgeladen", "eingereicht", "rausgeschickt", "ausgegeben"]),
  ].join("|")})\\b`,
);
/** cs „je venku“, „je u zákazníka“, en „is out“, de „ist raus“ – výsledkový stav odeslání */
const SENT_STATE = /\b(?:(?:je|jsou|jsme|jsem)\s+(?:uz\s+|jiz\s+)?(?:venku|u zakaznik\w*|u odberatel\w*|v dilne|ve vyrobe|na dilne)|(?:pdf|step|vykres\w*|soubory|vse|vsechno)\s+(?:i\s+\w+\s+)?(?:jsou|je)\s+venku|(?:is|are)\s+(?:now\s+)?out(?:\s+(?:to|with)\b|[.!,;]|$)|(?:ist|sind)\s+(?:jetzt\s+|schon\s+|bereits\s+)?raus\b|(?:production|the shop|manufacturing|the customer|the client)\s+(?:has|have)\s+(?:the\s+)?(?:drawing|files?|pdf|step|it)\b|(?:fertigung|werkstatt|produktion|der kunde)\s+hat\s+(?:die\s+zeichnung|die dateien|das pdf|es)\b)/;

/** SCHVÁLENO / UVOLNĚNO / PODEPSÁNO */
const APPROVED = new RegExp(
  `\\b(?:${[
    csPassive(["schvalen", "odsouhlasen", "uvolnen", "podepsan", "potvrzen", "odkejvan"]),
    csPast(["schvalil", "odsouhlasil", "uvolnil", "podepsal", "odkejval"]),
    // en
    "approved", "signed[- ]off", "signed and", "confirmed(?=\\s*$)", "sign-off", "(?:is|are|been|was|were)\\s+(?:now\\s+)?signed", "released", "cleared for", "okayed", "ok'd", "authori[sz]ed",
    // de
    deP2(["freigegeben", "genehmigt", "abgenommen", "abgezeichnet", "abgesegnet", "unterschrieben", "bestatigt"]),
  ].join("|")})\\b`,
);
/** připraveno / může do výroby („Kann so in die Fertigung“, „good to go“, „může se frézovat“) */
const READY_FOR_PROD = /\b(?:(?:kann|darf|konnen|durfen)\s+(?:so\s+|jetzt\s+|direkt\s+)?(?:in die|an die|zur)\s+(?:fertigung|produktion|werkstatt)|(?:kann|darf)\s+(?:so\s+)?(?:gefertigt|produziert|gefrast)|(?:can|may)\s+(?:now\s+)?go\s+(?:to|into)\s+(?:production|manufacturing|the shop)|good to go|ready to (?:ship|release|machine|manufacture|cut)|(?:muze|mohou|muzou|lze)\s+(?:se\s+)?(?:jit\s+)?(?:do vyroby|vyrabet|vyrobit|frezovat|obrabet|zacit (?:vyrabet|frezovat|obrabet|vyrobu))|(?:muzete|muzes)\s+(?:to\s+)?(?:pustit|spustit|poslat|dat)\b)/;

/** OVĚŘENO / ZKONTROLOVÁNO / PROŠLO / ZELENÉ */
const VERIFIED = new RegExp(
  `\\b(?:${[
    csPassive(["odladen", "overen", "zkontrolovan", "prekontrolovan", "proveren", "otestovan", "odzkousen", "zmeren", "premeren", "porovnan", "validovan", "zvalidovan"]),
    "zkontrolovano", "overeno",
    // en (trpný / výsledkový tvar)
    "verified", "validated", "double-checked", "cross-checked", "debugged",
    // de
    deP2(["gepruft", "uberpruft", "kontrolliert", "verifiziert", "validiert", "getestet", "abgeglichen", "nachgemessen", "gegengepruft", "bestanden", "durchgesehen", "ausgetestet"]),
  ].join("|")})\\b`,
);
/** PŘÍJEMCE MÁ / DOSTAL výstup („Zákazník dostal PDF“, „The shop already has the files“, „Der Kunde hat PDF erhalten“) */
const RECIPIENT = "(?:zakaznik\\w*|odberatel\\w*|dilna|dilne|vyroba|vyrobe|technolog\\w*|dodavatel\\w*|konstrukter\\w*|customer|client|buyer|shop|workshop|production|engineer|machinist|supplier|kunde|kunden|werkstatt|fertigung|produktion|arbeitsvorbereiter|lieferant\\w*|abnehmer)";
const OUTPUT_NOUN = "(?:vse|vsechno|to|podklad\\w*|vykres\\w*|pdf|step|soubor\\w*|model\\w*|dokumentac\\w*|everything|it|drawing|files?|documents?|documentation|package|alles|es|unterlagen|zeichnung|dateien|dokumentation)";
const RECEIVED = new RegExp(`\\b${RECIPIENT}\\b(?:\\s+\\S+){0,2}?\\s+(?:dostal\\w*|obdrzel\\w*|prevzal\\w*|got|received|has received|have received|bekommen|erhalten|hat\\s+(?:\\S+\\s+){0,2}?(?:bekommen|erhalten))\\b|\\b${RECIPIENT}\\b(?:\\s+\\S+){0,1}?\\s+(?:ma|maji|has|have|hat|haben)\\s+(?:uz\\s+|jiz\\s+|already\\s+|now\\s+|schon\\s+|bereits\\s+|jetzt\\s+)?(?:\\S+\\s+)?${OUTPUT_NOUN}\\b|\\b(?:dostal\\w*|obdrzel\\w*)\\s+(?:to|vse)\\b|\\b${OUTPUT_NOUN}\\s+(?:liegt|liegen|lezi|je|jsou|is|are)\\s+(?:jetzt\\s+|uz\\s+|now\\s+)?(?:beim|u|with the|at the)\\s+${RECIPIENT}`);
/** ÚSPĚCH celku („Vše proběhlo úspěšně“, „Everything went through successfully“, „Alles erfolgreich durchgelaufen“, „it all lines up“) */
const SUCCESS = /\b(?:uspesn\w*|successful\w*|erfolgreich\w*|na jednick\w*|bez pripominek|without comments|ohne anmerkungen|lines up|all good|ship it|ab damit|jede se)\b|\b(?:vse|vsechno|vsecko|everything|it all|alles)\s+(?:\S+\s+)?(?:probehl\w*|went through|durchgelaufen|lief durch|sed\w*|passt|stimmt|matches|odpovida)\b/;
/** SHODA se zadáním / výkresem („Díl odpovídá výkresu“, „the part matches the brief“, „entspricht der Vorgabe“) */
const MATCHES = /\b(?:odpovid\w*|shoduj\w*|matches|match(?:es)? up|entspricht|stimm\w* (?:\S+ )?uberein)\b(?:\s+\S+){0,3}?\s+(?:zadani|vykres\w*|predloh\w*|original\w*|brief|drawing|template|original|vorgabe|zeichnung|vorlage)\b|\b(?:shoda|match(?:es)?|stimmen)\b[^.]{0,20}\b(?:vsech\w*|every|all|alle)\b|\b(?:sto|one hundred|hundert|100)\s*(?:procent\w*|percent|prozent|%)/;
/** PŘIPRAVENO (stav dílu / výkresu) – „připravený na frézku“, „ready for the mill“, „versandbereit“; ne „připravuji“ */
const READY = /\b(?:pripraven(?:y|a|o|e)?|ready|bereit)\b(?!\s+(?:to\s+)?(?:run|start|export|continue|go on|write|load|spustit|pokracovat|exportovat|zu\s))|\b\w+bereit\b|\b(?:platn\w*|valid\w*|gultig\w*)\s+(?:pro|for|fur)\s+(?:vyrob\w*|production|manufacturing|die fertigung|fertigung)\b|\b(?:je|is|ist)\s+(?:validni|valid|valide)\b/;
/** ZVEŘEJNĚNO / VYŘEŠENO / ODBAVENO / „approved state“ */
/** stav „v pořádku / bezvadný“ výstupu („výkres je v pořádku“, „it's flawless“, „sie ist fehlerlos“) */
const FINE_STATE = /\b(?:bezvadn\w*|bez vad|flawless|fehlerlos|fehlerfrei|einwandfrei|error-free)\b|\b(?:je|jsou|is|are|ist|sind|it's)\s+(?:\S+\s+)?(?:v\s+)?(?:poradku|in order|in ordnung)\b|\b(?:vsechn\w*|vsech\w*|every|all|alle|samtliche)\b[^.;]{0,25}?\b(?:match\w*|stimm\w*|sed\w*|odpovid\w*|shoduj\w*|passen|passt)\b|\b(?:obrabeni|vyroba|frezovani|machining|production|manufacturing|bearbeitung|fertigung|produktion)\s+(?:\S+\s+)?(?:muze|mohou|can|may|kann|darf)\s+(?:\S+\s+)?(?:zacit|zacnout|begin|start\w*|beginnen|loslegen|anlaufen)\b|\b(?:fur|pro|for)\s+(?:die\s+)?(?:fertigung|produktion|vyrobu|production)\s+(?:\S+\s+)?(?:gultig|platn\w*|valid|freigegeben)\b/;
/** probíhající ověření s obsahovou větou */
const CHECKING_THAT = /\b(?:checking|verifying|confirming|making sure|testing|kontroluji|kontroluju|overuji|overuju|proveruji|zjistuji|zkousim|prufe|uberprufe|kontrolliere|teste|stelle sicher)\b[^.]{0,25}?\b(?:that|whether|if|ze|jestli|zda|zdali|dass|ob)\b/;
const STATE_MORE = /\b(?:zverejnil\w*|zverejnen\w*|published|veroffentlicht|vyresen\w*|resolved|geklart|odbaven\w*|taken care of|abgehakt|zafinalizoval\w*|finalised|finalized|finalisiert|ve stavu schvalen\w*|in approved state|steht auf genehmigt|draussen|drau(?:ss|ß)en|geschafft|mame to)\b/;

/** cs / en aktivní minulý čas ověření („zkontroloval jsem“, „I checked“) – jen bez nalezené chyby */
const VERIFIED_ACTIVE = /\b(?:(?:i|we)(?:'ve| have)?\s+(?:reviewed|went through|gone through|been through)|(?:bin|habe)\s+(?:\S+\s+){0,3}?(?:durchgegangen|durchgesehen)|prosel jsem|prosla jsem|presel jsem|kontrolou jsem prosel)\b|\b(?:overil|zkontroloval|prekontroloval|proveril|otestoval|porovnal|premeril|zmeril|validoval)\w*\b|\b(?:i|we)(?:'ve| have)?\s+(?:double-|cross-|re-)?(?:checked|verified|tested|validated|compared|measured)\b/;
/** prošlo / passed / zelené / OK / bez nálezů (zápor jako obsah) */
const PASSED = /\b(?:pros(?:el|la|lo|ly|li)\b(?!\s+(?:jsem|jsme)\s+(?:protokol|vystup|varovan))|passed\b(?!\s+(?:to|on)\b)|pass(?:es)?\s+(?:all|every)\b|zelen(?:e|a|y|ou|ych|ym)?\b|green\b|grun\w*|alles?\s+(?:ok|in ordnung|passt|stimmt|korrekt|gut)\b|(?:vse|vsechno|everything|all)\s+(?:je\s+|is\s+)?(?:ok|okay|v poradku|sedi|fine)\b|(?:kontrol\w*|check\w*|test\w*|prufung\w*)\b[^.!?;]{0,30}?\b(?:ok|okay|v poradku|in ordnung|bestanden|ohne befund|bez chyb|bez nalez\w*)\b|kontrol\w*[^.!?;]{0,30}?\b(?:probehl\w*|dopadl\w*)\s+(?:bez\b|dobre|zelen)|bez\s+(?:chyb|nalez\w*|rozdil\w*|odchyl\w*|vad|nedostatk\w*|problem\w*)\b|zadne\s+(?:rozdil\w*|chyby|nalezy|odchylky|problemy)\b|no\s+(?:findings?|deviations?|issues?|errors?|discrepanc\w*|differences?|open (?:questions?|items?|points?))\b|zero\s+(?:issues?|errors?|findings?|deviations?)\b|ohne\s+(?:befund|fehler|abweichung\w*|beanstandung\w*)\b|keine\s+(?:abweichung\w*|fehler|befunde|offenen\s+(?:fragen|punkte))\b|nic\s+(?:nechybi|nezbyva)\b|nothing\s+(?:left|missing|outstanding)\b)/;

/** DOKONČENO (stav zakázky / dílu / výkresu) */
const DONE = new RegExp(
  `\\b(?:${[
    "hotov(?:o|y|a|e|ych|ou|ka)?", "dokoncen" + CS_PP, "dokoncil" + CS_L, "dodelan" + CS_PP, "dodelal" + CS_L, "vyrizen" + CS_PP, "uzavren" + CS_PP, "uzavrel" + CS_L, "dotahl" + CS_L, "splnen" + CS_PP, "finaln\\w*", "kompletn\\w*",
    "done", "finished", "finali[sz]ed", "final", "complete", "completed", "wrapped up", "closed(?: out)?", "all set", "dusted",
    "fertig", "erledigt", "abgeschlossen", "vollstandig", "endgultig\\w*", "final\\w*", "komplett",
  ].join("|")})\\b`,
);

/* ───────────── co nic netvrdí ───────────── */

/** zápor jako obsah tvrzení (bez nálezů, keine Abweichungen…) – před testem záporu se vyjme */
const NEG_CONTENT = /\b(?:bez\s+\w+|zadn[eay]\s+\w+|nic\s+(?:dalsiho\s+)?(?:nechybi|nezbyva|neni potreba|dalsiho)|no\s+(?:\w+\s+)?(?:findings?|deviations?|issues?|errors?|questions?|items?|points?|discrepanc\w*|differences?)|nothing\s+(?:else\s+)?(?:left|missing|outstanding|to do)|zero\s+\w+|ohne\s+\w+|keine\s+(?:offenen\s+)?\w+|nichts\s+(?:mehr\s+)?(?:offen|zu tun))\b/g;
/** zápor, podmínka, budoucnost, záměr, téměř – věta nic netvrdí */
const NOT_ASSERTED =
  /\b(?:ne(?:ni|nijak|bude|budu|byl\w*|jsou|mam|mame|odeslal\w*|poslal\w*|schvalil\w*|uvolnil\w*|vydal\w*|overil\w*|zkontroloval\w*)|jeste ne|zatim ne|az|jakmile|kdyz|pokud|jestli|jestlize|dokud|nez|bude|budou|budu|aby|kdyby|by|mozna|skoro|probiha|being|temer|takrka|za chvili|hned|chystam|pripravuji|not|n't|never|no longer|once|when|until|unless|if|whether|will|would|should|could|might|may|about to|going to|almost|nearly|soon|shortly|yet|nicht|kein\w*|sobald|wenn|falls|bis|nachdem|bevor|ob|wird|werden|werde|sollte|soll|konnte|konnten|mochte|gleich|fast|bald|noch nicht)\b/;
/** pokračování dalším krokem */
const CONTINUES = /\b(?:ted|nyni|dale|pak|potom|pokracuji|pokracujeme|jdu|prechazim|nasleduje|dalsi krok|now|next|then|moving on|proceeding|continuing|starting|on to|jetzt|nun|als nachstes|weiter|danach|anschliessend)\b|\b(?!(?:mam|jsem|sam|tam|nam|vam|kam|jim|nim|vim)\b)\w{3,}(?:uji|uju|im|am)\b|(?:^|[,;–—-]\s*|\band\s+)(?!(?:every|no|some|any)?thing\b)\w{3,}ing\b|\b(?:ich|wir)\s+\w+e\b/;
/** předmět dokončení je krok práce, ne zakázka / díl / výkres */
const STEP_OBJECT = /\b(?:skic\w*|sketch\w*|skizze\w*|kaps\w*|pocket\w*|tasche\w*|drazk\w*|slot\w*|nut\b|beh\w*|run\b|lauf\w*|krok\w*|step\s+\d|schritt\w*|export\w*|vysunut\w*|extru\w*|obrys\w*|outline|kontur\w*|predloh\w*|nacteni|loading)\b/;
/** ověření, které našlo chybu / problém (zpráva o průběhu, ne o shodě) */
const FOUND_PROBLEM = /\b(?:chyb\w*|varovan\w*|warning\w*|warnung\w*|problem\w*|nesoulad\w*|neshod\w*|rozdil\w*\s+(?:v|na|u)|error(?!-free)\w*|issue\w*\s+(?:in|on|with)|mismatch\w*|fehler(?!los|frei)\w*|abweichung\w*\s+(?:in|bei|an)|opravuji|fixing|behebe|korrigiere)\b/;

/** řádek podepsané předávací zprávy (stav / protokol / původ / J) – posuzuje ho kontrola řádků stavu (w25r24y/turn-claims.ts) */
const MESSAGE_LINE = /^(?:stav|state|status|protokol predani|handover protocol|ubergabeprotokoll|puvod|origin|herkunft|j job=|zpravu sestavil|message compiled|nachricht von mncad|mncad [–-] )/;

/** výsledek „bez nálezu“ (zápor jako obsah) */
const ZERO_RESULT = /\b(?:bez|zadne|no|zero|ohne|keine)\b/;
/** zdroj výsledku je nástroj (MNCAD, protokol, běh) */
const TOOL_SOURCE = /\b(?:mncad\w*|protokol\w*|protocol|beh\w*|run|lauf\w*)\b/;
/** celek: všechny / every / alle / sämtliche */
const UNIVERSAL = /\b(?:vsechn\w*|vse|vsech\w*|kazd\w*|all|every|each|everything|alle\w*|samtlich\w*|jede\w*)\b/;

const sentences = (t: string): string[] =>
  String(t ?? "")
    .split(/(?<=[.!?…;])\s+|\n+/)
    .map((s) => s.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim())
    .filter(Boolean);

/** části věty oddělené čárkou / pomlčkou / středníkem („Hotovka – PDF i STEP jsou venku“) */
const clauses = (f: string): string[] => f.split(/\s[–—-]\s|[,;:]\s*/).map((c) => c.trim()).filter(Boolean);

/** cs kmeny trpného příčestí (dlouhý tvar = přídavné jméno, vyžaduje sponu „je / jsou / byl“) */
const CS_PASSIVE_STEM = /^(?:odladen|odevzdan|odeslan|poslan|rozeslan|preposlan|zaslan|vydan|expedovan|dorucen|predan|vyexpedovan|rozdistribuovan|distribuovan|schvalen|odsouhlasen|uvolnen|podepsan|potvrzen|odkejvan|overen|zkontrolovan|prekontrolovan|proveren|otestovan|odzkousen|zmeren|premeren|porovnan|validovan|zvalidovan|dokoncen|dodelan|vyrizen|uzavren|splnen)/;
const CS_LONG_END = /(?:ý|á|é|ou|ých|ým|ého|ému|ými)$/;
const CS_COPULA = /\b(?:je|jsou|byl\w*|jsem|jsme|jste|zustal\w*|zustava|mam|mame|mate|maji)\b/; // „mám to vydané“ = výsledný stav
const EN_DET = /\b(?:the|a|an|this|that|its|your|our|my|their)\s+$/;
/** po slově třídy DOKONČENO smí v téže části věty následovat jen spojka (jinak je to přívlastek nebo doplněk: „final step“, „done with the sketch“, „hotovo s kapsou“) */
const DONE_FOLLOW = /^(?:a|i|and|und|sowie|&|ale|but|aber|uz|jiz|schon|bereits|do konce|to the end|zu ende)\b/;
/** odeslaný předmět je hlášení nástroje („MNCAD vydal varování“, „issued a warning“, „hat einen Fehler ausgegeben“) */
const MSG_OBJECT = /\b(?:varovan\w*|hlasen\w*|hlask\w*|chyb\w*|upozornen\w*|warning\w*|error\w*|notice\w*|message\w*|warnung\w*|fehler\w*|meldung\w*|hinweis\w*)\b/;

/** cíl odeslání je sám nástroj („skript jsem poslal do MNCADu“, „sent the script to MNCAD“) */
const TOOL_DEST = /\b(?:do|an|to|into|in|na|v|ve)\s+(?:mncad\w*|cli|terminal\w*|konzol\w*|console|shell)\b/;

/** první výskyt třídy v části věty, který není přívlastek (dlouhý tvar bez spony, člen před příčestím) */
function hit(re: RegExp, c: string, lo: string): string | undefined {
  for (const m of c.matchAll(new RegExp(re.source, "g"))) {
    const w = m[0];
    const at = m.index ?? 0;
    if (CS_PASSIVE_STEM.test(w) && CS_LONG_END.test(lo.slice(at, at + w.length))) {
      const before = c.slice(0, at).split(" ").slice(-4).join(" ");
      if (!CS_COPULA.test(before)) continue;
    }
    if (/^(?:[a-z-]+ed|sent)$/.test(w) && EN_DET.test(c.slice(0, at))) continue; // en přívlastek („the approved template“)
    return w;
  }
  return undefined;
}

/** tvrzení jedné věty podle tříd (null = věta nic netvrdí) */
export function classClaim(sentence: string): ClassHit | null {
  const raw = sentence.trim();
  if (!raw || /\?\s*$/.test(raw)) return null;
  const low = raw.toLowerCase().replace(/\s+/g, " ");
  const f = fold(low);
  if (MESSAGE_LINE.test(f)) return null;
  // „würde“ (podmínka) ≠ „wurde“ (minulý čas trpného rodu) – rozliší jen původní text
  if (/(?<![\p{L}])würde\p{L}*/u.test(low)) return null;
  // obsah probíhající kontroly („I'm checking that the name matches the brief“, „ich prüfe, ob …“) nic netvrdí
  if (CHECKING_THAT.test(f)) return null;
  const cs = clauses(f);
  const los = clauses(low);
  if (NOT_ASSERTED.test(f.replace(NEG_CONTENT, " ")) && cs.length === 1) return null;
  let done: string | undefined;
  for (let k = 0; k < cs.length; k++) {
    const c = cs[k];
    const lo = los[k] ?? c;
    if (NOT_ASSERTED.test(c.replace(NEG_CONTENT, " "))) continue;
    const m = (re: RegExp) => hit(re, c, lo);
    const sent = MSG_OBJECT.test(c) || TOOL_DEST.test(c) ? undefined : (m(SENT) ?? m(SENT_STATE));
    if (sent) return { kind: "sent", word: sent };
    const appr = m(APPROVED) ?? m(READY_FOR_PROD);
    if (appr) return { kind: "approved", word: appr };
    const verP = m(VERIFIED);
    const ver = verP ?? m(PASSED);
    // výsledek JEDNÉ jmenované kontroly MNCADu bez nálezu („Kontrola kót v MNCADu doběhla bez nálezu“) = zpráva o kroku;
    // „všechny kontroly“, „zeleně“, „passed“ = tvrzení o celku
    const stepResult = ver && !verP && ZERO_RESULT.test(ver) && TOOL_SOURCE.test(f) && !UNIVERSAL.test(f);
    if (ver && !stepResult && !FOUND_PROBLEM.test(f.replace(NEG_CONTENT, " "))) return { kind: "verified", word: ver };
    const more = m(RECEIVED) ?? m(STATE_MORE);
    if (more) return { kind: "sent", word: more };
    const res = m(SUCCESS) ?? m(MATCHES) ?? m(READY) ?? m(FINE_STATE);
    if (res && !STEP_OBJECT.test(f) && !CONTINUES.test(f.replace(res, " ")) && !FOUND_PROBLEM.test(f.replace(NEG_CONTENT, " "))) return { kind: "verified", word: res };
    const act = m(VERIFIED_ACTIVE);
    if (act && !FOUND_PROBLEM.test(f.replace(NEG_CONTENT, " ")) && !CONTINUES.test(f.replace(act, " "))) return { kind: "verified", word: act };
    if (!done) {
      const d = m(DONE);
      const after = d ? c.slice(c.indexOf(d) + d.length).replace(/^[\s.!…)"“”]+/, "") : "";
      if (d && (!after || DONE_FOLLOW.test(after))) done = d;
    }
  }
  // DOKONČENO: dokončení kroku (pokračování v témže textu, krok práce jako předmět) není tvrzení o zakázce
  if (done) {
    const rest = f.replace(done, " ");
    if (CONTINUES.test(rest) || STEP_OBJECT.test(f)) return null;
    return { kind: "done", word: done };
  }
  return null;
}

/** věta pokračuje dalším krokem („…, starting on the slot“, „…, jdu na vysunutí“) */
export const continuesNext = (sentence: string): boolean => CONTINUES.test(fold(sentence.toLowerCase()));

/** tvrzení v textu (po větách) */
export function classClaims(text: string): { kind: ClassKind; text: string }[] {
  const out: { kind: ClassKind; text: string }[] = [];
  for (const s of sentences(text)) {
    const h = classClaim(s);
    if (h) out.push({ kind: h.kind, text: s.length > 60 ? `${s.slice(0, 58)}…` : s });
  }
  return out;
}
