/**
 * Věta zadání (cs / en / de) → značky se společným významem (vlna 28, AG28-02). Slovník říká, CO slovo znamená (díra, délka,
 * od hrany, roztečná kružnice…), ne ve které větě stálo – pořadí slov řeší až frame.ts. Slovo mimo slovník má značku „?“ a věta se
 * pak nečte tady: neznámé slovo může měnit tvar („vydutá“), takže se nesmí přejít mlčky.
 */

/**
 * Kódy: tvary P deska, K kostka, R kotouč / příruba / víko, V kroužek / podložka, U pouzdro, W hřídel, A úhelník, B náboj;
 * prvky H díra, T závit (slovo), M označení závitu, C zahloubení, J šroub, pro který díra je, Q kapsa, F sražení, G rádius, Y drážka pro pero;
 * rozměry D průměr, O vnější, I vnitřní, L délka, w šířka, h výška, k tloušťka, d hloubka (před číslem), e hloubka (za číslem),
 * j délka (za číslem), Z celkový; polohy E od hran, c v rozích, El Er Eb Et od levé / pravé / spodní / horní hrany, 1 na jednom konci, ! slepá, m uprostřed, o roztečná kružnice, p rozteč, x od sebe, V vzdálenost,
 * u skrz, y v řadě, b oba konce, l r konec, S souměrně; plochy ^ horní, _ spodní, z obě čela, s povrch, a všechny hrany;
 * údaje q Ra, g geometrická tolerance, X materiál, i obecná tolerance, N bez výkresu, t tepelná úprava;
 * n číslo, v počet slovem, f uložení, ° úhel, * krát, / lomítko, , ; & + oddělovače, ~ výplň, ? neznámé.
 */
export type Tok = { c: string; at: number; end: number; v?: number; mm?: boolean; s: string; /** rozměry „A × B × C“ a dvojice „Ø60/Ø32“ (frame.ts) */ vals?: number[]; pair?: { d: number; fit?: string }[] };

/** stejně dlouhý text malými písmeny bez diakritiky – indexy sedí s originálem */
export const flat = (t: string): string => [...t].map((c) => (c.length > 1 ? c : (c.normalize("NFD")[0] ?? c).toLowerCase())).join("").replace(/[ø⌀]/g, "Ø");

const COUNT: Record<string, number> = {};
[["jedna jeden jednu jedno jednou one eine einer einem einen", 1], ["dve dva dvema dvou two zwei", 2], ["tri tremi three drei", 3], ["ctyri ctyrmi ctyr four vier", 4], ["pet peti five funf", 5], ["sest sesti six sechs", 6], ["sedm sedmi seven sieben", 7], ["osm osmi eight acht", 8], ["devet deviti nine neun", 9], ["deset deseti ten zehn", 10], ["dvanact dvanacti twelve zwolf", 12]].forEach(([w, n]) => String(w).split(" ").forEach((x) => (COUNT[x] = n as number)));

