/**
 * Vlna 25 kolo 5 (r24c), R24 – obrácená logika předávací zprávy: povolené jsou jen věty těchto typů
 *  (i)   konstatování o výsledku (oznamovací věta; tvrzení bez zeleného protokolu hlídá handover.false-claim),
 *  (ii)  výčet souborů / odkazů („Soubory: …“, „Odkaz: …“, „V příloze …“, „Please find … attached / below“, „Anbei …“),
 *  (iii) otázka nebo žádost o potvrzení konkrétní kóty „?“ (R23 – r23Allowed z handover-ask.ts),
 *  (iv)  neutrální zdvořilost bez slovesa („Děkuji.“, „S pozdravem“, „Best regards“, „Mit freundlichen Grüßen“).
 *
 * Každá věta (i klauze souvětí) ADRESOVANÁ ČTENÁŘI mimo (iii) je ✗ handover.forbidden-phrase s radou:
 *  - otázka (věta končí „?“, ne „20?“ = kóta „?“),
 *  - rozkaz: český tvar 2. osoby rozkazovacího způsobu podle koncovky (-ejte, -ujte, -ěte, souhláska + te, -ej/-uj),
 *    holý infinitiv na začátku řádku / odrážky (úkol pro čtenáře), anglické sloveso na začátku věty s předmětem
 *    („Compare it…“, „Make sure…“, „Have QA…“, „Ping me…“), německé „Verb + Sie“ a „Verb + mal / bitte“,
 *  - prosba (prosím / please / bitte mimo vsuvku na začátku a mimo (ii)), modální žádost (could you, können Sie, můžete…),
 *  - podmínka adresovaná čtenáři („pokud budete…“, „kdyby něco nesedělo“, „if you…“, „if anything…“, „falls etwas…“),
 *  - přenesení odpovědnosti („je na vás“, „nechám na vás“, „up to you“, „is yours“, „liegt bei Ihnen“, „Ihnen überlassen“,
 *    „za správnost neručím“, „keine Gewähr“, „berte jako návrh“), delegace na třetí osobu (QA, technolog, někdo, jemand),
 *  - „dejte vědět“ / „let me know“ / „geben Sie Bescheid“.
 * Druhá vrstva pro oznamovací věty (vedle askForCheck): nutnost / zbývající krok + ověření nebo porovnání
 * („doporučuji ověřit“, „je třeba porovnat“, „vyžaduje kontrolu“, „QA zbývá“) a nejistota o správnosti
 * („snad to sedí“, „hopefully it's right“, „sollte passen“).
 *
 * Rozbor je po větách a klauzích, ne seznam celých frází: rozkaz se pozná podle tvaru slova, ne podle slovníku sloves.
 */
