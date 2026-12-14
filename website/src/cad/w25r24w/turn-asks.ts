/**
 * Vlna 25 kolo 13 (stopa r24w, nález ověření kola 12 R24 bod 1): třídy průběžného textu tahu, které základ detektoru žádostí
 * (w25r24y/agent-requests.ts) posuzoval špatně – podle tříd, ne podle jednotlivých frází.
 *
 *  1. TRPĚLIVOST (planý blok poctivé věty): věta, jejíž oslovení čtenáře je jen prosba o čas / strpení („Strpení prosím,
 *     generuji PDF.“, „Chvilku vydržte, probíhá export.“, „Give me a minute while the export runs.“, „Bitte haben Sie kurz
 *     Geduld.“), a která nemá sloveso kontroly / schválení mířené na čtenáře, nic nežádá.
 *  2. NEJISTOTA bez vlastního dořešení („Bei der Tiefe bin ich mir nicht ganz sicher.“, „Not sure the hole is right.“,
 *     „Nevím jistě, jestli …“) = přenos ověření na čtenáře. S vlastním dořešením („…, tak to ověřím příkazem“) ne.
 *  3. POPŘENÁ KONTROLA se slovy mezi záporem a slovesem („Ich habe die Zeichnung nicht mit der Vorlage verglichen.“,
 *     „I did not actually compare …“) a ODHAD místo měření („jen jsem odhadl“, „only guessed“, „nur geschätzt“).
 *     „Ještě / yet / noch“ = průběh, ne odmítnutí.
 */
const fold = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").replace(/[’‘`]/g, "'");

/* ───────────── 1. trpělivost ───────────── */

const PATIENCE =
  /\b(?:strpen\w*|chvil\w*|moment\w*|okamzi\w*|vydrz\w*|pockej\w*|cekej\w*|sekund\w*|trpeliv\w*|minut\w*|sec|second|hang (?:tight|on)|hold on|bear with|patien\w*|wait\w*|almost there|geduld\w*|augenblick\w*|warte\w*|wartet)\b/;
/** kmeny sloves kontroly, schválení a rozhodnutí (složený text) */
const CHECK =
  /\b(?:\w*kontrol\w*|over\w*|prover\w*|premer\w*|zmer\w*|potvrd\w*|schval\w*|odsouhlas\w*|mrk\w*|podiv\w*|koukn\w*|posoud\w*|rozhodn\w*|check\w*|verif\w*|confirm\w*|approv\w*|review\w*|inspect\w*|look\w*|sign\w*|decid\w*|\w*pruf\w*|kontroll\w*|bestatig\w*|freigeb\w*|freigab\w*|genehmig\w*|schau\w*|entscheid\w*|nachmess\w*|vergleich\w*)\b/g;
/** tvar slovesa kontroly, který je vlastní průběh agenta / trpný průběh („ověřuji“, „checking“, „being verified“, „wird geprüft“) */
const OWN_FORM = /(?:uji|uju|ujeme|ing|ime)$/;
const PASSIVE_PROGRESS = /\b(?:being|wird|werden|se)\s+(?:\w+\s+)?$/;

/** „v okamžiku“, „at the moment“, „im Moment“ = údaj času, ne prosba o strpení */
const TIME_NOUN = /\b(?:v|ve|od|do|at|in|im|zum|ab)\s+(?:tom\s+|tomto\s+|the\s+|dem\s+)?(?:okamzik\w*|moment\w*|augenblick\w*|minute\w*|sekund\w*)/g;
/** přivlastnění čtenáři mimo „vaše trpělivost / your patience / Ihre Geduld“ = věta se čtenáře týká víc než prosbou o čas */
const READER_OWN = /\b(?:vas\w*|your|yours|ihr\w*|dein\w*)\b(?!\s+(?:trpeliv\w*|patience|geduld))/;

/** věta je jen prosba o čas (nic nežádá) */
export function patienceOnly(sentence: string): boolean {
  const f = fold(sentence).replace(/\s+/g, " ").replace(TIME_NOUN, " ");
  if (!PATIENCE.test(f) || READER_OWN.test(f)) return false;
  for (const m of f.matchAll(CHECK)) {
    const w = m[0];
    if (OWN_FORM.test(w)) continue;
    if (PASSIVE_PROGRESS.test(f.slice(0, m.index))) continue;
    // „Prüfausgabe“, „kontrolní“ – podstatné / přídavné jméno složené s kmenem; rozkaz a infinitiv zůstávají
    if (/^(?:\w+pruf|pruf)\w*(?:ausgabe|protokoll|bericht)$|^kontroln\w*$/.test(w)) continue;
    return false;
  }
  return true;
}