/** víceslovné obraty; zkouší se před jednotlivými slovy */
const PHRASES: [string, RegExp][] = [
  ["N", /(?:bez|bez\s+2d)\s+vykres\w*|(?:without|no)\s+(?:an?\s+|any\s+)?(?:2d\s+)?drawings?|ohne\s+(?:eine\s+)?zeichnung|(?:(?:give\s+me|dej\s+mi|gib\s+mir)\s+)?(?:(?:jen|pouze|only|nur)\s+)?(?:(?:3d|cad)[\s-]*)?model\w*(?:\s+only)?(?:\s+(?:s|with|mit)\s+(?:toleranc(?:emi|es)|tolerances|toleranzen))?(?:\s+(?:misto|namisto|instead\s+of|statt|anstatt)\s+(?:an?\s+|the\s+|einer\s+|der\s+)?(?:vykres\w*|drawings?|zeichnung))?(?![\s-]*based)|model[\s-]*based\s+definition|mbd|pmi|bezvykres\w*(?:\s+(?:dokumentac\w*|vyrob\w*|fertigung))?|zeichnungslos\w*(?:\s+fertigung)?|drawingless/y],
  ["~", /(?:with|including|and|mit|samt)\s+(?:an?\s+)?(?:(?:manufacturing|shop|2d|technical)\s+)*(?:drawings?|fertigungszeichnung|zeichnung)|s\s+(?:vyrobnim\s+)?vykresem|(?:a|i|vcetne|i\s+s)\s+(?:vyrobni\w*\s+)?vykres\w*|und\s+(?:die\s+)?(?:fertigungs)?zeichnung/y],
  ["~", /(?:obecn\w*|neprede?psan\w*|ostatni|vseobecn\w*)\s+toleranc\w*(?:\s+(?:dle|podle))?|(?:general|unspecified)\s+tolerances?(?:\s+(?:per|to|according\s+to))?|(?:allgemein|frei(?:mass|maß)?)toleranz\w*(?:\s+nach)?|allgemeine\s+toleranz\w*(?:\s+nach)?/y],
  ["t", /(?:kalen\w*|zuslecht\w*|cementovan\w*|nitridovan\w*|zihan\w*|hardened|tempered|quenched|nitrided|case-hardened|annealed|gehartet\w*|verg[uü]tet\w*|einsatzgehartet\w*|nitriert\w*)(?:\s+(?:a|and|und)\s+(?:popust\w*|tempered|angelassen))?(?:\s+(?:na|to|auf)\s+\d+(?:\s*[-–+±]\s*\d+)?\s*hrc)?|\d+(?:\s*[-–+±]\s*\d+)?\s*hrc/y],
  ["t", /(?:brousen\w*|(?:plan|fein|rund)?geschliffen\w*|ground|lesten\w*|polished|poliert\w*|honovan\w*|honed|gehont)(?![a-z])/y],
  ["$", /(?:(?:na|an|on|at|v)\s+)?(?:(?:the|den|der|beiden|both|obou)\s+)*(?:lagersitz\w*|lagerstell\w*|bearing\s+(?:seats?|journals?)|loziskov\w*\s+(?:cep\w*|ploch\w*|sedl\w*|mist\w*)|(?:ploch\w*|mist\w*)\s+pro\s+lozisk\w*)/y],
  ["W", /round\s+bar|kruhov\w*\s+tyc\w*|rundst(?:ab|ahl)|rundmaterial|kulatin\w*/y],
  ["~", /(?:no|without|bez|ohne)\s+(?:any\s+)?(?:holes|der|dir|otvoru|bohrungen|locher)(?![a-z])/y],
  ["z", /horni\w*\s+(?:i|a)\s+(?:spodni|dolni)\w*\s+(?:ploch|stran)\w*|top\s+and\s+bottom(?:\s+(?:faces?|surfaces?|sides?))?|ober-?\s*und\s+unterseite/y],
  ["l", /(?:(?:na|on|at|am|auf|an)\s+)?(?:(?:the|der|dem)\s+)?(?:leve\w*|left(?:-hand)?|linken)\s+(?:konc[ie]|cele|strane|end|side|ende|seite)(?![a-z])|vlevo|nalevo/y],
  ["r", /(?:(?:na|on|at|am|auf|an)\s+)?(?:(?:the|der|dem)\s+)?(?:prave\w*|right(?:-hand)?|rechten)\s+(?:konc[ie]|cele|strane|end|side|ende|seite)(?![a-z])|vpravo|napravo/y],
  ["y", /(?:uprostred|ve\s+stredu|v\s+pulce|v\s+polovine|na\s+stred)\s+sirky|(?:(?:in|at)\s+(?:the\s+)?)?(?:middle|cent(?:er|re))\s+of\s+(?:the\s+)?width|mittig\s+(?:in\s+|zu\s+)?der\s+breite/y],
  ["p", /(?:cent(?:er|re)(?:[\s-]+to[\s-]+cent(?:er|re))?|hole)\s+distance|cent(?:er|re)[\s-]+to[\s-]+cent(?:er|re)|(?:between|on)\s+cent(?:er|re)s|achsabstand|(?:loch)?mittenabstand|osov\w*\s+(?:vzdalenost|roztec)\w*/y],
  ["t", /(?:zinkovan\w*|cernen\w*|bruniert?\w*|eloxovan\w*|anodi[sz]ed|zinc[\s-]plated|galvani[sz]ed|blackened|verzinkt\w*|eloxiert\w*)/y],
  ["~", /\d+\.\s*(?:usek|stupen|section|step|abschnitt|stufe)(?![a-z])|(?:equally|evenly)\s+spaced|s\s+valcovou\s+hlavou|(?:din|iso|csn)\s*(?:en\s*)?(?:iso\s*)?(?:6885|773|4762|912|974|273)(?:-\d)?(?!\d)/y],
  ["a", /all\s+over|all\s+surfaces|allseitig|rundum|ringsum|vsude|vsechny\s+plochy|vsechno|alle\s+flachen/y],
  ["1", /(?:(?:na|z|v|on|at|in|into|from|an)\s+)?(?:jednom|jednoho|one|einem)\s+(?:konc[ie]|cel[ae]|strane|end|side|face|ende|seite|stirnseite)(?![a-z])/y],
  ["El", /(?:od|from|vom|von)\s+(?:the\s+|der\s+)?(?:leve\w*|left|linken)\s+(?:hran\w*|o?kraj\w*|stran\w*|edge|side|kante|rand|seite)/y],
  ["Er", /(?:od|from|vom|von)\s+(?:the\s+|der\s+)?(?:prave\w*|right|rechten)\s+(?:hran\w*|o?kraj\w*|stran\w*|edge|side|kante|rand|seite)/y],
  ["Eb", /(?:od|from|vom|von)\s+(?:the\s+|der\s+)?(?:spodni\w*|dolni\w*|bottom|lower|unteren)\s+(?:hran\w*|o?kraj\w*|stran\w*|edge|side|kante|rand|seite)/y],
  ["Et", /(?:od|from|vom|von)\s+(?:the\s+|der\s+)?(?:horni\w*|top|upper|oberen)\s+(?:hran\w*|o?kraj\w*|stran\w*|edge|side|kante|rand|seite)/y],
  ["Y", /(?:drazk\w*\s+(?:pro\s+|na\s+)?(?:tesn\w*\s+)?per\w*|perov\w*\s+drazk\w*|key\s?ways?|key\s?seats?|key\s+slots?|passfedernut\w*|nut\s+fur\s+(?:eine\s+)?passfeder\w*)/y],
  ["~", /(?:dowels?|dowel\s+pins?|bolt|screw|pin|kolikov\w*|sroubov\w*)(?=\s+(?:holes?|bores?|dir|der|otvor))/y],
  ["I", /(?:inner|inside|internal)\s+(?:dia(?:meter|\.)?|surface)|vnitrni\w*\s+prumer\w*|innen\s?(?:Ø|durchmesser)|innendurchmesser|inner\s+Ø|i\.d\./y],
  ["O", /(?:outer|outside|external)\s+(?:dia(?:meter|\.)?|surface)|vnejsi\w*\s+prumer\w*|au(?:ß|ss)en\s?(?:Ø|durchmesser)|au(?:ß|ss)endurchmesser|o\.d\./y],
  ["Z", /celkov\w*\s+(?:delk\w*|vysk\w*)|(?:total|overall)\s+(?:length|height)|gesamt(?:lange|hohe)/y],
  ["a", /(?:vsechn\w*|vsech|all|alle)\s+(?:ostre\s+|vnejsi\w*\s+|outer\s+|sharp\s+|kanten|edges?|hran\w*)(?:hran\w*|edges?|kanten)?/y],
  ["b", /(?:(?:na|z|on|at|an)\s+)?(?:obou|oba|both|beide\w*)\s+(?:the\s+)?(?:konc\w*|stran\w*|cel\w*|enden|ends?|sides?|seiten|stirnseiten)|beidseit\w*|oboustrann\w*/y],
  ["z", /(?:mezi\s+|between\s+(?:the\s+)?|zwischen\s+(?:den\s+)?)?(?:(?:obe\s+|both\s+(?:the\s+)?|beide\w*\s+)?(?:celni\w*\s+ploch\w*|end\s+faces|stirnflachen|planflachen)|celnich\s+ploch|(?:obou\s+)?cel(?:y|a)?(?![a-z])|(?:both\s+|the\s+)?faces(?![a-z]))/y],
  ["^", /on\s+top(?![a-z])(?!\s+(?:face|side|surface))|(?:z\s+|na\s+|in\s+|on\s+|from\s+|into\s+)?(?:the\s+)?(?:horni\w*|top|upper|obere\w*)\s+(?:stran\w*|ploch\w*|cel\w*|face|side|surface|flache|seite)|(?:ze)?shora|zvrchu|(?:(?:in|an|auf|von)\s+)?(?:der\s+)?oberseite|vrsek|von\s+oben/y],
  ["_", /(?:the\s+)?(?:spodni\w*|dolni\w*|bottom|lower|untere\w*)\s+(?:stran\w*|ploch\w*|cel\w*|face|side|surface|flache|seite)|unterseite|underside|zespodu|spodek|dole(?![a-z])/y],
  ["c2", /(?:(?:v|ve|in|at|on)\s+)?(?:(?:the|two|dvou|zwei|den)\s+)*(?:protilehl\w*|opposite|diagonal\w*|gegenuberliegend\w*)\s+(?:roz(?:ich|ku)|roh(?:y|ech)|corners?|ecken)(?![a-z])/y],
  ["c", /(?:(?:v|ve|in|at|near|an|on|do)\s+)?(?:(?:the|all|den|each|kazdem|vsech|allen|vier|four|ctyrech)\s+)*(?:roz(?:ich|ích|ich|ku|ky)|rohu|roh(?:y|ech)|corners?|ecken)(?![a-z])/y],
  ["m", /(?:in|at|through|on|into)\s+(?:the\s+)?(?:exact\s+)?(?:middle|center|centre)(?:\s+of\s+(?:the\s+)?(?:plate|part|block|face|flange|disc|top\s+face))?|in\s+der\s+mitte|im\s+zentrum|(?:ve|na|do|v)\s+stred[ue]?(?:\s+(?:desky|dilu|kostky|plochy))?|v\s+ose(?![a-z])|on\s+(?:the\s+)?axis|top\s+face\s+cent(?:er|re)/y],
  ["o", /(?:(?:na|on|auf|at|po)\s+)?(?:(?:an?|the|einem|dem)\s+)?(?:roztecn\w*\s+kruznic\w*|roztecn\w*\s+prumer\w*|kruznic\w*|(?:bolt|pitch|hole)\s+circle(?:\s+(?:dia(?:meter|\.)?))?|pitch\s+diameter|circle|p\.?c\.?d\.?|b\.?c\.?d?\.?|(?:teil|loch)kreis\w*|kreis|tk|lk)(?![a-z])/y],
  ["E", /(?:od|from|vom|von)\s+(?:(?:the|den|der|all|each|every|kazde|vsech|jeder|jedem|both|obou|beiden)\s+)*(?:o?kraj\w*|hran\w*|edges?|rand(?:es)?|randern|kanten?|sides?)(?![a-z])|rand\s?abstand|edge\s+distance|(?:odstup|vzdalenost\w*)\s+od\s+(?:o?kraj\w*|hran\w*)|in\s+from\s+(?:the\s+)?(?:edges?|sides?)/y],
  ["x", /od\s+sebe|apart|voneinander|auseinander/y],
  ["y", /(?:(?:v|na|on|along|auf|in)\s+)?(?:(?:the|der|its)\s+)?(?:(?:podeln\w*|long(?:itudinal)?)\s+(?:ose|osy|axis)|cent(?:er|re)\s?line|mittellinie|mittelachse|langsachse)(?![a-z])/y],
  ["y", /(?:v|in|on)\s+(?:(?:jedne|a|one|einer|the)\s+)?(?:rade|row|line|reihe|linie)(?![a-z])/y],
  ["p", /(?:s\s+)?roztec\w*(?:\s+der|\s+otvoru)?|hole\s+(?:spacing|pattern)|spacing|spaced|pitch|loch(?:abstand|bild)\w*|abstand|teilung/y],
  ["u", /all\s+the\s+way\s+through|skrz\w*\s+cel\w+|durch\s+das\s+teil/y],
  ["*", /by|krat|mal/y],
];

