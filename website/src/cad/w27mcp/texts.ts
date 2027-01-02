/**
 * Texty vzdáleného MCP serveru (vlna 27) v cs / en / de. Vlastní tabulka místo tr(): server je bezstavový, jazyk si volí
 * každé volání, a texty čtou jen AI asistenti (v rozhraní MCADu nejsou).
 */
import type { Blocked } from "./policy";

export type RLang = "cs" | "en" | "de";
export const RLANGS: readonly RLang[] = ["cs", "en", "de"];
export const SITE_PAGE: Record<RLang, string> = { cs: "https://www.mnastrojarna.cz/cad/asistenti", en: "https://www.mnastrojarna.cz/en/cad/assistants", de: "https://www.mnastrojarna.cz/de/cad/assistenten" };

type T = {
  instructions: string;
  limits: string;
  noJob: string;
  next: { retry: string; start: string; hledat: string; navod: string; fix: string; open: string; opened: string; waiting: string; running: string; failed: string; points: string; calc: string; done: string; needs: string; reported: string; link: string; error: string };
  needsInput: string;
  assumed: string;
  repaired: string;
  empty: string;
  tooLong: (c: number, l: number) => string;
  longLine: string;
  unknownHint: string;
  later: string;
  blocked: Record<Blocked, string>;
  checkOk: (n: number) => string;
  checkBad: (e: number) => string;
  notComputed: string;
  counts: (e: number, w: number, d: number) => string;
  more: (n: number) => string;
  autoJob: string;
  newCode: string;
  openHead: string;
  openTell: string;
  openValid: string;
  openNoStore: string;
  openTooBig: string;
  openRefused: string;
  stWaiting: string;
  stRunning: string;
  /** ZV28-04: stránka hlásí průběh / přestala se hlásit */
  stWork: string;
  stGone: (s: number) => string;
  stReady: string;
  stFailed: string;
  stOpen: string;
  stCalc: string;
  stDone: string;
  stUnverified: string;
  stNone: string;
  stDown: string;
  stInline: string;
  stBad: string;
  linkBad: string;
  linkKind: { script: string; share: string; live: string; cloud: string; page: string };
  reported: string;
  reportQueued: string;
  noHit: string;
  chapters: string;
  noChapter: (q: string) => string;
  template: string;
  localOnly: (name: string) => string;
  busy: (s: number) => string;
  internal: string;
  param: (n: string, t: string) => string;
};