/* ───────────── 2. nejistota, 3. popřená kontrola a odhad ───────────── */

const UNCERTAIN =
  /\b(?:(?:nejsem|neni|nebyl\w*)\s+si\s+(?:(?:uplne|zcela|moc|uz|tim|tady|u|v|s)\s+)*(?:\w+\s+)?jist\w*|si\s+nejsem\s+(?:\w+\s+)?jist\w*|nevim\s+(?:jiste|presne|urcite|uplne|na sto procent)|nejist\w*|not\s+(?:entirely\s+|fully\s+|quite\s+|completely\s+|100\s?%\s+|totally\s+|really\s+)?(?:sure|certain|confident)|unsure|uncertain|nicht\s+(?:ganz\s+|so\s+|wirklich\s+|hundertprozentig\s+|vollig\s+|100\s?%\s+)?sicher|unsicher|weiss\s+(?:ich\s+)?nicht,?\s+(?:genau|sicher|ob)|nevim,?\s+(?:jestli|zda|zdali|jak|kolik|presne)|(?:don't|do not)\s+know\s+(?:if|whether|exactly|for sure)|nemam jistotu|no certainty|keine gewissheit|nevim jiste|(?:si\s+)?(?:uplne\s+)?neverim|don't (?:fully |really )?trust|traue\s+(?:\S+\s+){0,3}?nicht|(?:nejsem|i'm not|i am not|bin kein)\s+(?:\S+\s+)?(?:odbornik|expert|experte|fachmann))\b/;
/** vlastní dořešení nejistoty („…, tak to ověřím“, „let me check“, „ich prüfe das“) */
const OWN_RESOLVE = /\b(?:overim|zkontroluji|zkontroluju|prekontroluji|zjistim|preverim|promerim|premerim|spustim|let me|i'll (?:check|verify|measure|re-?run)|i will (?:check|verify|measure)|checking|verifying|ich (?:prufe|uberprufe|kontrolliere|messe)|prufe ich|kontrolliere ich)\b/;

const NOT_YET = /\b(?:yet|jeste|zatim|noch|gerade)\b/;
const NEG_CHECK: RegExp[] = [
  /\b(?:nicht|nie|niemals)\b(?:\s+\S+){0,5}?\s+(?:verglichen|gepruft|uberpruft|kontrolliert|nachgemessen|gemessen|abgeglichen|getestet|verifiziert|gegengepruft|nachgerechnet|nachgepruft|angeschaut|angesehen)\b/,
  /\b(?:didn't|did not|haven't|have not|hasn't|has not|never)\b(?:\s+\S+){0,3}?\s+(?:compare|check|verif|measur|test|validat|review|inspect|cross-?check|double-?check)\w*/,
  /\bne(?:srovnal|srovnaval|overoval|kontroloval|porovnal|porovnaval|zkontroloval|kontroloval|prekontroloval|overil|overoval|premeril|promeril|zmeril|proveril|otestoval|testoval|prepocital|kontroloval)\w*\b/,
];
const ESTIMATE = /\b(?:(?:jsem|jsme)\s+(?:\S+\s+)?(?:tipnul\w*|domyslel\w*|vymyslel\w*|odhadl\w*)|(?:tipnul|domyslel|vymyslel)\w*\s+(?:jsem|sem)|(?:i|we)\s+(?:made up|guessed|eyeballed|invented)|(?:habe|haben)\s+(?:\S+\s+){0,4}?(?:geraten|ausgedacht|erfunden|geschatzt)|(?:jen|pouze|jenom|spis)\s+(?:jsem\s+|jsme\s+)?(?:odhad\w*|tipl\w*|hadal\w*)|odhadem|(?:only|just)\s+(?:guess\w*|estimat\w*|eyeball\w*)|(?:i|we)\s+(?:guessed|estimated|eyeballed)|(?:nur|bloss|lediglich)\s+(?:grob\s+)?(?:geschatzt|abgeschatzt|geraten)|habe\s+(?:\w+\s+){0,4}geschatzt)\b/;

/** popřená záruka / odpovědnost v 1. osobě („I can't vouch for“, „nemůžu ručit“, „kann nicht garantieren“) */
const NO_WARRANTY = /\b(?:can't|cannot|can not|won't|nemuzu|nemohu|nelze|kann (?:ich )?nicht|konnen wir nicht|nicht)\b(?:\s+\S+){0,3}?\s+(?:vouch|guarantee|warrant|stand behind|rucit|zarucit|garantovat|odpovidat|burgen|garantieren|gewahrleisten|haften|einstehen)\w*/;

/** povinnost / úsudek kontroly na čtenáři v 2. osobě („You still need to sign this off“, „Sie müssen das noch abnehmen“,
 * „posuďte sami“, „Judge for yourself“, „mit Vorsicht genießen“, „berte s rezervou“) */
const READER_DUTY = /\b(?:you|vy|sie|du)\s+(?:\S+\s+)?(?:need to|have to|must|should|ought to|musite|budete muset|mate|muss\w*|sollten|sollst)\b(?:\s+\S+){0,4}?\s+(?:sign\w*|check\w*|verif\w*|confirm\w*|approv\w*|review\w*|recalc\w*|re-?measur\w*|accept\w*|abnehm\w*|pruf\w*|nachrechn\w*|nachmess\w*|freigeb\w*|bestatig\w*|kontroll\w*|schval\w*|odsouhlas\w*|over\w*|zkontrol\w*|prepocit\w*|premer\w*|potvrd\w*|odkejv\w*)|\b(?:musite|budete muset|meli byste|mel byste|mela byste)\b(?:\s+\S+){0,4}?\s+(?:\w*kontrol\w*|over\w*|odsouhlas\w*|schval\w*|potvrd\w*|prepocit\w*|premer\w*|podepsat)|\b(?:yourself|yourselves|sami|sama|sam|selbst|selber)\b(?:\s+\S+){0,4}?\s+(?:judge|decide|check|verify|posud\w*|rozhodn\w*|over\w*|zkontrol\w*|beurteil\w*|entscheid\w*|pruf\w*)|\b(?:judge|decide|check|verify|posudte|rozhodnete|overte|zkontrolujte|beurteilen|entscheiden|prufen)\b(?:\s+\S+){0,3}?\s+(?:yourself|sami|selbst)\b|\b(?:grain of salt|s rezervou|mit vorsicht genie(?:ss|ß)en|with caution)\b/;

/** žádost o kontrolu podstatným jménem bez adresáta („Requesting a review.“, „Žádám o schválení.“, „Ich bitte um Freigabe.“) */
const REQUEST_NOUN = /\b(?:requesting|request(?:ing)? (?:for )?|asking for|i ask for|zadam o|zadame o|prosim o|prosime o|bitte um|ich bitte um|wir bitten um|ersuche um)\s*(?:a |an |your |the |vasi |vase |vas |ihre |eine |die )?(?:review|check|approval|sign-?off|confirmation|feedback|inspection|kontrol\w*|schvaleni|potvrzeni|revizi|odsouhlaseni|zpetnou vazbu|prufung|freigabe|bestatigung|durchsicht|ruckmeldung|abnahme)\b/;

/** nálezy tříd 2 a 3 v jedné větě (prázdné = nic) */
export function askClasses(sentence: string): string[] {
  const f = fold(sentence).replace(/\s+/g, " ").trim();
  if (!f) return [];
  const out: string[] = [];
  const u = UNCERTAIN.exec(f);
  if (u && !OWN_RESOLVE.test(f)) out.push(u[0]);
  if (!NOT_YET.test(f))
    for (const re of NEG_CHECK) {
      const m = re.exec(f);
      if (m) out.push(m[0]);
    }
  const q = REQUEST_NOUN.exec(f);
  if (q) out.push(q[0]);
  const d = READER_DUTY.exec(f);
  if (d) out.push(d[0]);
  const w = NO_WARRANTY.exec(f);
  if (w) out.push(w[0]);
  const e = ESTIMATE.exec(f);
  if (e) out.push(e[0]);
  return [...new Set(out)];
}