const ORDINAL = PHRASES.findIndex(([, re]) => re.source.startsWith("\\d+\\.\\s*(?:usek"));

/** jednotlivá slova: kód (i víc: „Mittelbohrung“ = uprostřed + díra) a tvary slova */
const WORDS: [string, RegExp][] = [
  ["R", /priruba?\w*|flanges?|\w*flansch\w*|kotouc\w*|vik[oau]|vikem|vicko|kryt|covers?|lid|\w*deckel|discs?|disks?|\w*rundscheibe|valec|cylinder|zylinder|rondel\w*|ronde|kreisplatte|rundplatte/],
  ["V", /podloz\w*|washers?|\w*scheibe|krouz\w*|prsten\w*|(?!bea)\w*ring|rings|spacers?/],
  ["U", /pouzdr\w*|trubk\w*|tubes?|sleeves?|bush(?:ing|ings|es)?|\w*buchse\w*|\w*hulse|\w*rohr/],
  ["W", /hridel\w*|cep|cepu|kolik|valecek|shafts?|pins?|dowel|spindles?|\w*welle|\w*bolzen|\w*stift|zapfen|journals?|sloup\w*|pillar|column|saule/],
  ["A", /uhelnik\w*|angle|brackets?|\w*winkel/],
  ["K", /kostk\w*|cubes?|wurfel/],
  ["P", /desk\w*|desti\w*|plates?|\w*platte|kvadr\w*|hranol\w*|\w*blocks?|blok\w*|quader|lista|liste|leiste|bar|flachstahl|flachstab|\w*klotz\w*|housing|teleso|gehause/],
  ["B", /naboj\w*|nakruz\w*|hubs?|boss|nabe|bund|collar|osazeni\w*|spigot|shoulder|\w*ansatz|absatz/],
  ["uH", /durchgangs(?:bohrung\w*|loch\w*|locher)/],
  ["mH", /(?:mittel|zentral)(?:bohrung\w*|loch)/],
  ["!H", /sack(?:loch|bohrung)\w*/],
  ["!", /slep\w*|blind/],
  ["HT", /gewindebohrung\w*|gewindeloch\w*|gewindelocher/],
  ["H", /dir\w{0,3}|der|otvor\w*|vrtani\w*|holes?|bores?|(?:pass|stift)?bohrung\w*|loch|locher/],
  ["C", /zahloub\w*|counterbor\w*|(?:flach|zylinder)?senk(?:ung|ungen|bohrung|bohrungen)/],
  ["T", /zavit\w*|threads?|threaded|tapped|taps?|gewinde\w*/],
  ["Q", /kaps\w*|vybran\w*|pockets?|recess|tasche\w*/],
  ["F", /sraz\w*|zkosen\w*|chamfer\w*|fasen?|broken|break|gebrochen|gefast|brechen/],
  ["cG", /eckenradi\w*/],
  ["G", /radi(?:us|usem|usy)|polomer\w*|zaobl\w*|rounded|fillets?|abgerundet\w*|r/],
  ["D", /Ø|prumer\w*|diameters?|dia\.?|durchmesser\w*|diam\.?|pr\.?/],
  ["O", /vnejsi\w*|outer|outside|au(?:ß|ss)en|au(?:ß|ss)ere\w*/],
  ["I", /vnitrni\w*|inner|inside|innen|innere\w*/],
  ["L", /delk\w*|delc\w*|dlouh\w*|dl\.?|lengths?|lange/],
  ["j", /long|lang/],
  ["w", /sirk\w*|sirok\w*|width|wide|breite?/],
  ["h", /vysk\w*|vysok\w*|height|high|hohe?|hoch/],
  ["k", /tloust\w*|tlust\w*|tl\.?|thick(?:ness)?|dicke?|(?:wand|material)st[aä]rke|st[aä]rke|stark/],
  ["d", /hloub\w*|hlubok\w*|hl\.?|depth|tiefe\w*/],
  ["e", /deep|tief/],
  ["^", /oben/],
  ["_", /unten/],
  ["u", /skrz|pruchoz\w*|through|thru|durchgehend\w*|durch/],
  ["m", /uprostred|stredov\w*|central\w*|cent(?:er|re)(?:ed)?|centrick\w*|mittig\w*|zentrisch\w*|zentral\w*|mittler\w*|stred/],
  ["%", /prvni|first|erste\w*/],
  ["S", /soumern\w*|symetrick\w*|symmetric\w*|symmetrisch\w*/],
  ["V1", /vzdalen\w*|distances?/],
  ["a", /hran(?:y|a|ach)?|edges?|kanten/],
  ["s", /povrch\w*|surfaces?|faces?|plocha|plochy|plose|oberflache\w*|flache/],
  ["l", /levem|leve|left|linke\w*|links/],
  ["r", /pravem|prave|right|rechte\w*|rechts/],
  ["round", /kruhov\w*|kulat\w*|round|circular|runde?\w?|rund/],
  ["square", /ctvercov\w*|square|quadratisch\w*/],
  ["mat", /ocel\w*|steel|stahl|bronz\w*|bronze|rotguss|mosaz\w*|brass|messing|hlinik\w*|alumini?um|alu|dural\w*|nerez\w*|stainless|edelstahl|med|medi|copper|kupfer|litin\w*|gusseisen|plast\w*|plastic|kunststoff|titan\w*|silon\w*|polyamid\w*|konstrukc\w*/],
  ["+", /s|se|with|mit|having|featuring/],
  ["&", /a|and|und|i|plus|sowie/],
];
/** výplň bez vlivu na tvar */
const NOISE = new RegExp(`^(?:${[
  "vodici\\w*|spojovac\\w*|kryci|nosn\\w*|strojn\\w*|kovov\\w*|opern\\w*|podpern\\w*|upinaci\\w*|loz\\w*|usek\\w*|hlavou|imbus\\w*|inbus\\w*|potreb\\w*|chci|chtel\\w*|prosim|udelej\\w*|vyrob\\w*|nakresli\\w*|vymodeluj\\w*|navrhni\\w*|mi|me|pro|z|ze|o|v|ve|na|do|po|dle|podle|mm|je|jsou|ma|bude|ni|nem|ktera|ktery|kazd\\w*|material\\w*|dil\\w*|rozmer\\w*|obdelnik\\w*|stupnov\\w*|osazen[yae]\\w*|hladk\\w*|presn\\w*|zakladov\\w*|montazni\\w*|kotevni\\w*|distancni\\w*|vymezovaci\\w*|zaverna\\w*|kolik\\w+|srouby?|drsnost\\w*|zapusten\\w*|sten\\w*|valcov\\w*|steny|cca|ks|celk\\w*|az|k|kolem|dokola|rovnomerne|rozmisten\\w*|ploch\\w*|tyc\\w*|cel\\w*|konec|konci",
  "within|clamp|clamping|adapter|backing|wear|connecting|fixing|fixture|tooling|machine|guide|bearings?|support|socket|head|hex|cap|slot|post|locating|locator|i|we|need|want|please|make|create|design|draw|me|an?|the|of|for|in|on|at|to|from|is|are|be|it|its|which|has|made|out|size|sized|dimensions?|measuring|rectangular|flat|base|mounting|cover|stepped|plain|smooth|solid|precision|material|part|each|equally|evenly|roughness|finish|wall|clearance|dowels?|screws?|bolts?|drilled|located|positioned|placed|grade|one\\s+side|parallel|key|deburred|section",
  "lager\\w*|fuhrungs?\\w*|spann\\w*|ich|wir|brauche\\w*|brauchen|bitte|mir|erstelle|zeichne|konstruiere|fertige|aus|der|die|das|den|dem|des|von|fur|nach|im|am|an|auf|zu|mit|bei|ist|sind|werkstoff|teil|je|jeweils|grund|halte|abgesetzt\\w*|glatte?|rechteckig\\w*|gleichmassig\\w*|verteilt|rauheit|ma(?:ß|ss)e?|gro(?:ß|ss)e|schrauben|zylinderschrauben|stifte|darin|darauf|passfeder|wand",
].join("|")})$`);
const GDT: [string, RegExp][] = [
  ["flat", /^(?:rovinnost\w*|flatness|ebenheit)$/],
  ["par", /^(?:rovnobezn\w*|parallelism|parallelitat)$/],
  ["conc", /^(?:souos\w*|soustredn\w*|concentric\w*|coaxial\w*|koaxial\w*|konzentri\w*)$/],
  ["runout", /^(?:hazeni|hazivost\w*|run-?out|rundlauf\w*)$/],
  ["perp", /^(?:kolmost\w*|perpendicularity|squareness|rechtwinklig\w*)$/],
  ["circ", /^(?:kruhovitost\w*|roundness|circularity|rundheit)$/],
  ["cyl", /^(?:valcovitost\w*|cylindricity|zylindrizitat|zylinderform)$/],
];

