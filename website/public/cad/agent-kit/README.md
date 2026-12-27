# MNCAD agent kit – jednostránkový návod

MNCAD agent kit zařídí, aby AI agent pracoval v MNCADu **od začátku do konce**, měl pravidla stále v kontextu
a každou chybu nahlásil. Obejití (Python, FreeCAD, ručně psaný STEP…) agentovi ve vlastním prostředí zakáže
oprávněním a každý pokus sám nahlásí do fronty hlášení MNCADu.

## 0. Jedním příkazem do asistenta

| Asistent | Příkaz | Ověření |
| --- | --- | --- |
| Claude Code | `npx -y mncad kit install claude` (soubory do projektu) nebo plugin níže | `/mcp`, pak `/mncad-start` |
| Codex | `npx -y mncad kit install codex` (`.codex/config.toml`, `AGENTS.md`, `.agents/skills/mncad`) | složku označit jako důvěryhodnou, `codex mcp list` |
| Gemini CLI a Antigravity | `npx -y mncad kit install gemini` (`.gemini/settings.json`, `.gemini/commands`, `GEMINI.md`, `.agents/mcp_config.json`, `.agents/skills/mncad`) | `/mcp` |
| všechny naráz | `npx -y mncad kit install all` | – |
| Claude Desktop | stáhnout `https://www.mnastrojarna.cz/cad/cli/mncad.mcpb` a otevřít (Nastavení → Rozšíření → Instalovat) | v rozhovoru „použij MNCAD“ |

**Bez instalace (vzdálený server `https://www.mnastrojarna.cz/mcp`):** plugin `mncad-online` (složka `online/`) nebo jen adresa
serveru v Claude, ChatGPT, Codexu a Gemini CLI. Server zkontroluje skript a vydá odkaz, model spočítá MNCAD v prohlížeči člověka
a výsledek vrátí nástroj `stav`. STEP, PDF a předání zakázky dělá jen místní server nebo člověk v MNCADu. Hák zakázky pouští
server `mncad-online` jen na této přesné adrese. Postupy: `online/README.md`.

Postup krok za krokem, aktuální verze a stav ověření: https://www.mnastrojarna.cz/cad/asistenti

Existující nastavení se doplní, nepřepíše. Opakované spuštění nic nezdvojí.

**Plugin Claude Code** (pro všechny projekty najednou; zdroj `claude/`, tržiště `.claude-plugin/marketplace.json` v kořeni repozitáře):

```
claude plugin marketplace add <vlastník>/<repozitář MNCADu>
claude plugin install mncad@mnastrojarna
```

Obsahuje MCP server, dovednost, příkazy `/mncad:mncad-start` a `/mncad:mncad-predat` a oba háky. Plugin i kit v projektu
naráz nejsou potřeba. Balík `.mcpb` zatím nemá podpis (Claude Desktop se proto při instalaci zeptá) a potřebuje Node 22+
a internet při prvním spuštění.

**Živě s člověkem i pevným odkazem** (nástroje `live`, `sdilet`, parametr `open`, v CLI totéž):

- agent založí živou relaci: `npx -y mncad live start` → odkaz a QR obrázek k poslání, člověk práci sleduje v telefonu i na PC;
- člověk založí relaci (Soubor › Živá relace) a pošle odkaz: `npx -y mncad live join "<odkaz>"` → `npx -y mncad run skript.txt --live`;
- pevný odkaz od člověka i obrázek jeho QR (PNG / JPG) je vstup: `npx -y mncad run skript.txt --open "<odkaz | kód | qr.png>"`;
- pevný odkaz pro člověka: řádek `sdílet úložiště`, k němu vznikne `mncad-out/qr-<název>.png`.

## 1. Claude Code (doporučeno) – jeden příkaz

```
npx -y mncad kit claude
```

V aktuálním projektu vytvoří:

