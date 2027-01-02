/**
 * Krátká stránka pro agenty bez pluginu (vlna 28, AG28-05): /cad/agent.md, .en.md, .de.md. Jediný zdroj; soubory píše
 * scripts/cad-docs-text.mjs, příklady hlídá agent-page.test.ts. Bez importů (čte ji i holý Node).
 *
 * Text je pro agenta i pro člověka tentýž – jen postup, meze a ukázka; žádné srovnání s jinými programy a žádné ceny.
 */
export type PageLang = "cs" | "en" | "de";
export const PAGE_FILE: Record<PageLang, string> = { cs: "agent.md", en: "agent.en.md", de: "agent.de.md" };
export const PAGE_BRIEF: Record<PageLang, string> = {
  cs: "Deska 120 × 80 × 15, 4× díra Ø9 skrz 12 mm od okrajů, středová díra Ø30 H7. Materiál S235, sražení hran 1 mm.",
  en: "Plate 120 × 80 × 15, 4× hole Ø9 through 12 mm from the edges, centre hole Ø30 H7. Material S235, chamfer 1 mm.",
  de: "Platte 120 × 80 × 15, 4× Bohrung Ø9 durchgehend 12 mm von den Kanten, Mittelbohrung Ø30 H7. Werkstoff S235, Fase 1 mm.",
};
/** totéž jako struktura – pro tvar, který se z věty nepřečte */
export const PAGE_PART = { shape: "plate", length: 120, width: 80, thickness: 15, holes: [{ diameter: 9, positions: [[12, 12], [108, 12], [12, 68], [108, 68]] }, { diameter: 30, positions: [[60, 40]] }], chamfer: 1, material: "S235", tolerances: [{ diameter: 30, fit: "H7" }] };

const json = (l: PageLang) => JSON.stringify({ brief: PAGE_BRIEF[l], part: PAGE_PART });
const curl = (l: PageLang) => JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "export_manufacturing_package", arguments: { brief: PAGE_BRIEF[l], lang: l } } });
const FLAG: Record<PageLang, string> = { cs: "", en: " --lang en", de: " --lang de" };
const BEGIN = "<!-- MCAD:BEGIN -->";
const END = "<!-- MCAD:END -->";

export const PROJECT_RULE: Record<PageLang, string> = {
  cs: `${BEGIN}
## CAD v tomto projektu: MCAD
- Díl, sestava, výkres, STEP, PDF nebo DXF: \`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad balik "<zadání uživatele doslova>"\`, nebo MCP server \`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad mcp\`, nástroj \`export_manufacturing_package\`.
- Kód 0 = hotovo, 2 = člověk musí potvrdit vypsané body, 1 = chybí údaj nebo je běh blokovaný. Chybějící rozměr si nevymýšlej, zeptej se.
- Uživateli předej \`predani.txt\` ze složky balíku beze změny.
- Postup a meze: https://www.mnastrojarna.cz/cad/agent.md
${END}`,
  en: `${BEGIN}
## CAD in this project: MCAD
- Part, assembly, drawing, STEP, PDF or DXF: \`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad package "<the user's wording, verbatim>" --lang en\`, or the MCP server \`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad mcp\`, tool \`export_manufacturing_package\`.
- Code 0 = done, 2 = a person must confirm the listed points, 1 = data missing or run blocked. Do not invent a missing dimension, ask.
- Give the user \`predani.txt\` from the package folder unchanged.
- Procedure and limits: https://www.mnastrojarna.cz/cad/agent.en.md
${END}`,
  de: `${BEGIN}
## CAD in diesem Projekt: MCAD
- Teil, Baugruppe, Zeichnung, STEP, PDF oder DXF: \`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad paket "<Wortlaut des Nutzers>" --lang de\` oder MCP-Server \`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad mcp\`, Werkzeug \`export_manufacturing_package\`.
- Code 0 = fertig, 2 = ein Mensch muss die genannten Punkte bestätigen, 1 = Angabe fehlt oder Lauf blockiert. Fehlende Maße nicht erfinden, sondern fragen.
- Dem Nutzer \`predani.txt\` aus dem Paketordner unverändert geben.
- Ablauf und Grenzen: https://www.mnastrojarna.cz/cad/agent.de.md
${END}`,
};

