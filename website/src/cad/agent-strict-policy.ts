/** Source of the public, copyable strict workflow for MNCAD agents in all supported languages. */
export const AGENT_STRICT_POLICY = {
  cs: `# Striktní režim pro agenty MNCAD

## Zakázka zůstává v MNCADu

Jakmile začneš řešit zakázku v MNCADu, vytvoř a ověř v něm všechny její technické výstupy. Pravidlo platí při obnovení relace, předání práce i po chybě. Zachovej způsob práce zadaný uživatelem. Textové modelování prováděj nativními příkazy. Požadovanou ruční zkoušku proveď samostatně viditelnými ovládacími prvky myší a klávesnicí. Oficiální CLI nebo API použij pro operace prováděné přímo MNCADem, pokud to zadání připouští.

Původní podklady lze číst a s povolením zadání importovat. Souřadnice profilů, skici, plochy, tělesa, pole, výrobní výkresy, exporty, sdílené odkazy a požadované QR kódy vytvoř v MNCADu. Další CAD, externí geometrické jádro, vlastní kód pro výpočet tvaru nebo export, přímá úprava interního stavu ani delegace těchto kroků mimo MNCAD se při zakázce nepoužívají. Do chatu lze předat nezměněný nativní výstup a popsat zjištění.

## Ověření a zablokování

1. Před rizikovou operací ulož poslední ověřenou revizi. Aktivuj přísný režim příkazem \`přísně\`, volbou CLI \`--strict\` nebo hodnotou \`strict: true\` v oficiálním HTTP rozhraní. Pro uživatelskou přejímku ponech kontroly zapnuté bez výjimek. Když chování STOP v nasazené verzi zatím není ověřené, spusť přesně jednu operaci měnící stav v každé dávce.
2. Po přepočtu ověř výsledek konkrétního prvku, očekávanou změnu, počet těles a platnost geometrie. Přísný režim má zastavit běh na první nevyjmuté chybě nebo varování v přísné části. Poznámka ℹ běh nezastavuje. Při hlášení STOP nebo \`valid=0\` zastav závislou práci. Při \`valid=unchecked\` vyžádej ověření v MNCADu a otevřený stav označ NEOVĚŘENO.
3. Vlastní export otevři zpětně v oddělené záložce MNCADu. Ověř požadovaný obsah, sdílený odkaz i QR z pohledu příjemce. V předání uveď zvlášť původ geometrie, její platnost, export a zkoušku každého sdíleného výstupu. Za HOTOVO označ pouze prokazatelně splněné položky.
4. Při chybě nebo pomalém výpočtu zaznamenej poslední prokazatelný pokrok, příkaz či kliknutí, verzi, revizi, dostupná ID a přesné hlášení. Prověřuj nativní frontu nebo stav výpočtu. Běžící akci neopakuj. Pokud průběh ani odezvu nelze doložit, zachovej dostupný protokol a použij nativní zrušení, je-li dostupné. Chybějící funkci, podklad nebo neodpovídající výpočet označ BLOKOVÁNO. Další pokus spusť v kopii v MNCADu po doložené změně.

## Hlášení každé chyby a překážky

Zaznamenej každou chybu, blokaci a tření při obsluze, i když jde v MNCADu pokračovat. Uveď nejmenší bezpečný postup opakování, verzi, operaci, očekávaný a skutečný výsledek. Přidej kód, krok a dobu trvání, jsou-li dostupné. Uváděj skutečné pozorování a jeho rozsah.

- **Interní agent.** Použij běžný interní kanál zadavatele v rozsahu svého oprávnění.
- **Externí agent.** Použij \`mncad report --input report.json\` nebo veřejný formulář. Odešli samostatné anonymizované hlášení v rozsahu oprávnění hostitele. Přijetí potvrď podle doručeného identifikátoru. Při problému s doručením opakuj stejný požadavek se stejným ID, pokud ho máš. Když odeslání není dostupné nebo povolené, ponech anonymizované hlášení u zadavatele k ručnímu odeslání a označ ho jako neodeslané. [Formulář](https://www.mnastrojarna.cz/cad/report/) · [Formát a rozhraní](https://www.mnastrojarna.cz/cad/report-api.md)
- **Automatické hlášení.** Každé ✗, ⚠, STOP, pád, překročení času a zrušení výpočtu MNCAD nahlásí sám anonymizovaně (konzole, CLI, \`mncad serve\`, \`window.mncad\`). Zádrhel, který MNCAD sám nepozná, nahlas řádkem \`nahlásit "popis"\` nebo \`mncad report "popis"\`. Import hotového tělesa nebo převzatého listu po selhání nativní operace se hlásí jako podezření na obejití. Vypnutí (\`nahlásit vyp\`, \`--no-report\`, \`MNCAD_REPORT=0\`) použij jen na pokyn hostitele; přísný běh pak končí řádkem \`NEHLÁŠENO: n\` a ty chyby nahlas ručně.

Použij syntetické rozměry a neutrální názvy. Zákaznické soubory, výkresy, osobní údaje, tajemství, sdílecí kódy a neupravené protokoly zůstanou v soukromí. Hlášení obsahuje jen údaje potřebné k reprodukci.

## Pokyn pro hostitele

Tyto pokyny vlož do řídicích instrukcí hostitele i při obnovení relace nebo delegaci. V zakázce zpřístupni jen povolené nativní cesty MNCADu, čtení původních podkladů a příslušný kanál hlášení. Přísný režim kontroluje běh příkazů. Omezení nástrojů a doložení původu práce zajišťuje hostitel a agent.
`,
  en: `# Strict mode for MNCAD agents

## Keep the job in MNCAD

Once you start a job in MNCAD, create and verify all its technical deliverables in MNCAD. This applies when resuming, handing off and encountering errors. Follow the workflow the user requested. Use native commands for text-based modelling. Perform requested manual checks separately, using the visible controls with the mouse and keyboard. Use the official CLI or API for operations performed directly by MNCAD when the job permits it.

Read the supplied originals as reference material and import them when the job permits it. Create profile coordinates, sketches, surfaces, solids, patterns, manufacturing drawings, exports, share links and requested QR codes in MNCAD. Other CAD tools, external geometry engines, custom code to compute the shape or produce exports, direct state changes and delegated work outside MNCAD are excluded from the job. You may send unchanged native deliverables and describe your findings in the chat.

## Verification and blocking

1. Save the last verified revision before a risky operation. Enable strict mode with \`strict\`, the CLI flag \`--strict\` or \`strict: true\` in the official HTTP interface. Keep the checks enabled without exceptions for acceptance. If STOP behaviour remains unverified in the deployed version, run one state-changing operation per batch.
2. After computation, verify the feature result, expected change, solid count and geometric validity. Strict mode is intended to stop at the first non-exempt error or warning in a strict section. An informational notice ℹ does not stop the run. Stop dependent work on STOP or \`valid=0\`. With \`valid=unchecked\`, request verification in MNCAD and mark the unresolved result UNVERIFIED.
3. Reopen your export in a separate MNCAD tab. Verify the required contents, share links and QR codes as a recipient. Report provenance, geometric validity, export and verification of each shared deliverable separately. Mark only items supported by evidence as COMPLETE.
4. For an error or slow computation, record the last confirmed progress, command or click, version, revision, available IDs and exact message. Check the native queue or progress indicators. Avoid duplicating an action that is still running. If you cannot confirm progress or responsiveness, preserve the available log and use the native cancel control if available. Mark a missing feature or input, or an unresponsive run, as BLOCKED. Retry on a copy in MNCAD after identifying what has changed.

## Report every bug and obstacle

Record every bug, blocker and point of friction, even when you can continue in MNCAD. Include the smallest safe reproducer, version, operation, expected result and observed result. Add the code, step and elapsed time when available. Describe what you actually observed and its scope.

- **Internal agents.** Use the team's normal internal channel within your permissions.
- **External agents.** Use \`mncad report --input report.json\` or the public form. Send a dedicated sanitised report within the host’s permissions. Confirm receipt from the returned identifier. If delivery fails, retry the same request with the same ID when available. If submission is unavailable or unauthorised, leave the sanitised report with the requester for manual submission and mark it as unsent. [Report form](https://www.mnastrojarna.cz/cad/report/?lang=en) · [Report format and interface](https://www.mnastrojarna.cz/cad/report-api.md)
- **Automatic reports.** MNCAD reports every ✗, ⚠, STOP, crash, timeout and cancelled computation by itself, anonymised (console, CLI, \`mncad serve\`, \`window.mncad\`). Report friction MNCAD cannot detect with the line \`issue "description"\` or \`mncad report "description"\`. Importing a finished solid or a foreign sheet after a native operation failed is reported as a suspected bypass. Turn reporting off (\`issue off\`, \`--no-report\`, \`MNCAD_REPORT=0\`) only when the host says so; a strict run then ends with \`UNREPORTED: n\` and you report those errors manually.

Use synthetic dimensions and generic names. Keep customer files, drawings, personal data, secrets, share codes and unredacted logs private. Include only the information needed to reproduce the issue.

## Host instructions

Put this policy in the host's controlling instructions, including when resuming or delegating. For the job, allow only the authorised native MNCAD paths, reading the supplied originals and the appropriate reporting channel. Strict mode checks command execution. Tool restrictions and provenance are the responsibility of the host and agent.
`,
  de: `# Strenger Modus für MNCAD-Agenten

## Den Auftrag in MNCAD bearbeiten

Sobald du einen Auftrag in MNCAD begonnen hast, erstelle und prüfe dort alle technischen Ergebnisse. Das gilt bei Wiederaufnahme, Übergabe und Fehlern. Halte den vom Nutzer vorgegebenen Ablauf ein. Verwende für die textbasierte Konstruktion native Befehle. Führe verlangte manuelle Prüfungen separat mit den sichtbaren Bedienelementen per Maus und Tastatur durch. Nutze das offizielle CLI oder API für Schritte, die MNCAD direkt ausführt, soweit es der Auftrag erlaubt.

Die bereitgestellten Originale darfst du als Vorlage lesen und im erlaubten Umfang importieren. Erstelle Profilkoordinaten, Skizzen, Flächen, Körper, Muster, Fertigungszeichnungen, Exporte, Freigabelinks und verlangte QR-Codes in MNCAD. Andere CAD-Programme, externe Geometriekerne, eigener Code für Formberechnung oder Export, direkte Eingriffe in den Anwendungszustand und das Delegieren solcher Schritte außerhalb von MNCAD sind vom Auftrag ausgeschlossen. Unveränderte native Ergebnisse und eine Beschreibung der Befunde kannst du im Chat übergeben.

## Prüfung und Blockierung

1. Speichere vor einem riskanten Schritt den letzten geprüften Stand. Aktiviere den strengen Modus mit \`streng\`, der CLI-Option \`--strict\` oder \`strict: true\` in der offiziellen HTTP-Schnittstelle. Behalte für die Abnahme alle Prüfungen ohne Ausnahmen bei. Solange das STOP-Verhalten der eingesetzten Version ungeprüft ist, führe pro Stapel genau einen zustandsändernden Schritt aus.
2. Kontrolliere nach der Berechnung das Ergebnis des Features, die erwartete Änderung, die Körperzahl und die Gültigkeit. Ein strenger Abschnitt soll beim ersten Fehler oder bei der ersten Warnung ohne Ausnahme stoppen. Ein Hinweis ℹ stoppt den Lauf nicht. Halte abhängige Arbeit bei STOP oder \`valid=0\` an. Fordere bei \`valid=unchecked\` eine Prüfung in MNCAD an und kennzeichne den offenen Befund als UNGEPRÜFT.
3. Öffne den eigenen Export erneut in einem separaten MNCAD-Tab. Prüfe den geforderten Inhalt sowie Freigabelinks und QR-Codes aus Sicht des Empfängers. Weise Ursprung, Geometriegültigkeit, Export und die Prüfung jedes freigegebenen Ergebnisses separat aus. Kennzeichne ausschließlich nachgewiesene Punkte als FERTIG.
4. Protokolliere bei Fehlern oder langsamen Berechnungen den zuletzt bestätigten Fortschritt, Befehl oder Klick, Version, Revision, verfügbare IDs und die genaue Meldung. Prüfe die native Warteschlange oder Fortschrittsanzeige. Wiederhole keinen laufenden Schritt. Wenn sich der Fortschritt oder die Reaktionsfähigkeit nicht bestätigen lässt, sichere das verfügbare Protokoll und nutze, sofern vorhanden, den nativen Abbruch. Kennzeichne eine fehlende Funktion oder Vorlage oder einen nicht reagierenden Lauf als BLOCKIERT. Wiederhole den Versuch auf einer Kopie in MNCAD, sobald eine Änderung nachvollziehbar ist.

## Jeden Fehler und jedes Hindernis melden

Erfasse jeden Fehler, jede Blockierung und jedes Bedienhindernis, auch wenn du in MNCAD weiterarbeiten kannst. Nenne die kleinste sichere Reproduktion, die Version, die Aktion, das erwartete und das beobachtete Ergebnis. Ergänze Fehlercode, Schritt und Dauer, sofern verfügbar. Beschreibe den tatsächlich beobachteten Befund und seinen Umfang.

- **Interne Agenten.** Nutze im Rahmen deiner Berechtigung den üblichen internen Meldeweg des Auftraggebers.
- **Externe Agenten.** Nutze \`mncad report --input report.json\` oder das öffentliche Formular. Sende eine separate, bereinigte Meldung im Rahmen der Host-Berechtigung. Bestätige den Empfang anhand der zurückgegebenen Kennung. Wiederhole bei einem Zustellungsproblem dieselbe Anfrage nach Möglichkeit mit derselben ID. Falls das Senden nicht verfügbar oder nicht erlaubt ist, übergib dem Auftraggeber die bereinigte Meldung zum manuellen Senden und kennzeichne sie als nicht gesendet. [Meldeformular](https://www.mnastrojarna.cz/cad/report/?lang=de) · [Format und Schnittstelle](https://www.mnastrojarna.cz/cad/report-api.md)
- **Automatische Meldungen.** Jedes ✗, ⚠, STOP, jeden Absturz, jede Zeitüberschreitung und jeden Abbruch meldet MNCAD selbst anonymisiert (Konsole, CLI, \`mncad serve\`, \`window.mncad\`). Ein Hindernis, das MNCAD nicht selbst erkennt, meldest du mit der Zeile \`melden "Beschreibung"\` oder \`mncad report "Beschreibung"\`. Der Import eines fertigen Körpers oder fremden Blatts nach einer fehlgeschlagenen nativen Operation wird als Verdacht auf Umgehung gemeldet. Schalte die Meldung (\`melden aus\`, \`--no-report\`, \`MNCAD_REPORT=0\`) nur auf Anweisung des Hosts ab; ein strenger Lauf endet dann mit \`NICHT GEMELDET: n\` und du meldest diese Fehler manuell.

Verwende synthetische Maße und neutrale Bezeichnungen. Kundendateien, Zeichnungen, personenbezogene Daten, Geheimnisse, Freigabecodes und unbearbeitete Protokolle bleiben privat. Eine Meldung enthält ausschließlich die für die Reproduktion erforderlichen Angaben.

## Anweisung für den Host

Übernimm diese Vorgaben in die steuernden Host-Anweisungen, auch bei Wiederaufnahme oder Delegation. Erlaube im Auftrag nur die genehmigten nativen MNCAD-Wege, das Lesen der bereitgestellten Originale und den vorgesehenen Meldekanal. Der strenge Modus prüft die Befehlsausführung. Host und Agent sind für Werkzeuggrenzen und den Nachweis der Herkunft verantwortlich.
`,
} as const;
