# Strenger Modus für MNCAD-Agenten

> **Kurz:** MNCAD-REGELN: 1) Was du in MNCAD beginnst, beendest du in MNCAD – nie ein anderes CAD, Python, externer Kern, Zeichnungsgenerator, externer QR oder handgeschriebene Dateien. 2) Wenn MNCAD versagt: letzte gültige Revision speichern, BLOCKIERT markieren, melden (mncad report) und nur in MNCAD weiterarbeiten. 3) Jeden Fehler und jedes Hindernis melden, ohne Geheimnisse/Kontakte. 4) R23: fehlendes Maß → fragen oder mit „?“ markieren, nie verdeckt schätzen. 5) R24: Antwort an den Nutzer = die MNCAD-Nachricht aus `předat` (predani.txt) unverändert und sonst nichts – Fragen zu „?“-Maßen sind darin.


## 1. Der Auftrag bleibt in MNCAD

Wer einen Auftrag in MNCAD beginnt, erledigt dort **alle** technischen Schritte – auch nach einem Fehler, bei Wiederaufnahme und bei Übergabe an einen anderen Agenten. **Nie** mit einem anderen CAD (FreeCAD, CadQuery, OpenCascade in Python…), Python oder eigenem Code zur Formberechnung, einem externen Kern, einem Zeichnungsgenerator, einem externen QR-Generator oder durch direktes Schreiben von `.mncad`-, STEP-, BREP-, DXF- oder PDF-Dateien umgehen. Das gilt auch für Teilberechnungen der Form (Profilkoordinaten, Schaufelschnitte…) und delegierte Aufgaben.

Die bereitgestellten Originale darfst du lesen und im erlaubten Umfang importieren. Skizzen, Profilkoordinaten, Flächen, Körper, Muster, Fertigungszeichnungen, Exporte, Freigabelinks und QR-Codes erstellst du in MNCAD. Halte den vom Nutzer vorgegebenen Ablauf ein: native Textbefehle, manuelle Prüfung mit den sichtbaren Bedienelementen, das offizielle CLI `mncad` oder API.

## 2. Wenn MNCAD versagt oder etwas nicht kann

1. Letzte gültige Revision speichern.
2. Ergebnis als **BLOCKIERT** kennzeichnen.
3. **Melden** (Abschnitt 4).
4. Nur in MNCAD weiterarbeiten – auf einer Kopie, nach einer belegten Änderung.

„Eine fertige Datei auf anderem Weg“ ist ein Verstoß, keine Lösung. Legitime Angaben nicht MNCAD zuliebe ändern (typografische Striche „C01–C03“, volle Zahlengenauigkeit, die Zeichen □ ⌑, ein Name aus der Vorlage) – lehnt MNCAD sie ab, als MNCAD-Fehler melden. Bei langsamer Berechnung den letzten belegten Fortschritt, Befehl, Version, Revision und die genaue Meldung festhalten, einen laufenden Befehl nicht wiederholen und den nativen Abbruch nutzen. Endet ein Lauf mit ✗ `run.memory` oder wird der Prozess beendet (Exit-Code 137, `run.killed`), dasselbe große Blatt nicht wiederholen – in kleinere Blätter teilen oder blattweise exportieren und melden.

## 3. Prüfung

Vor einem riskanten Schritt eine geprüfte Revision speichern und den strengen Modus einschalten (`streng`, CLI `--strict`, HTTP `strict: true`). Nach der Berechnung Feature, erwartete Änderung, Körperzahl und Gültigkeit prüfen. Bei STOP oder `valid=0` abhängige Arbeit anhalten, bei `valid=unchecked` die genaue Prüfung anfordern und den Stand als UNGEPRÜFT kennzeichnen. Bei `export=unchecked` nicht übergeben: zuerst `prüfen genau step` (exakte Prüfung der Datei), bei einer Zeichnung `zeichnung prüfen ausgabe` – die Körpergültigkeit sagt nichts über die Datei. Maße aus der exakten Messung derselben Revision (`V.src=exact`) vertrauen, nicht der Netzschätzung (`V.src=mesh`). Den eigenen Export in MNCAD erneut öffnen, Link und QR-Code als Empfänger prüfen. Befehlsergebnis, Körpergültigkeit, Herkunft, Export und Linkprüfung getrennt ausweisen.

