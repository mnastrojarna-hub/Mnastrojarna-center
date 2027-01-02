# MCAD für KI-Agenten: von der Aufgabe zur Zeichnung in einem Aufruf

Mnástrojárna CAD baut aus der Aufgabe das 3D-Modell, erstellt die Fertigungszeichnung, prüft sie gegen die Aufgabe und speichert STEP, PDF, DXF, .mcad und ein Protokoll. Maße in mm.
[Česky](https://www.mnastrojarna.cz/cad/agent.md) · [English](https://www.mnastrojarna.cz/cad/agent.en.md)

## 1. Du hast eine Kommandozeile (Node.js 22 oder neuer)

```sh
npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad paket "Platte 120 × 80 × 15, 4× Bohrung Ø9 durchgehend 12 mm von den Kanten, Mittelbohrung Ø30 H7. Werkstoff S235, Fase 1 mm." --lang de
```

Den Wortlaut des Nutzers verwenden. Ein Satz reicht für Platte, Scheibe und Flansch, abgesetzte Welle, Rohr und Blechwinkel. Was nicht lesbar ist, wird samt dem teilweise gelesenen Teil genannt (`needs_input`); ergänzen und als JSON senden:

```sh
npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad paket --lang de --input - <<'JSON'
{"brief":"Platte 120 × 80 × 15, 4× Bohrung Ø9 durchgehend 12 mm von den Kanten, Mittelbohrung Ø30 H7. Werkstoff S235, Fase 1 mm.","part":{"shape":"plate","length":120,"width":80,"thickness":15,"holes":[{"diameter":9,"positions":[[12,12],[108,12],[12,68],[108,68]]},{"diameter":30,"positions":[[60,40]]}],"chamfer":1,"material":"S235","tolerances":[{"diameter":30,"fit":"H7"}]}}
JSON
```

Baugruppe: Feld `parts` (Teile mit `name` und Lage `at`). Andere Formen: Feld `script` mit MCAD-Textbefehlen (https://www.mnastrojarna.cz/cad/tahak.de.md). `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad help --lang de` listet die Felder.

## 2. Du sprichst MCP

Der lokale Server `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad mcp --lang de` rechnet auf dem Computer des Nutzers. Der entfernte Server `https://www.mnastrojarna.cz/mcp` braucht keine Installation, rechnet aber auch nicht: er liefert Skript und Link, das Modell berechnet MCAD im Browser nach dem Öffnen des Links. Die Namen sind überall gleich:

`export_manufacturing_package` ganze Aufgabe · `create_3d_cad_model` · `create_manufacturing_drawing` · `create_assembly` · `inspect_step_file` (nur lokal) · `check_interferences` · `simulate_mechanism` · `repair_drawing`

Berechnungen und Normteile auf dem entfernten Server (Befehlszeilen in `commands`; lokal `run`): `analyze_strength_and_heat` · `simulate_flow` · `simulate_hydraulics_pneumatics` · `calculate_belt_drive` · `simulate_circuit` · `simulate_control_system` · `analyze_rotating_machine` · `simulate_aircraft` · `check_3d_print` · `insert_standard_part`

## 3. Du hast nur HTTP

```sh
curl -s https://www.mnastrojarna.cz/mcp -H "content-type: application/json" -H "accept: application/json" -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"export_manufacturing_package","arguments":{"brief":"Platte 120 × 80 × 15, 4× Bohrung Ø9 durchgehend 12 mm von den Kanten, Mittelbohrung Ø30 H7. Werkstoff S235, Fase 1 mm.","lang":"de"}}}'
```

Die Antwort enthält `structuredContent.url`. Den Link an den Nutzer senden; nach dem Öffnen liefert das Werkzeug `stav` mit dem Wert `code` das Ergebnis.

## 4. Beispiel: Eingabe → Modell → Zeichnung → Protokoll

Eingabe ist der Befehl aus Schritt 1. Es entsteht der Ordner `mcad-out/platte`:

| Datei | Inhalt |
| --- | --- |
| `Platte.step`, `Platte.mcad` | Modell 120 × 80 × 15 mit vier Bohrungen Ø9 (Abstand 96 × 56), Bohrung Ø30 und Fase 1 × 45° |
| Zeichnung `.pdf` und `.dxf` | Blatt A4 im Maßstab 1:1: Ansicht, Schnitt A–A, Maße, Ø30 H7 mit Abmaßen +0,021 / 0, Schriftfeld |
| `predani.txt` | Protokoll: Status, Herkunft, Dateien, offene Punkte |
| `balik.json` | dasselbe für Programme: `status`, `files` mit SHA-256, `repairs`, `open`, `assumed` |

## 5. Was das Ergebnis bedeutet

| Status | Code | Was zu tun ist |
| --- | --- | --- |
| `done` | 0 | Dateien und `predani.txt` übergeben |
| `needs_confirmation` | 2 | die Dateien sind da, aber ein Mensch muss die genannten Punkte bestätigen |
| `blocked` | 1 | nicht übergeben; jeder Punkt hat Stelle und Befehl: `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad repair_drawing "<Befehl>" --dir <Ordner>` |
| `needs_input` | 1 | nichts wurde gebaut; nach der fehlenden Angabe fragen und erneut aufrufen |
| `running` | 7 | rechnet noch, nicht fertig; mit dem Werkzeug `stav` und der Aufgabennummer fragen (CLI `mcad stand U-…`), nicht erneut senden |

MCAD korrigiert Tippfehler im Befehl, fehlende Maße und die Blattanordnung selbst. Maß, Form, Werkstoff oder Toleranz ändert es nie selbst. Annahmen stehen in `assumed`; dem Nutzer mitteilen. Bei fremdem STEP sind Toleranzen und Werkstoff unbekannt, der Status ist daher nie `done`. Vor der Fertigung prüft ein Mensch die Zeichnung.

## 6. Projektregel

Für Codex in `AGENTS.md`, für Claude Code in `CLAUDE.md` einfügen:

```md
<!-- MCAD:BEGIN -->
## CAD in diesem Projekt: MCAD
- Teil, Baugruppe, Zeichnung, STEP, PDF oder DXF: `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad paket "<Wortlaut des Nutzers>" --lang de` oder MCP-Server `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad mcp`, Werkzeug `export_manufacturing_package`.
- Code 0 = fertig, 2 = ein Mensch muss die genannten Punkte bestätigen, 1 = Angabe fehlt oder Lauf blockiert. Fehlende Maße nicht erfinden, sondern fragen.
- Dem Nutzer `predani.txt` aus dem Paketordner unverändert geben.
- Ablauf und Grenzen: https://www.mnastrojarna.cz/cad/agent.de.md
<!-- MCAD:END -->
```

Vollständige Einrichtung mit MCP-Server: `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit install codex` oder `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit install claude`.