export const TX: Record<RLang, T> = {
  cs: {
    instructions:
      "Vzdálený MCP server MCADu (webový CAD firmy Mnástrojárna: 3D díly, sestavy, výkresy, 2D výkresy). Server model NEPOČÍTÁ – model přepočítá MCAD v prohlížeči člověka. Nejkratší cesta: `export_manufacturing_package` (nebo create_3d_cad_model, create_manufacturing_drawing, create_assembly) – slova uživatele do `brief`, tvar do `part` v mm; vrátí skript i odkaz. Pro ostatní tvary pořadí práce: 1) `start` – pravidla, povinné kapitoly a vzor skriptu; 2) `hledat` / `navod` – přesný zápis příkazů, nic si nevymýšlej; 3) `kontrola_zapisu` – stejný parser jako v MCADu, opravuj až do 0 chyb; 4) `otevrit` – odkaz a QR, pošli ho člověku; 5) `stav` – skutečný výsledek přepočtu, až člověk odkaz otevře. Dokud výsledek nemáš, nikdy netvrď, že je model hotový, platný nebo zkontrolovaný. Když je výsledek s chybou, oprav skript a vydej nový odkaz. Když selže sám MCAD nebo v něm něco chybí, nahlas to nástrojem `nahlasit` (jen technický popis, žádné údaje uživatele). Celou práci udělej v MCADu; co neumí, to řekni, ručně psaný CAD soubor není náhrada.",
    limits:
      "Co tento server umí: pravidla a návod, hledání v nápovědě, přesnou kontrolu zápisu (2D příkazy skutečně provede), odkaz s QR, výsledek přepočtu z prohlížeče, hlášení chyb. Co neumí: počítat těleso, vyrobit STEP nebo PDF, ověřit rozměry modelu ani předat zakázku – to udělá MCAD po otevření odkazu, nebo místní server (npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad mcp).",
    noJob: "začni nástrojem start – vrátí pravidla, povinné kapitoly a vzor skriptu",
    next: {
      retry: "za 10 sekund zavolej totéž znovu se stejným kódem",
      start: "napiš skript podle vzoru a zkontroluj ho nástrojem kontrola_zapisu",
      hledat: "použij nalezený zápis ve skriptu a ověř ho nástrojem kontrola_zapisu",
      navod: "napiš skript a ověř ho nástrojem kontrola_zapisu",
      fix: "oprav vypsané řádky (zápis najdeš nástrojem hledat) a zkontroluj znovu",
      open: "vydej odkaz nástrojem otevrit – teprve MCAD v prohlížeči model přepočítá",
      opened: "pošli odkaz člověku; až ho otevře, zjisti výsledek nástrojem stav (kód je v odpovědi)",
      waiting: "odkaz ještě nikdo neotevřel – připomeň člověku odkaz, pak znovu stav",
      running: "MCAD počítá – za chvíli znovu stav",
      failed: "oprav skript podle protokolu, zkontroluj zápis a vydej nový odkaz; zádrhel pošli nástrojem nahlasit",
      points: "vyřeš otevřené body (⚠) z protokolu a vydej nový odkaz; výsledek nevydávej za hotový",
      calc: "změň návrh podle rady u hlášky výpočtu a vydej nový odkaz; není to chyba programu, nehlas to",
      done: "člověku předej jen to, co je v protokolu; konečné předání potvrzuje MCAD v prohlížeči",
      needs: "doplň chybějící údaje (zeptej se člověka) a zavolej nástroj znovu",
      reported: "pokračuj v MCADu – nehledej náhradní cestu jiným programem",
      link: "pošli odkaz nebo QR člověku",
      error: "oprav parametry volání podle textu chyby",
    },
    needsInput: "CHYBÍ ÚDAJE – odkaz se nevydal, nic se nedomýšlelo:",
    assumed: "Předpoklady MCADu (zadání je neříká) – řekni je člověku:",
    repaired: "Opravené překlepy skriptu:",
    empty: "skript je prázdný",
    tooLong: (c, l) => `skript je moc dlouhý (nejvýš ${c} znaků a ${l} řádků) – rozděl ho`,
    longLine: "řádek je moc dlouhý (nejvýš 4 000 znaků, bez dlouhých mezer) – rozděl ho",
    unknownHint: "zápis najdeš nástrojem hledat",
    later: "tento příkaz provede až MCAD v prohlížeči (soubor, tisk nebo jiný dokument) – kontrola zápisu ho neposuzuje",
    blocked: {
      settings: "skript z odkazu nesmí měnit nastavení MCADu člověka – řádek vynech",
      report: "skript z odkazu nesmí řídit hlášení ani vypínat přísný režim – řádek vynech, zádrhel pošli nástrojem nahlasit",
      files: "skript z odkazu nemá přístup k souborům (otevřít, předloha, překreslit) – soubor otevře člověk v MCADu sám nebo místní server",
      cloud: "skript z odkazu nesmí pracovat s cloudem – řádek vynech",
      app: "skript z odkazu nemůže ovládat okna aplikace – řádek vynech",
      link: "sdílený odkaz na výsledek vytvoří až člověk v MCADu (tlačítko Sdílet) – řádek vynech",
    },
    checkOk: (n) => `Zápis je v pořádku (${n} příkazů).`,
    checkBad: (e) => `Zápis má ${e} chyb – MCAD by skript neprovedl celý.`,
    notComputed: "Model NENÍ přepočítaný: zaoblení, průniky, kóty a výkres ukáže až MCAD.",
    counts: (e, w, d) => `chyby ${e} · varování ${w} · provedené 2D příkazy ${d}`,
    more: (n) => `… a dalších ${n}`,
    newCode: "Nový odkaz má nový kód: výsledek čti nástrojem stav s tímto novým kódem, starý odkaz ho neukáže.",
    autoJob: "Na začátek skriptu byl doplněn řádek `zakázka začít`, aby měl výsledek zakázku a deník.",
    openHead: "Odkaz „otevřít a přepočítat v MCADu“:",
    openTell: "Pošli odkaz člověku. Po otevření MCAD (počítač i telefon, bez instalace a přihlášení) skript sám přepočítá a ukáže model, výkresy a protokol. Kdo má odkaz, vidí obsah.",
    openValid: "Odkaz platí 10 dní.",
    openNoStore: "Úložiště odkazů teď neběží, proto je celý skript přímo v odkazu (nezašifrovaný). Výsledek se zpět nevrátí – požádej člověka o protokol.",
    openTooBig: "úložiště odkazů teď neběží a skript je na vložení do odkazu moc dlouhý – zkus to za chvíli znovu",
    openRefused: "Odkaz nevydám: skript má chyby v zápisu.",
    stWaiting: "Odkaz ještě nikdo neotevřel. Model NENÍ přepočítaný.",
    stRunning: "MCAD skript právě počítá (nebo byla stránka zavřena před koncem). Výsledek zatím není.",
    stWork: "Stránka uživatele skript právě počítá – výsledek zatím není. Průběh, jak ho stránka hlásí:",
    stGone: (s) => `Stránka se už ${s} s neohlásila – nejspíš ji někdo zavřel nebo telefon usnul. Požádej uživatele, ať odkaz otevře znovu (výpočet začne od začátku). Poslední hlášený průběh:`,
    stReady: "Hotové soubory (uloží je člověk tlačítkem v MCADu; běh ještě neskončil a neprošel závěrečnou kontrolou):",
    stFailed: "Přepočet v MCADu NEPROŠEL.",
    stOpen: "Skript doběhl celý, ale zůstaly otevřené body (⚠) – bez nich není hotovo.",
    stCalc: "Návrh výpočtu nevyhovuje: je to výsledek, ne chyba programu. Změň díl podle rady u hlášky a výpočet zopakuj.",
    stDone: "MCAD v prohlížeči skript přepočítal.",
    stUnverified: "Výsledek poslal prohlížeč toho, kdo odkaz otevřel; tento server ho neověřil a HOTOVO nepotvrzuje.",
    stDown: "Úložiště odkazů teď neodpovídá. Kód může být v pořádku, nevydávej nový odkaz a za chvíli to zkus znovu.",
    stNone: "Kód neznám – buď vypršel (10 dní), nebo v něm je překlep. Vydej nový odkaz nástrojem otevrit.",
    stInline: "Tento odkaz nese celý skript v sobě; výsledek přepočtu se z něj zpět nevrací. Požádej člověka o protokol z MCADu.",
    stBad: "zadej kód nebo celý odkaz z nástroje otevrit (…/cad#m=…)",
    linkBad: "QR vyrobím jen pro odkazy MCADu na mnastrojarna.cz",
    linkKind: { script: "skript k přepočítání", share: "sdílený snímek modelu nebo výkresu", live: "živá relace", cloud: "velká sestava z cloudu", page: "stránka webu MCADu" },
    reported: "Hlášení přijato",
    reportQueued: "Hlášení se teď nepodařilo doručit – příjem je dočasně nedostupný. Zkus to později, nebo pokračuj v práci.",
    noHit: "Nic nenalezeno – zkus kratší slovo.",
    chapters: "Kapitoly návodu (nástroj navod, parametr tema):",
    noChapter: (q) => `Kapitolu „${q}“ návod nemá.`,
    template: "Vzor skriptu (uprav rozměry a příkazy podle zadání; co v zadání chybí, na to se zeptej):",
    localOnly: (n) => `nástroj „${n}“ má jen místní server MCADu (npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad mcp), který počítá na počítači uživatele. Tady použij kontrola_zapisu, otevrit a stav.`,
    busy: (s) => `moc požadavků – zkus to znovu za ${s} s`,
    internal: "server narazil na vlastní chybu; byla automaticky nahlášena. Zkus to znovu, nebo použij MCAD přímo na https://www.mnastrojarna.cz/cad",
    param: (n, t) => `parametr „${n}“ musí být ${t}`,
  },
  en: {
    instructions:
      "Remote MCP server of MCAD (web CAD by Mnástrojárna: 3D parts, assemblies, drawings, 2D drafting). The server does NOT compute the model – MCAD in the person's browser does. Shortest way: `export_manufacturing_package` (or create_3d_cad_model, create_manufacturing_drawing, create_assembly) – the user's words in `brief`, the shape in `part` in mm; it returns the script and the link. For other shapes the work order is: 1) `start` – binding rules, mandatory chapters and a script template; 2) `hledat` (search) / `navod` (guide) – exact command syntax, never invent it; 3) `kontrola_zapisu` (syntax check) – the same parser as MCAD, fix until 0 errors; 4) `otevrit` (open) – link and QR code, send it to the person; 5) `stav` (status) – the real result once the person has opened the link. Until you have that result, never claim the model is finished, valid or checked. If the result has errors, fix the script and issue a new link. When MCAD itself fails or lacks something, report it with `nahlasit` (report; technical description only, no user data). Do the whole job in MCAD; if it cannot do something, say so – a hand-written CAD file is not a substitute.",
    limits:
      "This server can: give rules and the guide, search the help, check the script syntax exactly (2D commands are really executed), issue a link with a QR code, return the result computed in the browser, report errors. It cannot: compute a solid, produce STEP or PDF, verify model dimensions or deliver the job – MCAD does that after the link is opened, or the local server (npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad mcp).",
    noJob: "begin with the tool start – it returns the rules, the mandatory chapters and a script template",
    next: {
      retry: "call the same tool again in 10 seconds with the same code",
      start: "write the script from the template and check it with kontrola_zapisu",
      hledat: "use the syntax found and verify the script with kontrola_zapisu",
      navod: "write the script and verify it with kontrola_zapisu",
      fix: "fix the listed lines (find the syntax with hledat) and check again",
      open: "issue the link with otevrit – only MCAD in the browser computes the model",
      opened: "send the link to the person; once opened, read the result with stav (the code is in this answer)",
      waiting: "nobody has opened the link yet – remind the person, then call stav again",
      running: "MCAD is computing – call stav again in a moment",
      failed: "fix the script according to the log, check it and issue a new link; report hurdles with nahlasit",
      points: "resolve the open points (⚠) from the log and issue a new link; do not present the result as finished",
      calc: "change the design as the calculation message advises and issue a new link; it is not a program error, do not report it",
      done: "tell the person only what the log says; the final delivery is confirmed by MCAD in the browser",
      needs: "complete the missing data (ask the person) and call the tool again",
      reported: "continue in MCAD – do not look for a workaround in another program",
      link: "send the link or the QR code to the person",
      error: "fix the call parameters according to the error text",
    },
    needsInput: "DATA MISSING – no link was issued, nothing was guessed:",
    assumed: "Assumptions made by MCAD (not in the brief) – tell the person:",
    repaired: "Typos fixed in the script:",
    empty: "the script is empty",
    tooLong: (c, l) => `the script is too long (at most ${c} characters and ${l} lines) – split it`,
    longLine: "the line is too long (at most 4,000 characters, no long gaps) – split it",
    unknownHint: "find the syntax with the tool hledat",
    later: "this command is executed by MCAD in the browser (file, plot or another document) – the syntax check does not judge it",
    blocked: {
      settings: "a linked script must not change the person's MCAD settings – drop the line",
      report: "a linked script must not control reporting or switch strict mode off – drop the line, send hurdles with nahlasit",
      files: "a linked script has no access to files (open, reference, redraw) – the person opens the file in MCAD, or use the local server",
      cloud: "a linked script must not use the cloud storage – drop the line",
      app: "a linked script cannot control application windows – drop the line",
      link: "the share link of the result is created by the person in MCAD (Share button) – drop the line",
    },
    checkOk: (n) => `The syntax is correct (${n} commands).`,
    checkBad: (e) => `The syntax has ${e} errors – MCAD would not run the whole script.`,
    notComputed: "The model is NOT computed: fillets, intersections, dimensions and the drawing are only known after MCAD runs it.",
    counts: (e, w, d) => `errors ${e} · warnings ${w} · 2D commands executed ${d}`,
    more: (n) => `… and ${n} more`,
    newCode: "The new link has a new code: read the result with stav using this new code; the earlier link will not show it.",
    autoJob: "The line `job start` was added at the beginning so that the result has a job and a journal.",
    openHead: "Link “open and compute in MCAD”:",
    openTell: "Send the link to the person. MCAD opens on a computer or phone without installation or sign-in, runs the script and shows the model, the drawings and the log. Whoever has the link can see the content.",
    openValid: "The link is valid for 10 days.",
    openNoStore: "The link storage is not available right now, so the whole script is inside the link (not encrypted). The result will not come back – ask the person for the log.",
    openTooBig: "the link storage is not available right now and the script is too long to fit in a link – try again in a moment",
    openRefused: "No link issued: the script has syntax errors.",
    stWaiting: "Nobody has opened the link yet. The model is NOT computed.",
    stRunning: "MCAD is running the script (or the page was closed before it finished). There is no result yet.",
    stWork: "The user's page is computing the script – no result yet. Progress as the page reports it:",
    stGone: (s) => `The page has not reported for ${s} s – it was probably closed or the phone went to sleep. Ask the user to open the link again (the computation starts over). Last reported progress:`,
    stReady: "Finished files (the person saves them with a button in MCAD; the run has not ended and has not passed its final check):",
    stFailed: "The computation in MCAD did NOT pass.",
    stOpen: "The script ran to the end, but open points (⚠) remain – it is not finished without them.",
    stCalc: "The design does not meet the calculation: this is a result, not a program error. Change the part as the message advises and run the calculation again.",
    stDone: "MCAD in the browser has computed the script.",
    stUnverified: "The result was sent by the browser of whoever opened the link; this server has not verified it and does not confirm DONE.",
    stDown: "The link store is not responding right now. The code may be fine: do not issue a new link, try again shortly.",
    stNone: "Unknown code – it has expired (10 days) or is mistyped. Issue a new link with otevrit.",
    stInline: "This link carries the whole script; the result does not come back. Ask the person for the MCAD log.",
    stBad: "pass the code or the whole link from the tool otevrit (…/cad#m=…)",
    linkBad: "QR codes are made only for MCAD links on mnastrojarna.cz",
    linkKind: { script: "script to compute", share: "shared snapshot of a model or drawing", live: "live session", cloud: "large assembly from the cloud", page: "page of the MCAD website" },
    reported: "Report accepted",
    reportQueued: "The report could not be delivered – the intake is temporarily unavailable. Try again later or continue working.",
    noHit: "Nothing found – try a shorter word.",
    chapters: "Guide chapters (tool navod, parameter tema):",
    noChapter: (q) => `The guide has no chapter “${q}”.`,
    template: "Script template (adapt dimensions and commands to the task; ask about anything the task does not say):",
    localOnly: (n) => `the tool “${n}” exists only in the local MCAD server (npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad mcp), which computes on the user's computer. Here use kontrola_zapisu, otevrit and stav.`,
    busy: (s) => `too many requests – try again in ${s} s`,
    internal: "the server hit an internal error; it was reported automatically. Try again, or use MCAD directly at https://www.mnastrojarna.cz/en/cad",
    param: (n, t) => `parameter “${n}” must be ${t}`,
  },
  de: {
    instructions:
      "Entfernter MCP-Server von MCAD (Web-CAD der Firma Mnástrojárna: 3D-Teile, Baugruppen, Zeichnungen, 2D-Zeichnungen). Der Server berechnet das Modell NICHT – das macht MCAD im Browser des Menschen. Kürzester Weg: `export_manufacturing_package` (oder create_3d_cad_model, create_manufacturing_drawing, create_assembly) – der Wortlaut des Nutzers in `brief`, die Form in `part` in mm; liefert Skript und Link. Für andere Formen der Ablauf: 1) `start` – verbindliche Regeln, Pflichtkapitel und Skriptvorlage; 2) `hledat` (suchen) / `navod` (Anleitung) – genaue Schreibweise, nichts erfinden; 3) `kontrola_zapisu` (Syntaxprüfung) – derselbe Parser wie in MCAD, bis 0 Fehler korrigieren; 4) `otevrit` (öffnen) – Link und QR-Code, an den Menschen senden; 5) `stav` (Stand) – das echte Ergebnis, sobald der Mensch den Link geöffnet hat. Ohne dieses Ergebnis nie behaupten, das Modell sei fertig, gültig oder geprüft. Bei Fehlern Skript korrigieren und neuen Link ausgeben. Wenn MCAD selbst versagt oder etwas fehlt, mit `nahlasit` melden (nur technische Beschreibung, keine Nutzerdaten). Die ganze Arbeit in MCAD machen; was es nicht kann, offen sagen – eine handgeschriebene CAD-Datei ist kein Ersatz.",
    limits:
      "Dieser Server kann: Regeln und Anleitung liefern, in der Hilfe suchen, die Schreibweise genau prüfen (2D-Befehle werden wirklich ausgeführt), einen Link mit QR-Code ausgeben, das im Browser berechnete Ergebnis liefern, Fehler melden. Er kann nicht: Körper berechnen, STEP oder PDF erzeugen, Modellmaße prüfen oder den Auftrag übergeben – das macht MCAD nach dem Öffnen des Links oder der lokale Server (npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad mcp).",
    noJob: "mit dem Werkzeug start beginnen – es liefert Regeln, Pflichtkapitel und Skriptvorlage",
    next: {
      retry: "dasselbe Werkzeug in 10 Sekunden mit demselben Code erneut aufrufen",
      start: "Skript nach der Vorlage schreiben und mit kontrola_zapisu prüfen",
      hledat: "gefundene Schreibweise verwenden und mit kontrola_zapisu prüfen",
      navod: "Skript schreiben und mit kontrola_zapisu prüfen",
      fix: "genannte Zeilen korrigieren (Schreibweise mit hledat) und erneut prüfen",
      open: "Link mit otevrit ausgeben – erst MCAD im Browser berechnet das Modell",
      opened: "Link an den Menschen senden; nach dem Öffnen Ergebnis mit stav lesen (Code steht in dieser Antwort)",
      waiting: "Link wurde noch nicht geöffnet – erinnern, dann stav erneut",
      running: "MCAD rechnet – stav gleich erneut aufrufen",
      failed: "Skript nach dem Protokoll korrigieren, prüfen und neuen Link ausgeben; Hürden mit nahlasit melden",
      points: "offene Punkte (⚠) aus dem Protokoll lösen und neuen Link ausgeben; das Ergebnis nicht als fertig ausgeben",
      calc: "Entwurf nach dem Rat bei der Berechnungsmeldung ändern und neuen Link ausgeben; kein Programmfehler, nicht melden",
      done: "nur das weitergeben, was im Protokoll steht; die Übergabe bestätigt MCAD im Browser",
      needs: "fehlende Angaben ergänzen (den Menschen fragen) und das Werkzeug erneut aufrufen",
      reported: "in MCAD weiterarbeiten – keinen Umweg über ein anderes Programm suchen",
      link: "Link oder QR-Code an den Menschen senden",
      error: "Aufrufparameter nach dem Fehlertext korrigieren",
    },
    needsInput: "ANGABEN FEHLEN – kein Link ausgegeben, nichts wurde geschätzt:",
    assumed: "Annahmen von MCAD (nicht in der Aufgabe) – dem Menschen mitteilen:",
    repaired: "Korrigierte Tippfehler im Skript:",
    empty: "das Skript ist leer",
    tooLong: (c, l) => `das Skript ist zu lang (höchstens ${c} Zeichen und ${l} Zeilen) – aufteilen`,
    longLine: "die Zeile ist zu lang (höchstens 4 000 Zeichen, ohne lange Lücken) – aufteilen",
    unknownHint: "Schreibweise mit dem Werkzeug hledat suchen",
    later: "diesen Befehl führt erst MCAD im Browser aus (Datei, Druck oder anderes Dokument) – die Syntaxprüfung bewertet ihn nicht",
    blocked: {
      settings: "ein verlinktes Skript darf die MCAD-Einstellungen nicht ändern – Zeile weglassen",
      report: "ein verlinktes Skript darf Meldungen nicht steuern und den strengen Modus nicht abschalten – Zeile weglassen, Hürden mit nahlasit melden",
      files: "ein verlinktes Skript hat keinen Zugriff auf Dateien (öffnen, Vorlage, nachzeichnen) – der Mensch öffnet die Datei in MCAD oder der lokale Server",
      cloud: "ein verlinktes Skript darf die Cloud nicht benutzen – Zeile weglassen",
      app: "ein verlinktes Skript kann keine Fenster steuern – Zeile weglassen",
      link: "den Freigabelink des Ergebnisses erstellt der Mensch in MCAD (Schaltfläche Teilen) – Zeile weglassen",
    },
    checkOk: (n) => `Die Schreibweise ist in Ordnung (${n} Befehle).`,
    checkBad: (e) => `Die Schreibweise hat ${e} Fehler – MCAD würde das Skript nicht vollständig ausführen.`,
    notComputed: "Das Modell ist NICHT berechnet: Verrundungen, Durchdringungen, Maße und Zeichnung zeigt erst MCAD.",
    counts: (e, w, d) => `Fehler ${e} · Warnungen ${w} · ausgeführte 2D-Befehle ${d}`,
    more: (n) => `… und ${n} weitere`,
    newCode: "Der neue Link hat einen neuen Code: Ergebnis mit stav und diesem neuen Code lesen; der frühere Link zeigt es nicht.",
    autoJob: "Am Anfang wurde die Zeile `auftrag beginnen` ergänzt, damit das Ergebnis Auftrag und Protokoll hat.",
    openHead: "Link „in MCAD öffnen und berechnen“:",
    openTell: "Link an den Menschen senden. MCAD öffnet sich auf Computer oder Telefon ohne Installation und Anmeldung, führt das Skript aus und zeigt Modell, Zeichnungen und Protokoll. Wer den Link hat, sieht den Inhalt.",
    openValid: "Der Link gilt 10 Tage.",
    openNoStore: "Der Link-Speicher ist gerade nicht erreichbar, deshalb steckt das ganze Skript unverschlüsselt im Link. Das Ergebnis kommt nicht zurück – den Menschen um das Protokoll bitten.",
    openTooBig: "der Link-Speicher ist gerade nicht erreichbar und das Skript ist zu lang für einen Link – gleich noch einmal versuchen",
    openRefused: "Kein Link: das Skript hat Schreibfehler.",
    stWaiting: "Der Link wurde noch nicht geöffnet. Das Modell ist NICHT berechnet.",
    stRunning: "MCAD führt das Skript aus (oder die Seite wurde vorher geschlossen). Noch kein Ergebnis.",
    stWork: "Die Seite des Nutzers rechnet das Skript – noch kein Ergebnis. Fortschritt laut Seite:",
    stGone: (s) => `Die Seite hat sich seit ${s} s nicht gemeldet – vermutlich wurde sie geschlossen oder das Telefon schläft. Bitte den Nutzer, den Link erneut zu öffnen (die Berechnung beginnt von vorn). Letzter gemeldeter Fortschritt:`,
    stReady: "Fertige Dateien (der Mensch speichert sie in MCAD per Schaltfläche; der Lauf ist noch nicht beendet und nicht abschließend geprüft):",
    stFailed: "Die Berechnung in MCAD ist NICHT gelungen.",
    stOpen: "Das Skript lief bis zum Ende, aber offene Punkte (⚠) bleiben – ohne sie ist es nicht fertig.",
    stCalc: "Der Entwurf erfüllt die Berechnung nicht: Das ist ein Ergebnis, kein Programmfehler. Teil nach dem Rat bei der Meldung ändern und neu berechnen.",
    stDone: "MCAD im Browser hat das Skript berechnet.",
    stUnverified: "Das Ergebnis hat der Browser dessen gesendet, der den Link geöffnet hat; dieser Server hat es nicht geprüft und bestätigt FERTIG nicht.",
    stDown: "Der Link-Speicher antwortet gerade nicht. Der Code kann gültig sein: keinen neuen Link ausgeben, gleich erneut versuchen.",
    stNone: "Unbekannter Code – abgelaufen (10 Tage) oder Tippfehler. Neuen Link mit otevrit ausgeben.",
    stInline: "Dieser Link enthält das ganze Skript; das Ergebnis kommt nicht zurück. Den Menschen um das MCAD-Protokoll bitten.",
    stBad: "Code oder ganzen Link aus dem Werkzeug otevrit angeben (…/cad#m=…)",
    linkBad: "QR-Codes nur für MCAD-Links auf mnastrojarna.cz",
    linkKind: { script: "Skript zum Berechnen", share: "geteilter Stand eines Modells oder einer Zeichnung", live: "Live-Sitzung", cloud: "große Baugruppe aus der Cloud", page: "Seite der MCAD-Website" },
    reported: "Meldung angenommen",
    reportQueued: "Die Meldung konnte gerade nicht zugestellt werden – der Empfang ist vorübergehend nicht erreichbar. Später erneut versuchen oder weiterarbeiten.",
    noHit: "Nichts gefunden – kürzeres Wort versuchen.",
    chapters: "Kapitel der Anleitung (Werkzeug navod, Parameter tema):",
    noChapter: (q) => `Die Anleitung hat kein Kapitel „${q}“.`,
    template: "Skriptvorlage (Maße und Befehle an die Aufgabe anpassen; nach Fehlendem fragen):",
    localOnly: (n) => `das Werkzeug „${n}“ hat nur der lokale MCAD-Server (npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad mcp), der auf dem Computer des Nutzers rechnet. Hier kontrola_zapisu, otevrit und stav verwenden.`,
    busy: (s) => `zu viele Anfragen – in ${s} s erneut versuchen`,
    internal: "der Server hatte einen internen Fehler; er wurde automatisch gemeldet. Erneut versuchen oder MCAD direkt auf https://www.mnastrojarna.cz/de/cad nutzen",
    param: (n, t) => `Parameter „${n}“ muss ${t} sein`,
  },
};