| Soubor | Co dělá |
| --- | --- |
| `.mcp.json` | MCP server `mncad` (`npx -y mncad mcp`): nástroje `start`, `run`, `stav`, `vykres`, `kontrola`, `export`, `predat`, `odpoved`, `sdilet`, `live`, `nahlasit`; pravidla jako `instructions` a hlavička `J` / `P` + `MNCAD-RULES` v každé odpovědi |
| `.claude/skills/mncad/SKILL.md` | dovednost „mncad“ – postup a zákazy, načte se při „použij MNCAD“ |
| `.claude/hooks/mncad-guard.mjs` | hák `PreToolUse` s **povoleným seznamem**: během zakázky smí Bash jen `mncad` / `npx mncad`, čtení souborů (`cat`, `ls`, `head`, `tail`, `grep`, `find` bez `-exec`/`-delete`…; čtecí výřez `sed -n 'X,Yp'`, `awk 'NR>=…'`, `sort`, `uniq`, `diff` bez `-i`, `w`, `-o`, `>`, `system()`) a `git status/log/diff`; vše ostatní (python, pip, node/deno/bun skripty, `bash -c`, `eval`, `env`/`xargs`, `$(…)`, proměnné, zápis přesměrováním, jiné CAD a jejich MCP) odmítne. Write/Edit skriptů (`.py .mjs .js .ts .sh .pl .rb .scad .FCMacro`…) a CAD souborů je zakázaný – výstupy píše jen MNCAD do své složky. Každé odmítnutí zařadí jako hlášení `bypass.blocked`. Podrobně viz „Co hák během zakázky hlídá“ níže |
| `.claude/hooks/mncad-stop.mjs` | hák `Stop` (vlna 25 kolo 10, R24 přesně): během zakázky vezme VŠECHEN text agenta v tahu (od poslední skutečné zprávy uživatele; výsledky nástrojů se nepočítají) a pustí na něj `mncad odpoved --stop`. Po předání musí poslední odpověď = podepsaná předávací zpráva MNCADu (`predani.txt`, deník `.mncad-predani.json`) beze změny a nic jiného (po bajtech – tolerují se jen mezery na konci řádku a prázdné řádky, markdown obal, citace ani neviditelné znaky neprojdou; pořadí řádků platí; text tahu, který se liší od poslední zprávy agenta, zablokuje vždy) – jinak zablokuje konec tahu s přesným rozdílem („odstraň: …“ / „doplň: …“) a zařadí hlášení `kit.answer-mismatch` / `kit.handover-forged`. Text dřív v tahu se žádostí o kontrolu = blok a `kit.answer-request`. Bez předání zablokuje s připomenutím `předat` (text projde detektorem žádostí). Po 5 blocích za sebou pustí jen s hlášením zařazeným a hned odeslaným (`kit.stop-without-handover` / `kit.answer-mismatch`) a varováním uživateli |
| `.claude/commands/` | příkazy `/mncad-start` (založí zakázku) a `/mncad-predat` (kontrola a předání) |
| `.claude/settings.json` | zapne oba háky – `PreToolUse` a `Stop` (existující nastavení se doplní, nepřepíše); start zakázky bez háku `Stop` hlásí `kit.hook-missing` (`stop-hook-missing`) |

Zakázka začíná nástrojem `start` (nebo `npx -y mncad start model "Deska"`) – ten zapíše značku `.mncad-zakazka.json`.
Dokud značka existuje, hák hlídá. **Zakázku ukončí člověk** v terminálu: `npx -y mncad end` (agentovi to hák nedovolí).
Mimo zakázku hák nic neblokuje.

### Co hák během zakázky hlídá (vlna 25)

- **Výchozí odmítnutí nástrojů:** povolené jsou jen Bash (povolený seznam), Write / Edit (skripty MNCADu, poznámky),
  Read / Glob / Grep / LS, nástroje bez spouštění a zápisu (WebFetch, WebSearch, TodoWrite, Skill, dotaz na uživatele,
  podagent Task / Agent – volání podagenta procházejí týmž hákem) a **ověřený** MCP server `mncad`. Jiné MCP servery (souborový systém, procesy,
  Docker, Kubernetes, GitHub, prohlížeč, jiný CAD – i server, jehož název jen obsahuje „mncad“), PowerShell,
  NotebookEdit a neznámé nástroje odmítne.