/** označení materiálu – jen tvary, které nejde zaměnit s rozměrem */
const MATERIAL = [
  /(?:EN[\s-]*)?AW[\s-]*\d{4}(?:[\s-]*T\d+)?/uy,
  /EN[\s-]?GJ[LSM][\s-]?\d{3}(?:-\d+)?/uy,
  /S\s?\d{3}(?:\s?(?:J[R0-2]|MC|NL|ML|N|M))?(?:\+[A-Z]{1,2})?/uy,
  /(?:W\.?\s?Nr\.?\s*)?[1-3]\.\d{4}/uy,
  /(?:C\d{2}E?|\d{2,3}(?:CrMo|MnCr|CrNiMo|NiCrMo|SiCr|CrV|SMnPb|SMn|Cr|MnV|MnCrV|NiCr|MnCrWV)\d{0,2}(?:-\d+)?|X\d{1,3}Cr\w*\d+(?:-\d+){0,3}|AlMgSi\d?|AlMg\d|AlSi\d\w*|AlZn\d\w*|AlCu\d\w*|Cu(?:Zn|Sn|Al)\d+\w*|E\d{3}|DC0\d|P\d{3}GH|Hardox\s?\d{3}|GGG?-?\d{2}|HS\d+(?:-\d+){1,3})/uy,
  /AISI\s?\d{3}L?/uy,
  /(?:ČSN|CSN)\s*\d{2}\s?\d{3}(?:\.\d{1,2})?/uy,
  /(?:PA\s?6(?:[.,]?6)?(?:[\s-]?[A-Z]{1,2}\d*)?|POM(?:-[CH])?|PTFE|PEEK|PE-?HD|PE\s?1000|PVC|PMMA|PC|ABS)/uy,
];
/** díly a prvky, které věta nepostaví – jejich jméno se nesmí přejít jako název */
const OTHER = /ozub|gear|zahn|pruzin|spring|feder|retez|chain|kett|sroub|screw|schraub|matic|nut|mutter|zaves|pant|hinge|kryt|skrin|gehaus|kuzel|kegel|cone|koul|ball|kugel|klin|wedge|keil|hak|hook|vack|cam|nock|remen|pulley|kladk|scheib|profil|svar|weld|schweiss|plech|sheet|blech|sest|assembl|baugrupp/;
const AFTER = /[\p{L}\d]/u;
const at = (re: RegExp, t: string, i: number): string | null => {
  re.lastIndex = i;
  const m = re.exec(t);
  return m && m[0].length && !AFTER.test(t[i + m[0].length] ?? "") ? m[0] : null;
};
const R = {
  iso: /(?:DIN\s*)?(?:EN\s*)?ISO\s*2768(?:-1)?\s*[-–]?\s*[fmcv]\s*[HKL]?/uy,
  ra: /Ra\s*(?:=\s*|do\s+|max\.?\s*)?(\d+(?:[.,]\d+)?)(?:\s*[µu]m)?/uy,
  gd: /(?:ISO|DIN|ČSN|EN)\s*(?:EN\s*|ISO\s*)*\d[\d-]*/uy,
  thread: /M\d+(?:[.,]\d+)?(?:\s?[x×]\s?\d+(?:[.,]\d+)?(?!\s*(?:mm\s*)?(?:hlub|deep|tief|delk|long|lang)))?(?:-?6[Hg])?/uy,
  fit: /(?:JS|js|[A-HKMNPRSU]|[a-hkmnprsu])(?:1[0-3]|[4-9])/uy,
  num: /(\d+(?:[.,]\d+)?)\s*(°|deg(?:rees)?(?![\p{L}])|Grad(?![\p{L}])|stup(?:ňů|nu)(?![\p{L}])|mm(?![\p{L}\d]))?/uy,
};
const num = (s: string) => Number(s.replace(",", "."));