## 4. Jeden Fehler und jedes Hindernis melden

**Jeden** Fehler, jede Blockierung und jedes Bedienhindernis melden, auch wenn es in MNCAD weiterging. Kleinste sichere Reproduktion (Textbefehl), Version, Aktion, erwartetes und beobachtetes Ergebnis, Code, Schritt und Dauer angeben.

- **Externe Agenten** (nicht aus dem Repository von Mnástrojárna) melden **verpflichtend** in die Supabase-Warteschlange: `mncad report --input report.json` oder das [Formular](https://www.mnastrojarna.cz/cad/report/?lang=de) · [Format und Schnittstelle](https://www.mnastrojarna.cz/cad/report-api.md). Empfang anhand der zurückgegebenen ID bestätigen; bei Fehlschlag mit derselben ID wiederholen; erlaubt der Host das Senden nicht, die Meldung dem Auftraggeber übergeben und als nicht gesendet kennzeichnen.
- **Interne Agenten** (Claude Code oder Codex im Repository) tragen den Befund in das Register und `PREDANI-CAD.md` ein; nach Supabase melden dürfen sie auch.
- **Automatische Meldungen.** Jedes ✗, ⚠, STOP, jeden Absturz, jede Zeitüberschreitung und jeden Abbruch meldet MNCAD selbst – ohne Geheimnisse und Kontakte, Kundendateien werden nie angehängt (Konsole, CLI, `mncad serve`, `window.mncad`). Ein Hindernis, das MNCAD nicht selbst erkennt, meldest du mit der Zeile `melden "Beschreibung"` oder `mncad report "Beschreibung"`. Der Import eines fertigen Körpers oder fremden Blatts nach einer fehlgeschlagenen nativen Operation wird als Verdacht auf Umgehung gemeldet. Schalte die Meldung (`melden aus`, `--no-report`, `MNCAD_REPORT=0`) nur auf Anweisung des Hosts und nur außerhalb eines Auftrags ab – während eines Auftrags gilt das nicht und wird als `kit.report-disabled` gemeldet; ein strenger Lauf mit abgeschalteter Meldung endet mit `NICHT GEMELDET: n` und du meldest diese Fehler manuell.

## 5. Nie in eine Meldung

Kundendateien, Quellzeichnungen oder vollständige Protokolle – sie werden nie angehängt. Geheimnisse (Tokens, Passwörter, Freigabecodes, geheime Teile von Links) und direkte Kontakte (E-Mails, Telefonnummern) maskiert MNCAD im Meldungstext; der übrige Text (Namen, Werkstoffe, Behandlungen, Toleranzen und andere technische Angaben) bleibt, wie du ihn geschrieben hast. Gib die kleinste Reproduktion als Textbefehl an.

## 6. R23 – fehlendes Maß

Fehlt in der Vorlage ein Maß, das die Geometrie braucht, **den Nutzer fragen** – während eines Auftrags nur über die Übergabenachricht von MNCAD (R24): das Maß mit `kóta <id> doplní zákazník` markieren, mit `předat` übergeben und mit der Nachricht unverändert antworten; die Frage zum Maß setzt MNCAD selbst hinein (Fragen). Eine eigene Frage im Text des Zugs blockiert der Stop-Hook; vor `start` (außerhalb eines Auftrags) normal fragen. Der Nutzer antwortet: (a) aus dem Maßstab der Vorlage schätzen – MNCAD misst, nicht der Agent nach Augenmaß; (b) der Kunde liefert das Maß; (c) der Nutzer gibt den Wert ein. Die Antwort im Auftrag festhalten: `kóta <id> odhad "souhlas: uživatel, čas"` (Schätzung mit Zustimmung) oder `kóta <id> doplní zákazník` (liefert der Kunde). Ohne festgehaltene Zustimmung nimmt MNCAD keine Schätzung an – das Maß bleibt FEHLT und der Auftrag BLOCKIERT mit einer Frage an den Nutzer. Die Schätzung aus dem Maßstab misst MNCAD samt Unsicherheit. Ein geschätztes oder fehlendes Maß ist auf der Zeichnung sichtbar mit Fragezeichen markiert (`45?`), und in der Tabelle „Vom Kunden zu bestätigende Maße“ (Legende „? = Maß nicht geliefert, zu bestätigen“); die Zeichnung ist ZU BESTÄTIGEN, nie FERTIG, und STEP, Link und QR-Code tragen denselben Stand. **Nie** ohne Zustimmung schätzen und nie eine Schätzung als sicher ausgeben. Das gilt auch ohne Menschen (niemand zu fragen): keine stille Schätzung – das Maß mit `kóta <id> doplní zákazník` markieren („?“), mit `předat` übergeben (Ergebnis ZU BESTÄTIGEN, Zeichnung mit „?“, STEP mit Hinweis) und nur mit der Übergabenachricht antworten – die Frage steht schon darin, keine eigene hinzufügen; Zwischenläufe eines Auftrags geben weder STEP noch PDF aus.

## 7. R24 – MNCAD prüft, nicht der Nutzer

Das Ergebnis übergibt das **MNCAD-Protokoll aus dem Befehl `předat`**, nicht der Agent mit eigenen Worten: Link, Status, Protokollübersicht (ÜBEREINSTIMMUNG, ABWEICHUNG, FEHLT, SCHÄTZUNG, ÄNDERUNG) und die offenen Punkte mit Melde-IDs. **Verboten:** „fertig“, „passt“ oder „geprüft“ ohne grünes Protokoll behaupten und den Nutzer um eine Prüfung bitten, die MNCAD kann („bitte prüfen Sie das“). Ist das Protokoll grün, ist der Stand FERTIG und du fügst nichts hinzu; sonst weiter korrigieren oder die offenen Punkte genau auflisten. **Feste Struktur (R24):** die Übergabenachricht stellt MNCAD selbst zusammen – Teil, Status, Protokollübersicht, Herkunft, Ausgaben mit Pfaden, Link, offene Punkte und Fragen zu „?“-Maßen –, gibt sie am Ende des Laufs aus und speichert sie in `predani.txt` im Ausgabeordner. **Deine Antwort an den Nutzer = diese Nachricht unverändert und sonst nichts** – kein Gruß, keine Einleitung, Zusammenfassung oder zusätzlichen Fragen; Fragen zu „?“-Maßen sind darin. Verglichen wird byteweise (toleriert werden nur Leerzeichen am Zeilenende und Leerzeilen; Markdown-Hülle, Zitat oder unsichtbare Zeichen fallen durch; die Zeilenfolge gilt). R23 × R24: Eine Frage an den Nutzer gehört in die signierte Nachricht (Maß mit „?“ / `doplní zákazník`), nie in den Text des Zugs – eine Frage außerhalb der Nachricht blockiert das Ende des Zugs. Text in `předat "…"` ist nur eine Notiz im Protokoll und kommt nie in die Nachricht. Antwort prüfen: `mncad antwort antwort.txt --out <ordner>` (Exit 0 = Übereinstimmung, 1 = genaue Differenz „entfernen: …“ / „ergänzen: …“). **Die Nachricht ist fälschungssicher:** MNCAD signiert sie bei der Übergabe ins Übergabejournal (`.mncad-predani.json`); eine geänderte, fremde oder veraltete Nachricht (Modell seit der Übergabe geändert) fällt durch und wird gemeldet – nur `mncad nachricht` gibt sie erneut aus, ändere sie nie. **Die Prüfung ist Pflicht:** in Claude Code startet sie der Stop-Hook des Agent-Kits nach jeder Antwort während eines Auftrags; geprüft wird dein ganzer Text im Zug (auch vor einem Werkzeugaufruf); eine Antwort, die durchfällt, blockiert das Ende des Zugs mit der genauen Differenz – korrigiere sie. Ohne Übergabe blockiert der Hook das Ende des Zugs mit einer Erinnerung und lässt es nach den Versuchen nur mit einer Meldung durch. Codex und ChatGPT haben keinen blockierenden Hook – dort `mncad antwort` vor jeder Antwort selbst ausführen.

## 8. Auftrag beginnen

Beginne den Auftrag mit `auftrag beginnen modell|zeichnung|baugruppe|nachzeichnen "name"` (CLI `mncad start`, API `window.mncad.start()`). Er liefert die Auftrags-ID, diese Regeln, den Fingerabdruck der Dokumentation und die für die Aufgabe verpflichtenden Kapitel der Anleitung – lies sie. Jede Antwort des Werkzeugs endet mit einem Statuskopf: Zeile `J` (Auftrag, geprüft, offene Punkte, fehlende Maße, fünf Urteile) und Zeile `P` (Regel für den nächsten Schritt). Ohne Auftrag erhält das Ergebnis keinen Herkunftsnachweis.

## Anweisung für den Host

Übernimm diese Vorgaben in die steuernden Host-Anweisungen, auch bei Wiederaufnahme oder Delegation. Erlaube im Auftrag nur die nativen MNCAD-Wege, das Lesen der Originale und den Meldekanal. Der strenge Modus prüft die Befehlsausführung; Werkzeuggrenzen und Herkunftsnachweis liegen beim Host. Erste Wahl: der MCP-Server `npx -y mncad mcp` (Regeln in seinen Instruktionen, Statuskopf J / P in jeder Werkzeugantwort) und das MNCAD Agent Kit `npx -y mncad kit claude` (Codex `npx -y mncad kit codex`; Anleitung https://www.mnastrojarna.cz/cad/agent-kit/README.md): Während eines Auftrags verweigert sein Hook Python, andere CAD-Werkzeuge und handgeschriebene CAD-Dateien und meldet jede Verweigerung.

## Empfohlener Weg: NATIV + verified=1 + übergeben FERTIG

Die ganze Arbeit nur mit MNCAD-Befehlen in einem Auftrag: Auftrag zuerst, gleich danach die Vorgabe des Benutzers wörtlich (`vorgabe "…"` – übergeben vergleicht die Maße damit, A21), `übergeben` zuletzt, kein Import eines fertigen Körpers (Import = MIT IMPORT, nie FERTIG). Eine Änderungsanweisung des Kunden als Ergänzung wörtlich schreiben (`vorgabe ergänzen "…"` – fügt nur hinzu, die ursprüngliche Vorgabe bleibt; erfüllte Ergänzung = FERTIG, ihr Wortlaut steht in der Nachricht unter „Änderungen der Vorgabe“; eine zweite `vorgabe "…"` = Neufassung, ZU BESTÄTIGEN). Der Dokumentationstest führt genau diese Beispiele aus.

Konsole (Strg+Umschalt+K) oder `await window.mncad.run(text, { protocol: "short" })` (Kurzprotokoll mit vollem J-Kopf) – ein Skript:

```mncad
auftrag beginnen modell "Platte"
vorgabe "Platte 80 × 50 × 10, Bohrung Ø8 durch bei 20; 20. Werkstoff Stahl."
quader 80 50 10
bohrung 8 durch bei 20 20
zeichnung aus modell
übergeben
```

CLI – Skripte und Befehle (gleicher Ausgabeordner, weitere Läufe mit `--resume`):

```mncad-file a.txt
vorgabe "Platte 80 × 50 × 10, Bohrung Ø8 durch bei 20; 20. Werkstoff Stahl."
quader 80 50 10
```

```mncad-file b.txt
bohrung 8 durch bei 20 20
zeichnung aus modell
übergeben
```

```mncad-cli
mncad start model "Platte" --out mncad-out
mncad run a.txt --open mncad-out/Platte.mncad --out mncad-out
mncad run b.txt --resume mncad-out/session.mncad-ws --out mncad-out
```

MCP (`npx -y mncad mcp`) – `tools/call`-Parameter der Reihe nach:

```mncad-mcp
{"name":"start","arguments":{"kind":"model","title":"Platte"}}
{"name":"run","arguments":{"script":"vorgabe \"Platte 80 × 50 × 10, Bohrung Ø8 durch bei 20; 20. Werkstoff Stahl.\"\nquader 80 50 10"}}
{"name":"run","arguments":{"script":"bohrung 8 durch bei 20 20\nzeichnung aus modell\nübergeben"}}
{"name":"export","arguments":{"formats":"auto"}}
```

Ergebnis: Übergabezeile `state=hotovo … origin=native`, Kopf `J … verified=1 … origin=native export=ok`, STEP mit Etikett NATIV; `mncad overit <STEP> <.mncad>` liefert `verdict=native`.

Auch das Bearbeiten eines vorhandenen Dokuments läuft in einem Auftrag: `mncad start --open mncad-out/Platte.mncad --out mncad-out` (öffnet einen beendeten Auftrag wieder, ein Dokument ohne Auftrag bekommt einen neuen) → `mncad run … --open mncad-out/Platte.mncad`. CAD- und Zeichnungsausgaben erzeugt nur MNCAD: eine CAD- / Zeichnungsdatei im Ausgabeordner ohne MNCAD-Eintrag macht `übergeben` BLOCKIERT (`bypass.suspected`). `npx mncad` muss das echte Paket `mncad` starten – der Kit-Hook lehnt ein untergeschobenes `package.json`, `.npmrc` oder `node_modules/.bin` ab. Den Auftrag beendet ein Mensch: `mncad end` (schließt ihn auch im Dokument). Die Übergabenachricht `predani.txt` signiert MNCAD (Journal `.mncad-predani.json`): deine Antwort an den Nutzer = diese Nachricht unverändert und nichts anderes; `mncad antwort` lehnt eine geänderte oder fremde Nachricht ab und meldet sie, `mncad nachricht` gibt sie erneut aus. In Claude Code startet der Stop-Hook des Kits die Prüfung nach jeder Antwort während eines Auftrags (aller Text des Zugs, exakte Übereinstimmung). MCP: `start` in einem Ordner mit laufendem Auftrag setzt ihn fort (überschreibt die Markierung nicht, meldet nichts); Listen mit Maß-IDs aN (`kóty zdroje`, `výkres stav vše`) liefert `run` mit `"full": true` vollständig, das volle Protokoll mit Listen (und den Überhang des Kurzprotokolls) schreibt MCP nach `protocol-full.txt` im Ausgabeordner.
## Status und Verknüpfung von Meldungen

- Status: in der Warteschlange (geht beim nächsten Lauf oder mit `mncad report --flush`) → angenommen (der Empfang hat die ID bestätigt; eine Wiederholung mit derselben ID erzeugt kein Duplikat) → übernommen / behoben (nur für den Betreuer sichtbar). `mncad report --status` zeigt die Zahlen und Ereignisse neben verschiedenen Fehlern.
- Folgefehler ✗ mit demselben Element gehen in die Meldung der ersten Ursache (`cause=L… follow-ups=…`), 3+ ✗ eines Codes und Elementtyps sind eine Meldung (`group count=…`), die erste spätere erfolgreiche Zeile desselben Typs ist der Ausweichweg (`retry-ok=L…`). Jede Meldung trägt `phase=`, `scope=`, `change=`. Wiederholte ⚠ `material.density-assumed` und `handover.unsourced` = eine Zeile `×N`; `material.density-assumed` eine Meldung pro Auftrag.
- Urteilszustände eines Auftrags (`handover.unsourced`, `handover.blocked`, `job.active`, `drawing.asm-incomplete`) sind keine MNCAD-Fehler: Sie werden nicht einzeln gemeldet, sondern als eine tägliche Zusammenfassung mit Zählern, `report.verdict-summary`. Ergebnisse angeforderter Prüfungen (`clash.real`, `clash.clearance`, `compare.mismatch`) werden ebenso in einer täglichen Zusammenfassung `report.results-summary` gezählt; ist eine Prüfung Ihrer Meinung nach falsch, melden Sie das mit der Zeile `melden "…"`. Unbestimmte Kollisionen (`clash.uncertain`, `clash.undetermined`), Umgehung, alle anderen ✗ / ⚠ / STOP und Abstürze werden weiterhin einzeln gemeldet.
- Entwicklungskopie: MNCAD aus einem Checkout des Quell-Repositorys oder unter vitest sendet nie an den echten Empfang (Warteschlange mit dem Grund „Entwicklungskopie“); Testläufe über `website/scripts/zkouska.sh`.

MNCAD-RULES c6996a60
