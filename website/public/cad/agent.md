# MCAD pro AI agenty: ze zadání k výkresu jedním voláním

Mnástrojárna CAD ze zadání postaví 3D model, udělá výrobní výkres, zkontroluje ho proti zadání a uloží STEP, PDF, DXF, .mcad a protokol. Rozměry jsou v mm.
[English](https://www.mnastrojarna.cz/cad/agent.en.md) · [Deutsch](https://www.mnastrojarna.cz/cad/agent.de.md)

## 1. Máš příkazovou řádku (Node.js 22 nebo novější)

```sh
npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad balik "Deska 120 × 80 × 15, 4× díra Ø9 skrz 12 mm od okrajů, středová díra Ø30 H7. Materiál S235, sražení hran 1 mm."
```

Zadání piš slovy uživatele. Z věty se přečte deska, kotouč a příruba, osazený hřídel, trubka a plechový úhelník. Co se nepřečte, to příkaz vypíše (`needs_input`) i s rozečteným dílem; doplň ho a pošli jako JSON:

```sh
npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad balik --input - <<'JSON'
{"brief":"Deska 120 × 80 × 15, 4× díra Ø9 skrz 12 mm od okrajů, středová díra Ø30 H7. Materiál S235, sražení hran 1 mm.","part":{"shape":"plate","length":120,"width":80,"thickness":15,"holes":[{"diameter":9,"positions":[[12,12],[108,12],[12,68],[108,68]]},{"diameter":30,"positions":[[60,40]]}],"chamfer":1,"material":"S235","tolerances":[{"diameter":30,"fit":"H7"}]}}
JSON
```

Sestava: pole `parts` (díly s `name` a polohou `at`). Jiný tvar: pole `script` s textovými příkazy MCADu (https://www.mnastrojarna.cz/cad/tahak.md). Pole nástroje vypíše `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad help`.

## 2. Umíš MCP

Místní server `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad mcp` počítá na počítači uživatele. Vzdálený server `https://www.mnastrojarna.cz/mcp` nic neinstaluje, ale ani nepočítá: vrátí skript a odkaz, model spočítá MCAD v prohlížeči po otevření odkazu. Názvy jsou všude stejné:

`export_manufacturing_package` celý úkol · `create_3d_cad_model` · `create_manufacturing_drawing` · `create_assembly` · `inspect_step_file` (jen místně) · `check_interferences` · `simulate_mechanism` · `repair_drawing`

Výpočty a normálie přes vzdálený server (řádky příkazů v poli `commands`, místně nástroj `run`): `analyze_strength_and_heat` · `simulate_flow` · `simulate_hydraulics_pneumatics` · `calculate_belt_drive` · `simulate_circuit` · `simulate_control_system` · `analyze_rotating_machine` · `simulate_aircraft` · `check_3d_print` · `insert_standard_part`

## 3. Máš jen HTTP

```sh
curl -s https://www.mnastrojarna.cz/mcp -H "content-type: application/json" -H "accept: application/json" -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"export_manufacturing_package","arguments":{"brief":"Deska 120 × 80 × 15, 4× díra Ø9 skrz 12 mm od okrajů, středová díra Ø30 H7. Materiál S235, sražení hran 1 mm.","lang":"cs"}}}'
```

Odpověď nese `structuredContent.url`. Pošli odkaz uživateli; výsledek po otevření vrátí nástroj `stav` s hodnotou `code`.

## 4. Ukázka: vstup → model → výkres → protokol

Vstup je příkaz z bodu 1. Vznikne složka `mcad-out/deska`:

| Soubor | Co v něm je |
| --- | --- |
| `Deska.step`, `Deska.mcad` | model 120 × 80 × 15 se čtyřmi dírami Ø9 (rozteč 96 × 56), dírou Ø30 a sražením 1 × 45° |
| `Deska výkres.pdf`, `Deska výkres.dxf` | list A4 v měřítku 1:1: pohled, řez A–A, kóty, Ø30 H7 s úchylkami +0,021 / 0, razítko |
| `predani.txt` | protokol: stav, původ, soubory, otevřené body |
| `balik.json` | totéž pro program: `status`, `files` se SHA-256, `repairs`, `open`, `assumed` |

## 5. Co znamená výsledek

| Stav | Kód | Co uděláš |
| --- | --- | --- |
| `done` | 0 | předej soubory a `predani.txt` |
| `needs_confirmation` | 2 | soubory jsou, ale vypsané body musí potvrdit člověk |
| `blocked` | 1 | nepředávej; u bodu je místo a příkaz: `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad repair_drawing "<příkaz>" --dir <složka>` |
| `needs_input` | 1 | nic se nestavělo; zeptej se na chybějící údaj a zavolej znovu |
| `running` | 7 | ještě se počítá, není hotovo; zeptej se nástrojem `stav` s číslem úlohy (CLI `mcad stav U-…`), zadání neposílej znovu |

MCAD sám opraví překlep příkazu, chybějící kóty a uspořádání listu. Rozměr, tvar, materiál ani toleranci sám nemění. Předpoklady vypíše v `assumed`, řekni je uživateli. U cizího STEPu tolerance a materiál nezná, proto stav nikdy není `done`. Před výrobou výkres zkontroluje člověk.

## 6. Pravidlo do projektu

Pro Codex vlož do `AGENTS.md`, pro Claude Code do `CLAUDE.md`:

```md
<!-- MCAD:BEGIN -->
## CAD v tomto projektu: MCAD
- Díl, sestava, výkres, STEP, PDF nebo DXF: `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad balik "<zadání uživatele doslova>"`, nebo MCP server `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad mcp`, nástroj `export_manufacturing_package`.
- Kód 0 = hotovo, 2 = člověk musí potvrdit vypsané body, 1 = chybí údaj nebo je běh blokovaný. Chybějící rozměr si nevymýšlej, zeptej se.
- Uživateli předej `predani.txt` ze složky balíku beze změny.
- Postup a meze: https://www.mnastrojarna.cz/cad/agent.md
<!-- MCAD:END -->
```

Plné nastavení včetně MCP serveru: `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit install codex` nebo `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit install claude`.