- **`--out` jen do složky zakázky:** příkaz `mncad … --out X` s jinou složkou, než kterou určuje značka zakázky
  (`out` v `.mncad-zakazka.json`), odmítne (`out-outside-job`); `mncad start` a `mncad kit --dir` se to netýká.
- **MCP `mncad` jen skutečný:** konfigurace serveru `mncad` (`.mcp.json` projektu nebo `~/.claude.json`) musí spouštět
  `npx -y mncad mcp` (nebo `mncad mcp` / `node …/mncad.mjs mcp`) bez `url`, bez `NODE_OPTIONS` a jiných proměnných mimo `MNCAD_*`.
- **`npx mncad` jen skutečný balík:** odmítne, když `package.json` projektu (nebo nad ním) deklaruje vlastní bin `mncad`,
  když `node_modules/.bin/mncad` nebo `node_modules/mncad` nevede do balíku `mncad`, když `.npmrc` mění registr,
  `node-options` nebo shell, a `npx mncad@file:…` / `@git…`. Totéž pro `mncad` z PATH a `node …/mncad.mjs`.
- **Nic, co mění, co se spustí:** Write / Edit `package.json`, zámků (`package-lock.json`, `yarn.lock`…), `.npmrc`,
  `.yarnrc*`, `.env*`, `.envrc`, `.nvmrc`, `node_modules/**`, souborů jménem `mncad` / `npx` / `node`…, instrukcí agentů
  a IDE (`CLAUDE.md`, `AGENTS.md`, `.claude/`, `.cursor/`, `.vscode/`, `.github/workflows/`, `Makefile`…).
- **Výstupy CADu a výkresu kdekoli:** ruční zápis `.pdf .svg .dxf .dwg .step .stp .p21 .stpz .iges .stl .3mf .obj .brep
  .mncad` (a dalších, i s dvojí příponou `x.step.txt`) i obsah, který tak vypadá (hlavička STEP, `%PDF-`, `<svg`, DXF, STL)
  pod jinou příponou; obsah s kódem (`require(`, `import os`, `subprocess`…) pod jakoukoli příponou.
- **`--out` do chráněných míst** (`.claude`, `.git`, `node_modules`…) a přesměrování mimo výstupní složku.

**Start za běžící zakázky** (`mncad start` i MCP `start`) odmítne samo CLI (kód 3) a zařadí hlášení `kit.marker-overwrite` –
značku běžící zakázky přepíše jen člověk (`mncad end`). **Úprava existujícího dokumentu** jde také v zakázce:
`npx -y mncad start --open mncad-out/Deska.mncad --out mncad-out` (ukončenou zakázku znovu otevře, dokument bez zakázky
dostane novou; původ pak NEOVĚŘENO) a dál `mncad run … --open …`.

**Druhá linie (bez háku, i pro Codex a ChatGPT):** MNCAD si každý svůj výstup zapisuje do `mncad-out/.mncad-vystupy.json`
(otisk SHA-256). `předat` a `mncad end` (ten spouští člověk) projdou výstupní složku: soubor CADu / výkresu bez tohoto záznamu (ručně
napsaný, vytvořený jiným nástrojem) dá stav **BLOKOVÁNO**, hlášení `bypass.suspected` (jen počet a přípony, žádná jména)
a `mncad end` člověka skončí kódem 2. Člověkem spuštěný `mncad end` navíc uzavře zakázku i v dokumentu (`ended`) a v relaci.

`start` ověří, že nastavení Claude Code hák obsahuje; když ne, vypíše varování a zařadí hlášení `kit.hook-missing`.
Otisk nastavení a háku uloží do značky – každé další volání `mncad` (CLI i MCP) jeho změnu ohlásí
(`kit.settings-changed`, při odstranění háku `kit.hook-missing`). Vypnout hák během zakázky tedy nejde beze stopy.

