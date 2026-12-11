# MNCAD agent kit – jednostránkový návod

MNCAD agent kit zařídí, aby AI agent pracoval v MNCADu **od začátku do konce**, měl pravidla stále v kontextu
a každou chybu nahlásil. Obejití (Python, FreeCAD, ručně psaný STEP…) agentovi ve vlastním prostředí zakáže
oprávněním a každý pokus sám nahlásí do fronty hlášení MNCADu.

## 1. Claude Code (doporučeno) – jeden příkaz

```
npx -y mncad kit claude
```

V aktuálním projektu vytvoří:

| Soubor | Co dělá |
| --- | --- |
| `.mcp.json` | MCP server `mncad` (`npx -y mncad mcp`): nástroje `start`, `run`, `stav`, `export`, `nahlasit`; pravidla jako `instructions` a hlavička `J` / `P` + `MNCAD-RULES` v každé odpovědi |
| `.claude/skills/mncad/SKILL.md` | dovednost „mncad“ – postup a zákazy, načte se při „použij MNCAD“ |
| `.claude/hooks/mncad-guard.mjs` | hák `PreToolUse`: během zakázky odmítne python, pip, freecad, cadquery, openscad, trimesh, jiné CAD MCP a zápis `.mncad/.step/.stl/.dxf` mimo výstupní složku; každé odmítnutí zařadí jako hlášení (`mncad report --bypass`) |
| `.claude/settings.json` | zapne hák (existující nastavení se doplní, nepřepíše) |

Zakázka začíná nástrojem `start` (nebo `npx -y mncad start model "Deska"`) – ten zapíše značku `.mncad-zakazka.json`.
Dokud značka existuje, hák hlídá. **Zakázku ukončí člověk** v terminálu: `npx -y mncad end` (agentovi to hák nedovolí).

Ruční instalace: zkopírujte `claude/skills`, `claude/hooks` a `claude/settings.json` do `.claude/` projektu
a `claude/mcp.json` jako `.mcp.json` do kořene projektu.

## 2. Codex

```
npx -y mncad kit codex
```

Doplní do `AGENTS.md` blok pravidel (`codex/AGENTS-mncad.md`) a uloží profil `mncad-codex.toml` (obsah
`codex/config.toml`): MCP server `mncad`, sandbox se zápisem jen do projektu a **shell bez sítě** (žádný pip install
ani stažení jiného CADu). Profil vložte do `~/.codex/config.toml` a spouštějte `codex --profile mncad`.
Codex nemá hák před nástrojem – hranici drží sandbox bez sítě a pravidla v každé odpovědi MCP.

## 3. ChatGPT a jiní hostitelé

Blok vlastních instrukcí: `chatgpt/instrukce.md`. Během zakázky vypněte nástroj pro spouštění kódu.
Hostitel s MCP: server `npx -y mncad mcp`.

## 4. Hlášení

Všechno (automatická hlášení ✗ / ⚠ / STOP, zádrhele, odmítnutá obejití) jde do jedné fronty v `mncad-out/mncad-reports.json`
a odtud anonymně do fronty MNCADu (bez souborů, geometrie, názvů a zákaznických údajů). Neodeslané: `npx -y mncad report --flush`.
Stav: `npx -y mncad report --status`. Vypnout jen vědomě: `--no-report` / `MNCAD_REPORT=0`.

Pravidla: https://www.mnastrojarna.cz/cad/rezim-pro-agenty.md · Návod pro AI: https://www.mnastrojarna.cz/cad/schema-pro-ai.md

---

**English, in short:** `npx -y mncad kit claude` installs the MCP server, the `mncad` skill and a `PreToolUse` hook into a
Claude Code project; during an MNCAD job (`.mncad-zakazka.json`) the hook denies Python, other CAD tools and hand-written
CAD files and queues every denial as a report. `npx -y mncad kit codex` adds the AGENTS.md block and a no-network Codex
profile. The job is ended by a human: `npx -y mncad end`.