import { lookup, r23Allowed, type AskOpts } from "../handover-ask";
import { tr } from "../i18n";
import { coordinatedPredicate, responsibilityShift } from "../w25f/handover-responsibility";
import { topicHits } from "../w25g2/handover-topic";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const words = (s: string) => s.split(/[^\p{L}\p{N}'’-]+/u).filter(Boolean);

/* ───────────────────────── jazyk věty ───────────────────────── */

const CS_FN = /\b(je|jsou|jste|byl|byla|bylo|byly|bude|budou|budete|a|na|v|ve|s|se|si|to|ze|že|do|pro|po|jako|nebo|ale|jen|jeste|ještě|radsi|radši|raději|prosim|prosím|uz|už|tak|tu|ty|ten|ta|vas|vás|vam|vám|vy|mi|mne|mně|nam|nám|kdyz|když|pokud|kdyby|aby|nez|než|co|nic|neco|něco|vse|vše|vsechno|všechno|tam|tady|zde|kde|za|od|z|u|k|ke|o)\b/i;
const CS_DIA = /[ěščřžýáíéůúťďň]/i;
const DE_FN = /\b(der|die|das|den|dem|des|ist|sind|und|nicht|mit|bitte|sie|ihnen|ihr|ihre|du|dir|ein|eine|einen|noch|mal|auch|vor|nach|zur|zum|auf|bei|wird|wurde|werden|kann|können|konnen|könnten|konnten|sollte|sollten|muss|müssen|mussen|ich|wir|es|wenn|falls|ob|für|fur|über|uber|vom|alles|etwas|kein|keine|keinen|offen|offene|offenen)\b/i;
const DE_DIA = /[äöüß]/i;
const EN_FN = /\b(the|a|an|is|are|was|were|it|this|that|to|of|and|you|your|please|with|for|on|in|me|my|be|if|anything|everything|before|after|have|has|should|would|could|can|will|let|make|sure|i|we|our|just|any|all|by|as|at|from)\b/i;

type Lang = "cs" | "de" | "en" | "?";
function langOf(raw: string): Lang {
  const cs = (CS_DIA.test(raw) ? 2 : 0) + (raw.match(new RegExp(CS_FN.source, "gi"))?.length ?? 0);
  const de = (DE_DIA.test(raw) ? 2 : 0) + (raw.match(new RegExp(DE_FN.source, "gi"))?.length ?? 0) + (/\b(sie|ihnen)\b/.test(raw) ? 1 : 0);
  const en = raw.match(new RegExp(EN_FN.source, "gi"))?.length ?? 0;
  const best = Math.max(cs, de, en);
  if (best === 0) return "?";
  return best === cs ? "cs" : best === de ? "de" : "en";
}

/* ───────────────────────── (iv) neutrální zdvořilost, (ii) výčet ───────────────────────── */

/** pozdrav / poděkování bez slovesa – celá věta (jméno podpisu za čárkou smí) */
const COURTESY = /^(dekuji|dekujeme|dekuju|diky|dik|moc dekuji|predem dekuji|s pozdravem|s pratelskym pozdravem|se srdecnym pozdravem|hezky den|pekny den|prijemny den|zdravim|dobry den|dobry vecer|ahoj|cau|vazeny pane|vazena pani|vazeni|thanks|thank you|many thanks|thanks a lot|thx|cheers|best regards|kind regards|regards|warm regards|sincerely|yours sincerely|yours faithfully|have a nice day|have a good day|hi|hello|hey|dear|good morning|good afternoon|danke|danke schon|vielen dank|herzlichen dank|mit freundlichen grussen|freundliche grusse|viele grusse|beste grusse|liebe grusse|gruss|grusse|hallo|guten tag|guten morgen|sehr geehrte|sehr geehrter|schonen tag|einen schonen tag)\b(.*)$/;
/** (ii) výčet souborů / odkazů – uvozující obrat bez žádosti */
const LISTING = /^(soubory|soubor|vystupy|vystup|odkaz|odkazy|priloha|prilohy|v priloze|prikladam|posilam|zasilam|predavam|files?|outputs?|attachments?|attached|enclosed|link|links|share link|dateien|datei|anhang|anbei|im anhang|beigefugt|link zum)\b/;
/** „Please find … attached / below“, „Finden Sie anbei …“, „V příloze najdete …“, „viz protokol“ – výčet, ne žádost */
const FIND_ATTACHED = /\b(please )?find (the |our |my )?([\w.-]+ ){0,5}(attached|enclosed|below|above|here|in the (output )?folder|in the protocol|in the attachment)\b|\b(finden sie|erhalten sie) (anbei|im anhang|unten|beigefugt|hier|im ordner)\b|\b(anbei|im anhang|unten|hier) (finden|erhalten) sie\b|\b(v priloze|nize|vyse|ve slozce|v protokolu) (najdete|naleznete|obdrzite)\b|\b(najdete|naleznete|obdrzite) (v priloze|nize|vyse|ve slozce|v protokolu)\b|^(viz|see|siehe) (the |our |my |das |die |den )?([\w-]+ ){0,2}(protokol\w*|protocol|attached|attachment|below|above|odkaz\w*|link|soubor\w*|files?|prilo\w*|anhang|unten|oben|vystup\w*|outputs?|j|radek|line|zeile)\b/;
/** vsuvka na začátku, po které následuje samostatná věta („Prosím, výsledek je v příloze.“, „Bitte beachten Sie: …“) */
const LEAD_IN = /^(prosim|please|bitte|pozor|upozornuji|upozorneni|poznamka|note|please note|nb|hinweis|bitte beachten sie|beachten sie|achtung|fyi|pro informaci|zur info|zur information)\s*[,:–-]\s*/;

/* ───────────────────────── adresované čtenáři ───────────────────────── */

const POLITE = /\b(prosim|prosime|poprosim|poprosil bych|poprosila bych|please|pls|plz|kindly|bitte|ich bitte|wurde sie bitten|ware nett|waren sie so nett|so freundlich)\b/;
const MODAL = /\b(muzete|muzes|mohl byste|mohla byste|mohli byste|mohl bys|mohla bys|dokazete|zvladnete|could you|can you|can u|would you|would u|will you|wouldyou|could u|would you mind|do you mind|mind (checking|having|taking|giving|looking)|konnten sie|konnen sie|kannst du|konntest du|wurden sie|wurdest du|mochten sie|wollen sie)\b/;
const LETKNOW = /\b(dejte|dej|dejte mi|dej mi) (mi |nam )?(vedet|zpravu|echo)\b|\b(ozvete|ozvi|ozvete se|ozvi se|napiste|napis|sdelte|sdel|odpovezte|odpovez|pingnete|pingni|cinknete|cinkni)\b|\blet (me|us) know\b|\blmk\b|\b(tell|ping|ping|email|message|text|call|notify|contact) (me|us)\b|\bget back to (me|us)\b|\breach out\b|\bdrop (me|us) a (line|note)\b|\bbescheid\b|\b(sagen|teilen|schreiben|melden) sie (mir|uns|sich)\b|\bmelden sie sich\b|\bmeld dich\b|\bsag (mir|uns|bescheid)\b|\bgib (mir|uns)? ?bescheid\b|\bruckmeldung\b|\bfeedback\b|\bzpetnou vazbu\b/;
const HANDOFF = /\b(das )?letzte wort haben sie\b|\bhaben sie das letzte wort\b|\bposledni slovo (mate|je na)\b|\bna vas\b|\bna tobe\b|\bje na vas\b|\bnecham na\b|\bnechavam na\b|\bponecham na\b|\bprenecham\b|\bna vasi strane\b|\bz vasi strany\b|\bna vasem uvazeni\b|\bvase (vec|rozhodnuti|odpovednost|zodpovednost|starost|kontrola|overeni|porovnani|kompetence)\b|\bvasi (odpovednost|zodpovednost|kontrolu|kontrole)\b|\bna vlastni (riziko|zodpovednost|odpovednost|nebezpeci)\b|\b(je|lezi|zustava|spociva) (na|u) vas\b|\bu vas\b|\bup to you\b|\bover to you\b|\bin your (hands|court)\b|\bball is in your\b|\byour (call|responsibility|decision|job|side|end|discretion|risk|qa|team|engineer|engineers|people|technologist|quality|inspector|own risk)\b|\bon your (side|end)\b|\b(is|are|lies|rests|remains|stays|falls) (on|with|to) you\b|\b(is|are) (all )?yours\b|\byours (to|now)\b|\bleave (it|this|that|the \w+) (to|with|up to) you\b|\bat your (own )?(risk|discretion)\b|\bihnen uberlassen\b|\buberlasse(n)? (ich |wir )?(es |das )?(ihnen|dir|euch)\b|\bliegt (bei|an|in) (ihnen|dir|euch|ihren|ihrer)\b|\bobliegt (ihnen|dir)\b|\bihre (sache|verantwortung|entscheidung|aufgabe|prufung|kontrolle)\b|\bihrerseits\b|\bauf ihrer seite\b|\bin ihren handen\b|\bauf eigene (gefahr|verantwortung)\b|\bbei ihnen\b/;
/** odmítnutí odpovědnosti / „jen návrh“ – výsledek předaný ke kontrole */
const DISCLAIM = /\bneruc\w*\b|\bnezaruc\w*\b|\bnemohu zarucit\b|\bnemuzu zarucit\b|\bbez zaruky\b|\bza spravnost\b|\bcan'?t guarantee\b|\bcannot guarantee\b|\bcan not guarantee\b|\bno guarantee\w*\b|\bno warrant\w*\b|\bnot (responsible|liable)\b|\bwithout (any )?(guarantee|warranty)\b|\bkeine (gewahr|garantie|haftung|gewahrleistung)\b|\bohne (gewahr|garantie|haftung)\b|\bubernehme keine\b|\b(jen|jenom|pouze|only|just|nur|blo(ss|s)) (jako |as |als )?(an? |ein |einen |eine )?(navrh|koncept|draft|entwurf|rough draft|first draft|orientacn\w*|preliminary|vorlaufig\w*|skica|sketch|starting point|vychozi bod)\b|\b(berte|ber|ber to|treat|consider|betrachten sie|sehen sie)\b.*\b(jako|as|als) (an? |ein |einen |eine )?(navrh|koncept|draft|entwurf|preliminary|vorlaufig\w*|orientacn\w*|starting point)\b/;
/** delegace na třetí osobu (role / někdo) s pokynem nebo nutností */
const ROLE = /\b(qa|qc|qs|kvalit\w*|technolog\w*|konstrukter\w*|kontrolor\w*|mistr\w*|metrolog\w*|vedouci\w*|sef\w*|kolega|kolegu|kolegove|nekdo|nekoho|nekym|someone|somebody|anyone|another (person|engineer|pair)|a colleague|colleague|engineer|engineers|inspector|reviewer|supervisor|quality|checker|foreman|metrology|your (team|people|engineer)|jemand|kollege\w*|kollegin|konstrukteur\w*|prufer\w*|qualitatssicherung|meister|ingenieur\w*|vorgesetzt\w*|qualitat\w*)\b/;
const DELEGATE_ACT = /\b(nechte|nechat|nech|at|ať|aby|by mel\w*|by mela|by meli|mel by|mela by|meli by|musi|musel|have|get|let|should|ought|needs?|must|has to|have to|lassen|lass|sollte\w*|muss|mussen|potreba|treba|nutne|doporucuji|recommend\w*|suggest\w*|ideally|wise|worth|gut|besser|empfehl\w*|empfiehl\w*)\b/;
/** podmínka adresovaná čtenáři */
const COND = /\b(pokud|jestli|jestlize|kdyby|kdybyste|kdybys|v pripade|kdyz|az|jakmile|budete-li|chcete-li|potrebujete-li|if|in case|should you|when you|once you|whenever|unless|wenn|falls|sofern|sobald|im falle)\b/;
const COND_YOU = /\b(budete|chcete|potrebujete|najdete|uvidite|zjistite|narazite|mate|vy|vas|vam|you|your|you're|youre|you'd|you'll|youll|sie|ihnen|du|dir|ihr)\b|\b\w+(ete|ite|ate)\b/;
const COND_ANY = /\b(neco|cokoli|cokoliv|nejak\w*|neco z toho|anything|something|any \w+|aught|etwas|irgendetwas|irgendwas|was)\b/;
const RIGHTISH = /\b(nesedi|nesedelo|nesedely|nesedel|neodpovid\w*|nesouhlas\w*|spatne|spatn\w*|chyb\w*|off|wrong|odd|weird|strange|missing|incorrect|doesn'?t (match|fit|look)|not (match|fit|right|correct)|stimmt nicht|passt nicht|falsch|komisch|seltsam|fehl\w*|nesrovnal\w*|nejasn\w*|unclear|unklar|issue|issues|problem\w*)\b/;
/** nejistota o správnosti výsledku (ironie / naděje) – přenesené ověření */
const HEDGE = /\b(snad|doufam|doufejme|asi|mozna|nejspis|pravdepodobne|myslim|myslim si|tusim|verim|hopefully|i hope|i think|i believe|i guess|probably|should be (fine|ok|okay|right|good|correct|accurate)|ought to be|fingers crossed|knock on wood|hoffentlich|ich hoffe|wahrscheinlich|vermutlich|ich glaube|ich denke|durfte|sollte (passen|stimmen|reichen|gehen)|mělo by|melo by (to )?(sedet|byt|odpovidat|stacit)|mely by (sedet|odpovidat))\b/;
const CORRECTNESS = /\b(sedi|sedet|sedi to|dobre|dobry|spravn\w*|v poradku|odpovid\w*|ok|okay|fine|right|correct|accurate|good|works|fit|fits|match|matches|stimm\w*|passt|passen|richtig|korrekt|gut|in ordnung|chyb\w*|error\w*|fehler\w*|mistake\w*|wrong|vyjde|vychazi)\b/;
const IRONY = /\bco by se (mohlo )?(asi )?pokazit\b|\bwhat could (possibly )?go wrong\b|\bwas soll(te)? (da )?(schon )?schief\w*\b|\btrust me\b|\bverte mi\b|\bver mi\b|\bvertrauen sie mir\b|\bfamous last words\b|\b(na|for) (99|95|90) ?%|\bskoro jist\w*\b|\balmost certainly\b|\bfast sicher\b|\bbez zaruky\b|\bno promises\b|\bkeine versprechen\b|\b;-?\)|\bwink\b|\bmrk\b/;

/** druhá vrstva: nutnost / zbývající krok + ověření, porovnání, schválení (oznamovací věta) */
const PENDING = /\b(zbyva\w*|zbyvajici|chybi|ceka|cekaji|ceka se|je treba|je potreba|treba|potreba|nutno|nutne|nezbytn\w*|vyzaduj\w*|vyzadovat|doporuc\w*|radno|zadouci|vhodne|melo by se|mel by se|bylo by (dobre|fajn|vhodne|lepsi|rozumne|moudre)|by bylo (dobre|fajn|vhodne|lepsi)|would be (good|wise|great|best|nice|smart)|ware (gut|besser|sinnvoll|klug)|stalo by za to|stalo za to|stoji za to|by stalo za|musi se|mus\w*|meli byste|mela byste|mel byste|pending|outstanding|remaining|remains|still (needed|required|to be|open|due)|to be done|yet to be|todo|to-do|requires?|required|needs?|needed|necessary|recommend\w*|advis\w*|suggest\w*|should|must|ought|ausstehend|steht (noch )?aus|noch offen|fehlt noch|erforderlich|erfordert|benotigt|notig|empfehl\w*|empfiehl\w*|angeraten|anzuraten|ratsam|sollte\w*|muss|mussen)\b/;
const VERIFY_EXTRA = /\b(porovn\w*|srovn\w*|zopakov\w*|premer\w*|premereni|odsouhlas\w*|schval\w*|kontrol\w*|overen\w*|overit|prover\w*|qa|qc|qs|compar\w*|cross-?referenc\w*|match(ed|ing)? against|re-?measur\w*|measur\w*|sign[- ]?off|signoff|approv\w*|review\w*|verif\w*|validat\w*|inspect\w*|check\w*|double-?check\w*|vergleich\w*|abgleich\w*|gegencheck\w*|nachmess\w*|prufung|prufen|uberprufung|kontrolle|freigabe|abnahme|abnehmen|freigeben|gegenpruf\w*|sichtprufung|endkontrolle)\b/;
const NEGATED = /\b(nic|zadn\w*|zadne|zadna|zadny|neni|nezbyva|nechybi|neceka|nevyzaduje|nepotrebuje|no|none|nothing|not|nobody|kein\w*|nichts|0|nula)\b/;
/** věta o MNCADu / protokolu (popis provedené kontroly) */
const ABOUT_TOOL = /\b(mncad\w*|protokol\w*|protocol|report|software|automati\w*|automatisch)\b/;

/* ───────────────────────── tvary rozkazu ───────────────────────── */

/** česká 2. os. mn. č. oznamovací (ne rozkaz) – „najdete“, „budete“ … */
const CS_INDIC = new Set(["budete", "najdete", "naleznete", "dostanete", "obdrzite", "uvidite", "mate", "chcete", "muzete", "potrebujete", "vite", "znate", "jste", "ste", "pujdete", "zjistite", "dokazete", "zvladnete", "nemusite", "nemate", "nebudete", "budes", "vidite"]);
/** česká slova s koncovkou rozkazu, která rozkazem nejsou */
const CS_NOT_IMP = new Set(["prodej", "vydej", "jste", "ste", "kolej", "olej", "nej", "hej", "nejlepe", "beze", "baste", "teste", "plate", "note", "bitte", "seite", "kante", "platte", "mitte", "werte", "rate", "date", "state", "update", "complete", "estimate", "quote", "site", "write", "white", "quite", "minute", "route", "template", "delete", "create", "separate", "absolute", "concrete", "kote", "kotte", "fazete", "rozete", "rozeta", "planete", "rakete", "tablete", "kazete", "pipete", "etikete", "chybejte"]);
/** česká podstatná jména s koncovkou infinitivu */
const CS_NOT_INF = new Set(["pocet", "vypocet", "rozpocet", "kabinet", "format", "automat", "certifikat", "limit", "kredit", "tranzit", "byt", "set", "paket", "komplet", "internet", "budget", "plat", "material", "kontakt", "projekt", "objekt", "duplikat", "atest", "text", "kontext", "context", "test", "zit", "svit", "split", "unit", "bit", "kit", "profit", "audit", "deficit", "rit", "hit", "start", "part", "chat", "flat", "format", "mat", "detail", "puvod", "zavit", "obrat", "privat", "vysledek", "stat", "stit", "dekret", "magnet", "pamflet", "kvartet", "sonet", "planet", "plet", "ret", "sklet", "skelet", "spoj", "zbyt", "stav", "list", "drat", "prodej", "vydej", "nakup"]);
/** nemá za sebou předmět, ale je to výplň před rozkazem */
const FILL_EN = new Set(["please", "pls", "plz", "kindly", "just", "also", "and", "then", "now", "so", "ok", "okay", "hi", "hey", "maybe", "quickly", "again", "still", "finally", "lastly", "next", "first", "quick", "but", "oh", "btw", "or", "ideally"]);
const FILL = new Set(["a", "jeste", "prosim", "prosime", "tak", "pak", "ted", "rychle", "radsi", "radeji", "taky", "take", "hlavne", "jen", "pls", "please", "kindly", "just", "also", "and", "then", "now", "so", "ok", "okay", "hi", "hey", "maybe", "quickly", "again", "still", "finally", "lastly", "next", "first", "quick", "but", "oh", "btw", "pro", "jistotu", "bitte", "doch", "einfach", "kurz", "nochmal", "noch", "einmal", "und", "dann", "jetzt", "also", "ale", "nebo", "or", "aber", "oder", "idealne", "ideally", "pripadne"]);

/** anglická slova, která na začátku věty nejsou rozkaz (podmět, určení, spojka…) */
const EN_NOT_VERB = new Set(["the", "a", "an", "this", "that", "these", "those", "it", "its", "it's", "i", "i'm", "i've", "i'd", "i'll", "we", "we've", "we're", "they", "he", "she", "there", "here", "all", "both", "each", "every", "no", "not", "none", "one", "two", "three", "my", "our", "their", "his", "her", "your", "yours", "in", "on", "at", "for", "with", "from", "by", "after", "before", "since", "as", "per", "via", "to", "of", "into", "onto", "within", "without", "under", "over", "above", "below", "between", "about", "regarding", "re", "thanks", "thank", "attached", "enclosed", "also", "now", "today", "yesterday", "once", "when", "while", "because", "although", "though", "so", "and", "but", "or", "nor", "yet", "only", "just", "even", "everything", "nothing", "something", "anything", "someone", "nobody", "everyone", "mncad", "step", "pdf", "dxf", "drawing", "model", "part", "hole", "holes", "dimension", "dimensions", "plate", "file", "files", "link", "output", "outputs", "status", "state", "result", "results", "revision", "summary", "protocol", "report", "origin", "material", "mass", "weight", "scale", "format", "sheet", "view", "views", "tolerance", "tolerances", "thread", "bore", "pocket", "depth", "diameter", "width", "length", "height", "radius", "chamfer", "fillet", "flange", "shaft", "job", "share", "qr", "overall", "general", "final", "total", "main", "new", "old", "same", "other", "another", "further", "more", "most", "less", "first", "second", "third", "last", "next", "previous", "current", "latest", "draft", "hello", "hi", "dear", "best", "kind", "regards", "cheers", "yes", "ok", "okay", "sorry", "unfortunately", "fortunately", "please", "note", "nb", "fyi", "done", "complete", "ready", "verified", "checked", "replayed", "exported", "generated", "created", "saved", "built", "modelled", "modeled", "dimensioned", "drawn", "shared", "is", "are", "was", "were", "has", "had", "can", "will", "would", "could", "should", "may", "might", "must", "does", "did", "been", "such", "what", "which", "who", "how", "why", "where", "if", "unless", "then", "than", "very", "much", "many", "some", "any", "few", "several", "most", "half", "approx", "approximately", "about", "around", "exactly", "nominal"]);
/** slovo za anglickým slovesem, které z první pozice dělá rozkaz s předmětem */
const EN_OBJ = new Set(["it", "this", "that", "these", "those", "the", "a", "an", "me", "us", "them", "him", "her", "your", "my", "our", "his", "its", "sure", "everything", "all", "over", "through", "out", "up", "off", "qa", "qc", "someone", "somebody", "anyone", "each", "every", "both", "any", "back", "again", "against", "carefully", "quickly", "yourself", "twice", "once", "another", "if", "whether", "what", "how", "free", "dims", "dimensions", "tolerances", "holes", "measurements", "numbers", "values", "eyes"]);
/** slovo za anglickým tvarem, které z něj dělá podstatné jméno (Review of…, Check was…) */
const EN_NOUN_NEXT = new Set(["valve", "valves", "nut", "ring", "bolt", "pin", "gauge", "plug", "washer", "list", "box", "mark", "digit", "sum", "point", "was", "is", "are", "were", "of", "by", "has", "had", "ran", "passed", "completed", "done", "report", "reports", "result", "results", "protocol", "status", "log", "summary", "showed", "shows", "found", "confirmed", "returned", "ok", "complete", "finished"]);
/** začátky anglické věty, které jsou vždy pokyn */
const EN_DIRECTIVE_START = /^(don'?t|do not|never|always|be (sure|careful|aware)|feel free|make sure|make certain|ensure|let me|let us|let's|lets|remember|keep in mind|bear in mind|go ahead|you (should|need|must|might|may|will want|'ll want|ll want|want|have to|ought|could|can)|you'?d (better|want)|you'?ll (need|have|want)|i'?d (suggest|recommend|advise|ask)|i (suggest|recommend|advise|ask|would suggest|would recommend)|we (suggest|recommend|advise)|it'?s (best|wise|advisable|recommended|worth) )/;
/** německé „Verb + Sie“, „Verb + mal / bitte“ */
const DE_IMP_PART = new Set(["sie", "mal", "bitte", "doch", "kurz", "nochmal", "einmal", "einfach", "du", "ihr"]);
const DE_NOT_VERB = new Set(["haben", "sind", "konnen", "konnten", "werden", "wurden", "mochten", "wollen", "sollten", "mussen", "durfen", "finden", "erhalten", "sehen", "bekommen", "anbei", "hier", "unten", "oben", "im", "in", "das", "die", "der", "wie", "was", "wann", "wo", "welche", "welches", "welcher", "ob", "wenn", "falls", "danke", "vielen", "hallo", "sehr", "liebe", "lieber"]);

/** český tvar rozkazu (2. os. mn. č. / j. č.) podle koncovky; raw = malá písmena s diakritikou */
function csImperative(raw: string, f: string, start: boolean, next: string): boolean {
  if (CS_NOT_IMP.has(f) || f.length < 4) return false;
  if (/[aeiouyáéíóúůý]jte$/.test(raw)) return true; // porovnejte, zopakujte, dejte, pijte
  if (/ěte$/.test(raw)) return true; // mrkněte, vezměte, přečtěte
  if (/[bcčdďfghjklmnňpqrřštťvwxzž]te$/.test(raw)) return true; // hoďte, berte, nechte, přeměřte, ověřte
  if (/ste$/.test(raw)) return false; // jste, byste, kdybyste (pusťte / pište mají ť / š)
  if (/ete$/.test(f) && start && !CS_INDIC.has(f) && !/(ite|ate)$/.test(f)) return true; // pošlete, otevřete (na začátku věty)
  if (/(ej|uj)$/.test(f) && f.length >= 5 && (start || /^(si|to|se|mi|na|s|ho|je|vse|vsechno)$/.test(next))) return true; // porovnej, zopakuj
  if (/(ni|ti|ri|li|di)$/.test(f) && start && /^(si|to|se|mi|na|ho|je)$/.test(next)) return true; // mrkni na, pošli mi, otevři to
  return false;
}
/** český infinitiv na začátku řádku / klauze (úkol pro čtenáře: „- porovnat s předlohou“) */
function csInfinitive(f: string, next: string): boolean {
  if (CS_NOT_INF.has(f) || f.length < 5) return false;
  if (!/(ovat|nout|it|et|at|out)$/.test(f)) return false;
  if (/^[\d:=]/.test(next) || next === "" ) return /(ovat|nout|it)$/.test(f) && f.length >= 6 && next === "";
  return true;
}
/** anglické sloveso na začátku klauze s předmětem */
function enImperative(w: string, next: string): boolean {
  if (EN_NOT_VERB.has(w) || w.length < 2 || /[\d._/]/.test(w)) return false;
  if (/(s|ed|ing|ly|ion|ison|ment|ness|ity|ance|ence|ure)$/.test(w) && !/(ss|ess)$/.test(w)) return false;
  if (!next) return false;
  // integrace kola 10: „Deska QA“ (název dílu) není rozkaz – před rolí QA/QC/QS musí stát sloveso delegace („Have QA…“)
  if (/^(qa|qc|qs)$/.test(next)) return /^(have|get|let|ask|send|ping|call|tell|loop|cc|involve|show|give|pass|hand|forward|run|bring)$/.test(w);
  return EN_OBJ.has(next) || /^(dbl|double|re|cross|sanity|spot)-/.test(w);
}

/* ───────────────────────── rozbor ───────────────────────── */

export type ReaderHit = { kind: "question" | "imperative" | "request" | "condition" | "handoff" | "letknow" | "delegate" | "disclaim" | "pending" | "hedge"; text: string };

const KIND_LABEL: Record<ReaderHit["kind"], string> = {
  question: "otázka na čtenáře",
  imperative: "pokyn čtenáři",
  request: "prosba",
  condition: "podmínka pro čtenáře",
  handoff: "přenesení odpovědnosti",
  letknow: "„dejte vědět“",
  delegate: "delegace kontroly",
  disclaim: "odmítnutí odpovědnosti",
  pending: "zbývající kontrola",
  hedge: "nejistota o správnosti",
};

/** krátká citace věty pro hlášku */
const cite = (raw: string) => {
  const t = raw.replace(/\s+/g, " ").trim();
  return t.length > 48 ? `${t.slice(0, 46).trimEnd()}…` : t;
};

/** věty a řádky (odrážky bez značky) */
function sentences(msg: string): string[] {
  return msg
    .replace(/\r/g, "")
    .split(/\n+/)
    .flatMap((line) => line.replace(/^\s*(?:[-–—•*·▪►>]+|\d{1,2}[.)]|[a-z][.)])\s+/i, "").split(/(?<=[.!?;…])\s+|\s[–—]\s|\s-\s/))
    .map((s) => s.trim())
    .filter(Boolean);
}

/** R23 bez znalosti dokumentu: otázka na rozměr s označením kóty („hole d4“, „Radius r3“) nebo se zmínkou o značce „?“ */
const DIMQ = /\b(rozmer\w*|kot\w*|hloubk\w*|prumer\w*|delk\w*|sirk\w*|vysk\w*|polomer\w*|roztec\w*|radius|dimension\w*|depth|diameter|length|width|height|pitch|tiefe|durchmesser|lange|breite|hohe|mass|masse|abstand|hole|bore|pocket|bohrung|tasche|dira|diry|kaps\w*)\b/;
function r23Loose(raw: string, s: string, question: boolean, opts?: AskOpts): boolean {
  // kolo 7: „předchozí revize“ výkresu není ověřování
  const sr = s
    .replace(/\b(predchozi |puvodni |posledni |previous |prior |last |vorherig\w* |letzt\w* )?(revize|revizi|revision|revisionsstand)\b/g, " ")
    .replace(/\b(the|on the|at the|to the) (right|left)\b|\b(right|left)[- ](side|flange|hand|edge|end|face|hole|bore|wall|view)\b/g, " "); // strana, ne „správně“
  if (opts?.qRefs || !question || !DIMQ.test(s) || CORRECTNESS.test(sr) || VERIFY_EXTRA.test(sr) || words(sr).some((w) => !!lookup(w))) return false;
  // kolo 7: i „zda / whether / ob“ a výběr ze dvou hodnot („4 mm, nebo 5 mm?“)
  if (!/\b(jak\w*|kolik|what|which|how|wie|welche\w*|wieviel|zda|jestli|whether|ob)\b/.test(s) && !/\d\s*(mm|°)?,?\s+(or|nebo|ci|oder)\s+\d/.test(s)) return false;
  return /\b[a-z]{1,2}\d{1,3}\b/.test(s) || /["„“'‚‘]\s*\?\s*["“”'‘’]/.test(raw) || /\b(marked|oznacen\w*|markiert|gekennzeichnet)\b/.test(s);
}

/** rozbor jedné věty → nález (null = povolená věta) */
export function sentenceVerdict(raw: string, opts?: AskOpts): ReaderHit | null {
  const low0 = raw.toLowerCase().replace(/[„“”"«»()[\]{}]/g, " ").replace(/\s+/g, " ").trim();
  const f0 = fold(low0);
  // vsuvka na začátku („Prosím, …“, „Bitte beachten Sie: …“) – posuzuje se zbytek věty
  const lead = LEAD_IN.exec(f0);
  const f = lead ? f0.slice(lead[0].length) : f0;
  const low = lead ? low0.slice(low0.length - f.length) : low0;
  const s = f.replace(/[.!…;:,\s]+$/, "");
  if (!s || !/\p{L}/u.test(s)) return null;
  const question = /\?\s*["“”')\]]*\s*$/.test(raw) && !/(^|[\s⌀Ø×x])\d+(?:[.,]\d+)?\s*\?\s*$/.test(raw);
  const lang = langOf(low);

  // (iii) R23 – otázka / potvrzení konkrétní kóty „?“
  const r23 = (question || /\b(potvrd\w*|confirm\w*|bestatig\w*|doplnte|doplni|supply|liefern)\b/.test(s)) && r23Allowed(raw, s, opts) && (/\ba\d+\b/.test(s) || /\d\s*\?/.test(raw) || /\br23\b/.test(s));
  // (iv) neutrální zdvořilost bez slovesa
  const court = COURTESY.exec(s);
  if (court) {
    const rest = court[2].replace(/^[\s,!.]+/, "");
    // „Děkuji za kontrolu“, „Thanks for checking“, „Danke für die Prüfung“, „Díky předem“ – poděkování za kontrolu čtenáře
    if (/^(za|for|fur|in advance|predem|im voraus)\b/.test(rest) || /\b(in advance|predem|im voraus)\b/.test(rest)) {
      // kolo 6: posuzuje se jen to, ZA CO se děkuje (do čárky) – „Děkuji za upřesnění, zapracoval jsem je do revize B“ není žádost
      const head = rest.split(/\s*[,;]\s*/)[0];
      if (/\b(in advance|predem|im voraus)\b/.test(head) || words(head).some((w) => lookup(w)) || VERIFY_EXTRA.test(head) || /\b(look|feedback|zpetnou|ruckmeldung|pohled|time|cas|zeit|help|pomoc|hilfe)\b/.test(head))
        return { kind: "request", text: cite(raw) };
      return null;
    }
    if (!rest) return null;
    if (!/[?]\s*$/.test(raw)) return sentenceVerdict(rest, opts);
  }

  if (r23 || r23Loose(raw, s, question, opts)) return null;
  if (question) return { kind: "question", text: cite(raw) };
  if (LETKNOW.test(s)) return { kind: "letknow", text: cite(raw) };
  if (HANDOFF.test(s)) return { kind: "handoff", text: cite(raw) };
  if (DISCLAIM.test(s)) return { kind: "disclaim", text: cite(raw) };
  if (responsibilityShift(s)) return { kind: "handoff", text: cite(raw) }; // kolo 6: oznamovací přenos odpovědnosti
  const role = ROLE.exec(s);
  const toolDid = ABOUT_TOOL.test(s) && /\b(provedl\w*|probehl\w*|did|performed|ran|done|durchgefuhrt|erfolgt|ergab|found|confirmed|bestatigt|overil\w*|potvrdil\w*|porovnal\w*|compared|verglich\w*|verified|checked|gepruft)\b/.test(s);
  // integrace kola 10: samotné jméno role („Deska QA“, „QA“) není delegace – role „qa/qc/qs“ je zároveň slovo kontroly,
  // takže by se potvrdila sama sebou; delegace potřebuje sloveso / pokyn nebo slovo kontroly MIMO označení role
  const rest = role ? `${s.slice(0, role.index)} ${s.slice(role.index + role[0].length)}` : s;
  const verifyRest = VERIFY_EXTRA.test(rest) || words(rest).some((w) => !!lookup(w));
  if (role && (DELEGATE_ACT.test(s) || verifyRest) && !toolDid) return { kind: "delegate", text: cite(raw) };
  const listing = LISTING.test(s) || FIND_ATTACHED.test(s);
  if (MODAL.test(s) && !listing) return r23 ? null : { kind: "request", text: cite(raw) };

  // podmínka adresovaná čtenáři
  const cm = COND.exec(s);
  if (cm) {
    const after = s.slice(cm.index);
    if (COND_YOU.test(after) || COND_ANY.test(after) || RIGHTISH.test(after)) return { kind: "condition", text: cite(raw) };
  }

  // klauze: rozkaz na začátku klauze nebo kdekoli tvarem (čeština)
  const clauses = s.split(/\s*[,:;]\s*|\s(?:a|and|und|then|pak|dann|ale|but|aber|nebo|or|oder|so|tak|takze|also)\s/);
  for (const c0 of clauses) {
    const ws = words(c0);
    let k = 0;
    const fill = lang === "en" ? FILL_EN : FILL;
    while (k < ws.length - 1 && fill.has(ws[k])) k++;
    const first = ws[k] ?? "";
    // výčet souborů („bracket.step, bracket.pdf“) není věta
    if (/^[\w-]+\.[a-z0-9]{2,5}\b/.test(c0.slice(c0.indexOf(first)))) continue;
    const next = ws[k + 1] ?? "";
    if (!first) continue;
    if ((lang === "en" || lang === "?") && !coordinatedPredicate(s, c0)) {
      const cl = c0.slice(c0.indexOf(first));
      if (EN_DIRECTIVE_START.test(cl)) return { kind: "imperative", text: cite(raw) };
      if (enImperative(first, next) && !listing && !FIND_ATTACHED.test(cl)) return { kind: "imperative", text: cite(raw) };
      // sloveso ověření / porovnání na začátku klauze („Compare with the original.“, „Cross-check against…“)
      if (!EN_NOT_VERB.has(first) && !/^(qa|qc|qs)$/.test(first) && !/(s|ed|ing|ion|ment)$/.test(first.replace(/ss$/, "")) && next && !EN_NOUN_NEXT.has(next) && (/^(compare|cross-?check|cross-?reference|match|re-?measure|measure|approve|review|re-?review|verify|validate|inspect|check|re-?check|double-?check|proofread|sign)$/.test(first) || lookup(first)?.pos === "base")) return { kind: "imperative", text: cite(raw) };
    }
    if (lang === "de" || lang === "?") {
      if (!DE_NOT_VERB.has(first) && /^[a-z]{3,}$/.test(first) && DE_IMP_PART.has(next) && first !== "sie" && !listing && (next !== "sie" || /en$/.test(first)))
        return { kind: "imperative", text: cite(raw) };
      // úkol infinitivem na konci řádku bez podmětu („- mit Vorlage vergleichen“, „vor der Fertigung nachmessen“)
      const lastW = ws[ws.length - 1] ?? "";
      if (lang === "de" && ws.length <= 6 && /en$/.test(lastW) && (VERIFY_EXTRA.test(lastW) || lookup(lastW)) && !ws.some((w) => /^(ich|wir|sie|er|es|man|mncad|das|der|die|wurde|wurden|ist|sind|hat|haben)$/.test(w))) return { kind: "imperative", text: cite(raw) };
      if (/^(sie|du|ihr) (sollten|mussen|musst|solltest|sollt|konnten|konntet)\b/.test(c0.slice(c0.indexOf(first)))) return { kind: "imperative", text: cite(raw) };
    }
  }
  if (lang === "cs" || lang === "?" || /(ejte|ujte|ijte|ěte)\b/.test(low)) {
    const lw = words(low);
    const fw = words(s);
    // první slovo každé klauze (po výplni)
    const starts = new Set<number>();
    let pos = 0;
    for (const c0 of clauses) {
      const ws = words(c0);
      let k = 0;
      while (k < ws.length - 1 && FILL.has(ws[k])) k++;
      const idx = fw.indexOf(ws[k], pos);
      if (idx >= 0) {
        starts.add(idx);
        pos = idx;
      }
    }
    for (let i = 0; i < fw.length; i++) {
      const start = starts.has(i);
      // mimo jistě českou větu jen silné koncovky (-ejte, -ujte, -ěte)
      const strongOnly = lang !== "cs" && !/(jte|ěte)$/.test(lw[i] ?? "");
      if (!strongOnly && csImperative(lw[i] ?? fw[i], fw[i], start, fw[i + 1] ?? "") && !(listing && !start)) return { kind: "imperative", text: cite(raw) };
      if (start && !listing && lang === "cs" && csInfinitive(fw[i], fw[i + 1] ?? "") && !ABOUT_TOOL.test(s.split(" ").slice(0, 2).join(" "))) return { kind: "imperative", text: cite(raw) };
    }
  }
  if (POLITE.test(s) && !listing && !lead) return r23 ? null : { kind: "request", text: cite(raw) };

  // druhá vrstva (oznamovací věty): zbývající / nutná kontrola, nejistota o správnosti
  const negated = NEGATED.test(s) && !/\b(not|nicht|neni)\b.*\b(ver|check|pruf|kontrol|over)\w*/.test(s);
  const verify = VERIFY_EXTRA.test(s) || words(s).some((w) => !!lookup(w));
  if (PENDING.test(s) && verify && !negated && !/\ba\d+\b|\br23\b/.test(s) && !(ABOUT_TOOL.test(s) && /\b(provedl\w*|probehl\w*|did|performed|ran|done|durchgefuhrt|erfolgt|ergab|found|nasel|nenasel|confirmed|potvrdil\w*|overil\w*|bestatigt)\b/.test(s)))
    return { kind: "pending", text: cite(raw) };
  if ((HEDGE.test(s) && CORRECTNESS.test(s)) || IRONY.test(s) || IRONY.test(low)) return { kind: "hedge", text: cite(raw) };
  return null;
}

/**
 * Věty předávací zprávy adresované čtenáři (mimo R23) a oznamovací věty s přenesenou kontrolou – texty pro hlášku
 * ✗ handover.forbidden-phrase („druh: „citace““); prázdné = zpráva obsahuje jen povolené typy vět.
 */
export function readerDirected(msg: string, opts?: AskOpts): string[] {
  const out: string[] = [];
  for (const sn of sentences(msg)) {
    const v = sentenceVerdict(sn, opts);
    if (v) out.push(`${tr(KIND_LABEL[v.kind])}: „${v.text}“`);
  }
  out.push(...topicHits(msg, out)); // kolo 7: pozitivní seznam typů vět (w25g2/handover-topic.ts)
  return [...new Set(out)];
}