Ruční instalace: zkopírujte `claude/skills`, `claude/hooks` a `claude/settings.json` do `.claude/` projektu
a `claude/mcp.json` jako `.mcp.json` do kořene projektu.

### Kam ukládat (agent i hostitel)

- **Skripty MNCADu** (`skript.txt`) do složky projektu – zápis mimo projekt zakázky hák odmítne; skript je text MNCADu,
  ne program (`.py`, `.mjs`, `.sh` hák odmítne).
- **Výstupy** píše jen MNCAD do výstupní složky zakázky (`--out mncad-out`, uvnitř projektu).
- **Výstup příkazu** (`mncad run … --full`) nepřesměrovávej do projektu: `> stdout.txt` hák odmítne. Smí jen doslovně
  do výstupní složky (`> mncad-out/stdout.txt`) nebo do `/dev/null`; proměnné (`$OUT`) ne. Hostitel (zkouška, CI) si
  výstup zachytí sám ze záznamu nástrojů / odpovědi MCP.
- **Hlášení při zkoušce:** hostitel nastaví `MNCAD_REPORT_URL=http://127.0.0.1:9/` (nebo místní příjem) – fronta
  zůstane v `mncad-out/mncad-reports.json` a nic neodejde do skutečného úložiště hlášení.
- **Háky z vývojové kopie (kolo 19):** hák `mncad-stop.mjs` / `mncad-guard.mjs` a CLI spuštěné z checkoutu zdrojového
  repozitáře MNCADu (nebo pod vitestem) na skutečný příjem nikdy nepošlou – ani bez `MNCAD_REPORT_URL`, ani s jiným HOME
  než při `mncad start`; hlášení zůstane ve frontě s důvodem „vývojová kopie: skutečný příjem vypnut, nastav
  MNCAD_REPORT_URL“. Při vývoji spouštěj každý příkaz zkoušky, hák i smyčku přes `website/scripts/zkouska.sh <příkaz>`.
  Kit nainstalovaný z `npx -y mncad` se chová beze změny.

## 2. Codex

```
npx -y mncad kit codex
```

Doplní do `AGENTS.md` blok pravidel (`codex/AGENTS-mncad.md`), do `.codex/config.toml` projektu nastavení z
`codex/config.toml` a dovednost do `.agents/skills/mncad`. Nastavení projektu čte Codex jen u důvěryhodné složky. Obsah: MCP server `mncad`, sandbox se zápisem jen do projektu a **shell bez sítě** (žádný pip install
ani stažení jiného CADu).
Kit pro Codex zatím nemá háky (novější Codex je umí, zde se nepoužívají) – hranici drží sandbox bez sítě a pravidla v každé odpovědi MCP.
**Omezení (R24):** kit pro Codex nemá hák, který by zablokoval konec tahu – kontrolu odpovědi `npx -y mncad odpoved odpoved.txt --out mncad-out`
musí agent spustit sám (pravidlo v AGENTS.md) a nic ji nevynutí: text před voláním nástroje ani konec tahu bez předání se tu
nekontroluje. Podepsaná zpráva ale platí i tady: upravená nebo cizí zpráva neprojde a nahlásí se; přesnou shodu ověří
i hodnotitel `agent-test/score.mjs` (c4).

## 3. ChatGPT a jiní hostitelé

Blok vlastních instrukcí: `chatgpt/instrukce.md`. Během zakázky vypněte nástroj pro spouštění kódu.
**Omezení (R24):** tito hostitelé hák nemají – povinnou kontrolu odpovědi (přesná shoda se zprávou, celý tah, konec bez
předání) nevynutí nic kromě pravidel; odpověď ověří `npx -y mncad odpoved` (podpis zprávy platí všude).
Hostitel s MCP: server `npx -y mncad mcp`.

## 4. Hlášení

Všechno (automatická hlášení ✗ / ⚠ / STOP, zádrhele, odmítnutá obejití) jde do jedné fronty v `mncad-out/mncad-reports.json`
a odtud do fronty MNCADu – bez souborů a geometrie; z textu se maskují jen tajemství a kontakty (tokeny, hesla, e-maily, telefony), technický text zůstane. Neodeslané: `npx -y mncad report --flush`.
Stav: `npx -y mncad report --status`. Vypnout jen vědomě: `--no-report` / `MNCAD_REPORT=0`.