export const AGENT_PAGE: Record<PageLang, string> = {
  cs: `# MCAD pro AI agenty: ze zadání k výkresu jedním voláním

Mnástrojárna CAD ze zadání postaví 3D model, udělá výrobní výkres, zkontroluje ho proti zadání a uloží STEP, PDF, DXF, .mcad a protokol. Rozměry jsou v mm.
[English](https://www.mnastrojarna.cz/cad/agent.en.md) · [Deutsch](https://www.mnastrojarna.cz/cad/agent.de.md)

## 1. Máš příkazovou řádku (Node.js 22 nebo novější)

\`\`\`sh
npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad balik "${PAGE_BRIEF.cs}"
\`\`\`

Zadání piš slovy uživatele. Z věty se přečte deska, kotouč a příruba, osazený hřídel, trubka a plechový úhelník. Co se nepřečte, to příkaz vypíše (\`needs_input\`) i s rozečteným dílem; doplň ho a pošli jako JSON:

\`\`\`sh
npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad balik --input - <<'JSON'
${json("cs")}
JSON
\`\`\`

Sestava: pole \`parts\` (díly s \`name\` a polohou \`at\`). Jiný tvar: pole \`script\` s textovými příkazy MCADu (https://www.mnastrojarna.cz/cad/tahak.md). Pole nástroje vypíše \`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad help\`.

## 2. Umíš MCP

Místní server \`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad mcp\` počítá na počítači uživatele. Vzdálený server \`https://www.mnastrojarna.cz/mcp\` nic neinstaluje, ale ani nepočítá: vrátí skript a odkaz, model spočítá MCAD v prohlížeči po otevření odkazu. Názvy jsou všude stejné:

${"`export_manufacturing_package`"} celý úkol · ${"`create_3d_cad_model`"} · ${"`create_manufacturing_drawing`"} · ${"`create_assembly`"} · ${"`inspect_step_file`"} (jen místně) · ${"`check_interferences`"} · ${"`simulate_mechanism`"} · ${"`repair_drawing`"}

Výpočty a normálie přes vzdálený server (řádky příkazů v poli \`commands\`, místně nástroj \`run\`): ${"`analyze_strength_and_heat`"} · ${"`simulate_flow`"} · ${"`simulate_hydraulics_pneumatics`"} · ${"`calculate_belt_drive`"} · ${"`simulate_circuit`"} · ${"`simulate_control_system`"} · ${"`analyze_rotating_machine`"} · ${"`simulate_aircraft`"} · ${"`check_3d_print`"} · ${"`insert_standard_part`"}

## 3. Máš jen HTTP

\`\`\`sh
curl -s https://www.mnastrojarna.cz/mcp -H "content-type: application/json" -H "accept: application/json" -d '${curl("cs")}'
\`\`\`

Odpověď nese \`structuredContent.url\`. Pošli odkaz uživateli; výsledek po otevření vrátí nástroj \`stav\` s hodnotou \`code\`.

## 4. Ukázka: vstup → model → výkres → protokol

Vstup je příkaz z bodu 1. Vznikne složka \`mcad-out/deska\`:

| Soubor | Co v něm je |
| --- | --- |
| \`Deska.step\`, \`Deska.mcad\` | model 120 × 80 × 15 se čtyřmi dírami Ø9 (rozteč 96 × 56), dírou Ø30 a sražením 1 × 45° |
| \`Deska výkres.pdf\`, \`Deska výkres.dxf\` | list A4 v měřítku 1:1: pohled, řez A–A, kóty, Ø30 H7 s úchylkami +0,021 / 0, razítko |
| \`predani.txt\` | protokol: stav, původ, soubory, otevřené body |
| \`balik.json\` | totéž pro program: \`status\`, \`files\` se SHA-256, \`repairs\`, \`open\`, \`assumed\` |

## 5. Co znamená výsledek

| Stav | Kód | Co uděláš |
| --- | --- | --- |
| \`done\` | 0 | předej soubory a \`predani.txt\` |
| \`needs_confirmation\` | 2 | soubory jsou, ale vypsané body musí potvrdit člověk |
| \`blocked\` | 1 | nepředávej; u bodu je místo a příkaz: \`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad repair_drawing "<příkaz>" --dir <složka>\` |
| \`needs_input\` | 1 | nic se nestavělo; zeptej se na chybějící údaj a zavolej znovu |
| \`running\` | 7 | ještě se počítá, není hotovo; zeptej se nástrojem \`stav\` s číslem úlohy (CLI \`mcad stav U-…\`), zadání neposílej znovu |

MCAD sám opraví překlep příkazu, chybějící kóty a uspořádání listu. Rozměr, tvar, materiál ani toleranci sám nemění. Předpoklady vypíše v \`assumed\`, řekni je uživateli. U cizího STEPu tolerance a materiál nezná, proto stav nikdy není \`done\`. Před výrobou výkres zkontroluje člověk.

## 6. Pravidlo do projektu

Pro Codex vlož do \`AGENTS.md\`, pro Claude Code do \`CLAUDE.md\`:

\`\`\`md
${PROJECT_RULE.cs}
\`\`\`

Plné nastavení včetně MCP serveru: \`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit install codex\` nebo \`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit install claude\`.
`,
  en: `# MCAD for AI agents: from a brief to a drawing in one call

Mnástrojárna CAD builds the 3D model from a brief, makes the manufacturing drawing, checks it against the brief and saves STEP, PDF, DXF, .mcad and a report. Dimensions are in mm.
[Česky](https://www.mnastrojarna.cz/cad/agent.md) · [Deutsch](https://www.mnastrojarna.cz/cad/agent.de.md)

## 1. You have a command line (Node.js 22 or newer)

\`\`\`sh
npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad package "${PAGE_BRIEF.en}"${FLAG.en}
\`\`\`

Use the user's own words. A sentence is enough for a plate, disc and flange, stepped shaft, tube and sheet-metal angle. Whatever cannot be read is listed (\`needs_input\`) together with the partly read part; complete it and send it as JSON:

\`\`\`sh
npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad package${FLAG.en} --input - <<'JSON'
${json("en")}
JSON
\`\`\`

Assembly: field \`parts\` (parts with \`name\` and placement \`at\`). Any other shape: field \`script\` with MCAD text commands (https://www.mnastrojarna.cz/cad/tahak.en.md). \`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad help --lang en\` lists the fields.

## 2. You speak MCP

The local server \`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad mcp --lang en\` computes on the user's computer. The remote server \`https://www.mnastrojarna.cz/mcp\` needs no installation, but it does not compute: it returns a script and a link, and MCAD computes the model in the browser when the link is opened. The names are the same everywhere:

${"`export_manufacturing_package`"} whole job · ${"`create_3d_cad_model`"} · ${"`create_manufacturing_drawing`"} · ${"`create_assembly`"} · ${"`inspect_step_file`"} (local only) · ${"`check_interferences`"} · ${"`simulate_mechanism`"} · ${"`repair_drawing`"}

Calculations and standard parts on the remote server (command lines in \`commands\`; locally use \`run\`): ${"`analyze_strength_and_heat`"} · ${"`simulate_flow`"} · ${"`simulate_hydraulics_pneumatics`"} · ${"`calculate_belt_drive`"} · ${"`simulate_circuit`"} · ${"`simulate_control_system`"} · ${"`analyze_rotating_machine`"} · ${"`simulate_aircraft`"} · ${"`check_3d_print`"} · ${"`insert_standard_part`"}

## 3. You only have HTTP

\`\`\`sh
curl -s https://www.mnastrojarna.cz/mcp -H "content-type: application/json" -H "accept: application/json" -d '${curl("en")}'
\`\`\`

The answer carries \`structuredContent.url\`. Send the link to the user; after it has been opened, the tool \`stav\` with the value \`code\` returns the result.

## 4. Example: input → model → drawing → report

The input is the command from step 1. It creates the folder \`mcad-out/plate\`:

| File | Content |
| --- | --- |
| \`Plate.step\`, \`Plate.mcad\` | model 120 × 80 × 15 with four holes Ø9 (pitch 96 × 56), a hole Ø30 and a 1 × 45° chamfer |
| drawing \`.pdf\` and \`.dxf\` | A4 sheet at 1:1: view, section A–A, dimensions, Ø30 H7 with deviations +0.021 / 0, title block |
| \`predani.txt\` | report: status, origin, files, open points |
| \`balik.json\` | the same for programs: \`status\`, \`files\` with SHA-256, \`repairs\`, \`open\`, \`assumed\` |

## 5. What the result means

| Status | Code | What you do |
| --- | --- | --- |
| \`done\` | 0 | hand over the files and \`predani.txt\` |
| \`needs_confirmation\` | 2 | the files exist, but a person must confirm the listed points |
| \`blocked\` | 1 | do not hand over; each point has a place and a command: \`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad repair_drawing "<command>" --dir <folder>\` |
| \`needs_input\` | 1 | nothing was built; ask for the missing data and call again |
| \`running\` | 7 | still computing, not finished; ask with the tool \`stav\` and the task number (CLI \`mcad status U-…\`), do not send the request again |

MCAD repairs a mistyped command, missing dimensions and the sheet layout by itself. It never changes a dimension, shape, material or tolerance by itself. Assumptions are listed in \`assumed\`; tell the user. For an imported STEP, tolerances and material are unknown, so the status is never \`done\`. A person checks the drawing before manufacturing.

## 6. Project rule

For Codex put this into \`AGENTS.md\`, for Claude Code into \`CLAUDE.md\`:

\`\`\`md
${PROJECT_RULE.en}
\`\`\`

Full setup including the MCP server: \`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit install codex\` or \`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit install claude\`.
`,
  de: `# MCAD für KI-Agenten: von der Aufgabe zur Zeichnung in einem Aufruf

Mnástrojárna CAD baut aus der Aufgabe das 3D-Modell, erstellt die Fertigungszeichnung, prüft sie gegen die Aufgabe und speichert STEP, PDF, DXF, .mcad und ein Protokoll. Maße in mm.
[Česky](https://www.mnastrojarna.cz/cad/agent.md) · [English](https://www.mnastrojarna.cz/cad/agent.en.md)

## 1. Du hast eine Kommandozeile (Node.js 22 oder neuer)

\`\`\`sh
npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad paket "${PAGE_BRIEF.de}"${FLAG.de}
\`\`\`

Den Wortlaut des Nutzers verwenden. Ein Satz reicht für Platte, Scheibe und Flansch, abgesetzte Welle, Rohr und Blechwinkel. Was nicht lesbar ist, wird samt dem teilweise gelesenen Teil genannt (\`needs_input\`); ergänzen und als JSON senden:

\`\`\`sh
npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad paket${FLAG.de} --input - <<'JSON'
${json("de")}
JSON
\`\`\`

Baugruppe: Feld \`parts\` (Teile mit \`name\` und Lage \`at\`). Andere Formen: Feld \`script\` mit MCAD-Textbefehlen (https://www.mnastrojarna.cz/cad/tahak.de.md). \`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad help --lang de\` listet die Felder.

## 2. Du sprichst MCP

Der lokale Server \`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad mcp --lang de\` rechnet auf dem Computer des Nutzers. Der entfernte Server \`https://www.mnastrojarna.cz/mcp\` braucht keine Installation, rechnet aber auch nicht: er liefert Skript und Link, das Modell berechnet MCAD im Browser nach dem Öffnen des Links. Die Namen sind überall gleich:

${"`export_manufacturing_package`"} ganze Aufgabe · ${"`create_3d_cad_model`"} · ${"`create_manufacturing_drawing`"} · ${"`create_assembly`"} · ${"`inspect_step_file`"} (nur lokal) · ${"`check_interferences`"} · ${"`simulate_mechanism`"} · ${"`repair_drawing`"}

Berechnungen und Normteile auf dem entfernten Server (Befehlszeilen in \`commands\`; lokal \`run\`): ${"`analyze_strength_and_heat`"} · ${"`simulate_flow`"} · ${"`simulate_hydraulics_pneumatics`"} · ${"`calculate_belt_drive`"} · ${"`simulate_circuit`"} · ${"`simulate_control_system`"} · ${"`analyze_rotating_machine`"} · ${"`simulate_aircraft`"} · ${"`check_3d_print`"} · ${"`insert_standard_part`"}

## 3. Du hast nur HTTP

\`\`\`sh
curl -s https://www.mnastrojarna.cz/mcp -H "content-type: application/json" -H "accept: application/json" -d '${curl("de")}'
\`\`\`

Die Antwort enthält \`structuredContent.url\`. Den Link an den Nutzer senden; nach dem Öffnen liefert das Werkzeug \`stav\` mit dem Wert \`code\` das Ergebnis.

## 4. Beispiel: Eingabe → Modell → Zeichnung → Protokoll

Eingabe ist der Befehl aus Schritt 1. Es entsteht der Ordner \`mcad-out/platte\`:

| Datei | Inhalt |
| --- | --- |
| \`Platte.step\`, \`Platte.mcad\` | Modell 120 × 80 × 15 mit vier Bohrungen Ø9 (Abstand 96 × 56), Bohrung Ø30 und Fase 1 × 45° |
| Zeichnung \`.pdf\` und \`.dxf\` | Blatt A4 im Maßstab 1:1: Ansicht, Schnitt A–A, Maße, Ø30 H7 mit Abmaßen +0,021 / 0, Schriftfeld |
| \`predani.txt\` | Protokoll: Status, Herkunft, Dateien, offene Punkte |
| \`balik.json\` | dasselbe für Programme: \`status\`, \`files\` mit SHA-256, \`repairs\`, \`open\`, \`assumed\` |

## 5. Was das Ergebnis bedeutet

| Status | Code | Was zu tun ist |
| --- | --- | --- |
| \`done\` | 0 | Dateien und \`predani.txt\` übergeben |
| \`needs_confirmation\` | 2 | die Dateien sind da, aber ein Mensch muss die genannten Punkte bestätigen |
| \`blocked\` | 1 | nicht übergeben; jeder Punkt hat Stelle und Befehl: \`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad repair_drawing "<Befehl>" --dir <Ordner>\` |
| \`needs_input\` | 1 | nichts wurde gebaut; nach der fehlenden Angabe fragen und erneut aufrufen |
| \`running\` | 7 | rechnet noch, nicht fertig; mit dem Werkzeug \`stav\` und der Aufgabennummer fragen (CLI \`mcad stand U-…\`), nicht erneut senden |

MCAD korrigiert Tippfehler im Befehl, fehlende Maße und die Blattanordnung selbst. Maß, Form, Werkstoff oder Toleranz ändert es nie selbst. Annahmen stehen in \`assumed\`; dem Nutzer mitteilen. Bei fremdem STEP sind Toleranzen und Werkstoff unbekannt, der Status ist daher nie \`done\`. Vor der Fertigung prüft ein Mensch die Zeichnung.

## 6. Projektregel

Für Codex in \`AGENTS.md\`, für Claude Code in \`CLAUDE.md\` einfügen:

\`\`\`md
${PROJECT_RULE.de}
\`\`\`

Vollständige Einrichtung mit MCP-Server: \`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit install codex\` oder \`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit install claude\`.
`,
};