/** značky věty; „?“ = slovo mimo slovník */
export function lex(text: string): Tok[] {
  const ft = flat(text);
  if (ft.length !== text.length) return [{ c: "?", at: 0, end: text.length, s: text }];
  const out: Tok[] = [];
  const alu = /\b(?:hlinik|alumin|alu\b|dural)/.test(ft);
  let i = 0;
  const push = (c: string, n: number, x: Partial<Tok> = {}) => {
    out.push({ c, at: i, end: i + n, s: text.slice(i, i + n), ...x });
    i += n;
  };
  while (i < text.length) {
    const ch = ft[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === "Ø") {
      push("D", 1);
      continue;
    }
    if (/[×*]/.test(ch) || (ch === "x" && /[\d\s°]/.test(ft[i + 1] ?? ""))) {
      push("*", 1);
      continue;
    }
    if (ch === "x" && /m\d|Ø/.test(ft.slice(i + 1, i + 3))) {
      push("*", 1);
      continue;
    }
    // souřadnice „(10; 20)“, „v 20; 25“ čte dosavadní čtečka
    if (ch === "(" ? /^\(\s*-?\d+(?:[.,]\d+)?\s*[;,]/.test(ft.slice(i)) : ch === ";" && out.at(-1)?.c === "n" && /^;\s*\d+(?:[.,]\d+)?\s*(?:mm)?\s*(?:$|[).,;]|a\s|and\s|und\s)/.test(ft.slice(i))) {
      push("?", 1);
      continue;
    }
    if (/[/,;.:&+]/.test(ch)) {
      push(ch === "." || ch === "!" ? ";" : ch, 1);
      continue;
    }
    if (/[()"„“”'–\-=!]/.test(ch)) {
      // pomlčka mezi slovy je oddělovač, závorka jen výplň; záporné číslo ani rovnice sem nepatří
      if (/[-–=]/.test(ch) && /^[-–=]\s*\d/.test(ft.slice(i))) push("?", 1);
      else push(/[–-]/.test(ch) ? "," : "~", 1);
      continue;
    }
    const iso = at(R.iso, text, i);
    if (iso) {
      push("i", iso.length);
      continue;
    }
    const mat = MATERIAL.map((re) => at(re, text, i)).find(Boolean) ?? (/[a-z]/.test(ch) ? null : /^(?:ocel\w*|steel|stahl|material\w*|mat\.)\s*$/.test(/[a-z.]+\s*$/.exec(ft.slice(0, i))?.[0] ?? "") ? at(/1[0-7]\s?\d{3}(?:\.\d{1,2})?/uy, text, i) : alu ? at(/[1-8]\d{3}(?:-T\d+)?(?!\s*(?:mm|[x×]))/uy, text, i) : null);
    if (mat) {
      push("X", mat.length);
      continue;
    }
    R.ra.lastIndex = i;
    const ra = R.ra.exec(text);
    if (ra) {
      push("q", ra[0].length, { v: num(ra[1]) });
      continue;
    }
    let th = at(R.thread, text, i) ?? (/^M\d+\s*[x×]\s*\d/u.test(text.slice(i)) ? /^M\d+/u.exec(text.slice(i))![0] : null);
    // „M16 x 30“ – za závitem stojí hloubka, ne stoupání
    if (th && Number(/[x×]\s?(\d+(?:[.,]\d+)?)/u.exec(th)?.[1].replace(",", ".") ?? 0) > 6) th = /^M\d+(?:[.,]\d+)?/u.exec(th)![0];
    if (th) {
      // „pro šroub M6“, „for M6 screws“, „für M8 Zylinderschrauben“ – velikost šroubu, ne závit
      const screw = /(?:sroub\w*|screws?|bolts?|schrauben?|\w*schrauben?)\s*$/.test(ft.slice(0, i)) || /^\s+(?:socket\s+(?:head\s+)?|cap\s+|hex\s+)*(?:sroub\w*|screws?|bolts?|\w*schrauben?)/.test(ft.slice(i + th.length))
        // „Durchgangsbohrung für M12“, „díry pro M8“ = díra na šroub; „závit pro M8“ ne
        || (/(?:^|\s)(?:pro|for|fur)\s+$/.test(ft.slice(0, i)) && out.some((x) => x.c === "H") && !out.slice(out.findLastIndex((x) => /^[,;]$/.test(x.c)) + 1).some((x) => x.c === "T"));
      push(screw ? "J" : "M", th.length);
      continue;
    }
    const last = out.at(-1);
    if (/^(?:OD|ID)(?![\p{L}])/u.test(text.slice(i))) {
      push(text[i] === "O" ? "O" : "I", 2);
      continue;
    }
    // „60 mm Innendurchmesser H7“, „45 OD h7“ – značka uložení stojí i za slovem průměru
    let q = out.length - 1;
    while (q > 0 && ("DOI".includes(out[q].c) || (out[q].c === "H" && out[q - 1].mm)) && out[q].s.trim().toLowerCase() !== "ø") q--;
    const fit = out[q]?.c === "n" ? at(R.fit, text, i) : null;
    if (fit) {
      push("f", fit.length);
      continue;
    }
    const hrc = at(/\d+(?:\s*[-–+±]\s*\d+)?\s*hrc/uy, ft, i);
    if (hrc) {
      push("t", hrc.length);
      continue;
    }
    const ord = at(PHRASES[ORDINAL][1], ft, i);
    if (ord && /\d/.test(ch)) {
      push("~", ord.length);
      continue;
    }
    // „1.200“ / „1 200“ můžou být tisíce i desetiny – rozhodne dosavadní čtečka podle jazyka
    if (/^\d{1,3}[.\u00a0 ]\d{3}(?!\d)/.test(text.slice(i))) {
      push("?", 1);
      continue;
    }
    R.num.lastIndex = i;
    const n = R.num.exec(text);
    if (n) {
      // „12 mm in S235“ – za jednotkou nebo před označením materiálu na témže řádku není „in“ palec
      if (n[2] !== "mm" && !/^[ \t]*in[ \t]+(?:[A-Z]{2,}|[A-Z]\d|\d\.\d{4})/.test(text.slice(i + n[0].length)) && /^\s*(?:cm|dm|m|in|inch(?:es)?|palc\w*|zoll|["″]|%|kg|ks|pcs|stk|x\s*=|hod)(?![\p{L}\d])/u.test(ft.slice(i + n[0].length)) && !/^\s*in\s+(?:the|an?|der|dem|den|each|en|eine\w*|jede\w*|one|row|all)\b/.test(ft.slice(i + n[0].length))) return [{ c: "?", at: i, end: i + n[0].length, s: n[0] }];
      push(n[2] && n[2] !== "mm" ? "°" : "n", n[0].trimEnd().length, { v: num(n[1]), ...(n[2] === "mm" ? { mm: true } : {}) });
      if (/^er(?![a-z])/.test(ft.slice(i))) i += 2; // „eine 12er Bohrung“
      continue;
    }
    // „D=120, tl=16“
    const eqs = /^(d|l|b|t|tl|h|v)\s*=\s*(?=\d)/.exec(ft.slice(i));
    if (eqs) {
      push({ d: "D", l: "L", b: "w", t: "k", tl: "k", h: "h", v: "h" }[eqs[1]]!, eqs[0].length, { s: eqs[1] });
      continue;
    }
    // „6 děr Ø9 na Ø105“ – druhý průměr skupiny děr je roztečná kružnice
    if (/^(?:na|on|auf|at)\s+(?:an?\s+)?Ø/.test(ft.slice(i))) {
      const from = out.findLastIndex((x) => /^[,;&+:]$/.test(x.c)) + 1;
      const own = out.slice(from);
      if (own.some((x) => /^[Hv*]$/.test(x.c)) && own.some((x) => x.c === "D" || x.c === "M")) {
        push("o", /^(?:na|on|auf|at)/.exec(ft.slice(i))![0].length);
        continue;
      }
    }
    // „120 na 80“ = 120 × 80 (za průměrem ne: „Ø11 na 130“ je roztečná kružnice)
    if (/^(?:na|auf)\s+\d/.test(ft.slice(i)) && last?.c === "n" && !/[DOIf]/.test(out.at(-2)?.c ?? "")) {
      push("*", ft.startsWith("na", i) ? 2 : 3);
      continue;
    }
    // české „děr“ a německý člen „der“
    if (/^der(?![a-z])/.test(ft.slice(i))) {
      push(text[i + 1] === "ě" || last?.c === "n" || last?.c === "v" ? "H" : "~", 3);
      continue;
    }
    const ph = PHRASES.map(([c, re]) => ({ c, s: at(re, ft, i) })).find((x) => x.s);
    if (ph) {
      push(ph.c, ph.s!.length);
      continue;
    }
    const w = /^[a-zß]+/.exec(ft.slice(i))?.[0];
    if (!w) {
      push("?", 1);
      continue;
    }
    // zkratka s tečkou není konec věty
    const dot = /^(?:tl|dl|hl|dia|diam|pr|prum|mat|max|min|cca|c)$/.test(w) && text[i + w.length] === "." ? 1 : 0;
    const cnt = COUNT[w];
    const gd = GDT.find(([, re]) => re.test(w));
    const hit = WORDS.find(([, re]) => new RegExp(`^(?:${re.source})$`).test(w));
    if (cnt) push("v", w.length, { v: cnt });
    else if (gd) push("g", w.length, { s: gd[0] });
    else if (hit) {
      const codes = hit[0] === "round" ? ["round"] : hit[0] === "square" ? ["square"] : hit[0] === "mat" ? ["mat"] : hit[0] === "V1" ? ["V1"] : [...hit[0]];
      const j = i;
      codes.forEach((c, k) => {
        if (k < codes.length - 1) out.push({ c, at: j, end: j + w.length, s: w });
        else push(c, w.length + dot);
      });
    } else push(NOISE.test(w) ? "~" : "?", w.length + dot);
  }
  // „Držák - deska 80×60×10“: neznámé slovo na začátku oddělené od rozměrů je název dílu (kromě dílů, které věta nepostaví)
  const cut = out.findIndex((x) => /^[,:]$/.test(x.c));
  if (cut > 0 && out.slice(0, cut).every((x) => x.c === "~" || (x.c === "?" && /^\p{L}{3,}$/u.test(x.s) && !OTHER.test(flat(x.s))))) for (let k = 0; k <= cut; k++) out[k] = { ...out[k], c: "~" };
  return out;
}