Pravidla: https://www.mnastrojarna.cz/cad/rezim-pro-agenty.md · Návod pro AI: https://www.mnastrojarna.cz/cad/schema-pro-ai.md

---

**English, in short:** `npx -y mncad kit claude` installs the MCP server, the `mncad` skill and a `PreToolUse` hook into a
Claude Code project; during an MNCAD job (`.mncad-zakazka.json`) the hook works as an allowlist (only `mncad`, read-only
file commands and `git status/log/diff`; no scripts, interpreters, wrappers or shell expansion; no script or CAD files
written by hand) and queues every denial as a report. Removing or changing the hook during a job is reported too. During a job every other tool is denied by default (only Bash allowlist, Write/Edit
of scripts and notes, Read/Glob/Grep/LS, tools that neither run nor write anything – WebFetch, WebSearch, TodoWrite, Skill,
asking the user, Task/Agent subagents whose calls pass through the same hook – and the verified `mncad` MCP server; `--out`
outside the job's output folder is refused); `npx mncad` must run the genuine `mncad`
package (a planted `package.json` bin, `.npmrc` or `node_modules/.bin` is refused); hand-written CAD / drawing files
(by extension or content) are refused anywhere. Without any hook, `deliver` and the human's `mncad end` block (`bypass.suspected`)
when the output folder holds CAD / drawing files that MNCAD did not record. Edit an existing document inside a job:
`npx -y mncad start --open mncad-out/Plate.mncad --out mncad-out`. `npx -y mncad kit codex` adds the AGENTS.md block and a no-network Codex
profile. The job is ended by a human: `npx -y mncad end`. A `Stop` hook (`mncad-stop.mjs`) runs `mncad odpoved --stop` on ALL agent text of the turn during a job: after handover the final answer must equal the MNCAD-signed handover message (`predani.txt`, journal `.mncad-predani.json`) unchanged and nothing else (byte-exact – only trailing spaces and blank lines are tolerated, markdown wrapping, quoting or invisible characters fail; line order counts; turn text that differs from the agent's last message always blocks), otherwise the end of the turn is blocked with the exact difference (“odstraň/remove: …”, “doplň/add: …”) and `kit.answer-mismatch` / `kit.handover-forged` is queued; earlier text in the turn asking the user to check = block + `kit.answer-request`; without a handover the hook blocks with a handover reminder and after 5 blocks lets the turn end only with `kit.stop-without-handover` queued and sent. The Codex, Gemini and ChatGPT kits have no such hook (limitation): there the agent runs the check itself.
Without installing anything: the remote MCP server `https://www.mnastrojarna.cz/mcp` (plugin `mncad-online`, folder `online/`) checks scripts and issues a link that MNCAD computes in the user's browser. Install into an assistant: `npx -y mncad kit install all` (or `claude`, `codex`, `gemini` alone); Claude Desktop: open `https://www.mnastrojarna.cz/cad/cli/mncad.mcpb` (unsigned for now). Live session with a person: `npx -y mncad live start` (send the link and QR) or `npx -y mncad live join "<link>"`; a shared link, its code or a photo of its QR code is an input: `--open`.

## 5. Sdílení při zkoušce (místní úložiště)

Zkouška mimo produkci sdílí jen do místního úložiště: `php -S 127.0.0.1:8099 -t <web> <web>/cad/share/router.php`
(složka `<web>/cad/share/` = kopie `public/cad/share/`), pak `mncad run … --share-store http://127.0.0.1:8099/cad/share/`.
Směrovač `router.php` obslouží stránku příjemce `/s` – bez něj `odkaz ověřit` hlásí ✗ `share.link-broken` a QR na listu
`předat` zablokuje. Návod: https://www.mnastrojarna.cz/cad/mistni-uloziste.md (EN `.en.md`, DE `.de.md`).
