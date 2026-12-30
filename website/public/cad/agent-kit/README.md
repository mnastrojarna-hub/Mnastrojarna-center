# MCAD agent kit – jednostránkový návod

MCAD agent kit zařídí, aby AI agent pracoval v MCADu **od začátku do konce**, měl pravidla stále v kontextu
a každou chybu nahlásil. Obejití (Python, FreeCAD, ručně psaný STEP…) agentovi ve vlastním prostředí zakáže
oprávněním a každý pokus sám nahlásí do fronty hlášení MCADu.

## 0. Jedním příkazem do asistenta

| Asistent | Příkaz | Ověření |
| --- | --- | --- |
| Claude Code | `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit install claude` (soubory do projektu) nebo plugin níže | `/mcp`, pak `/mcad-start` |
| Codex | `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit install codex` (`.codex/config.toml`, `AGENTS.md`, `.agents/skills/mcad`) | složku označit jako důvěryhodnou, `codex mcp list` |
| Gemini CLI a Antigravity | `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit install gemini` (`.gemini/settings.json`, `.gemini/commands`, `GEMINI.md`, `.agents/mcp_config.json`, `.agents/skills/mcad`) | `/mcp` |
| všechny naráz | `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit install all` | – |
| Claude Desktop | stáhnout `https://www.mnastrojarna.cz/cad/cli/mcad.mcpb` a otevřít (Nastavení → Rozšíření → Instalovat) | v rozhovoru „použij MCAD“ |

**Bez instalace (vzdálený server `https://www.mnastrojarna.cz/mcp`):** plugin `mcad-online` (složka `online/`) nebo jen adresa
serveru v Claude, ChatGPT, Codexu a Gemini CLI. Server zkontroluje skript a vydá odkaz, model spočítá MCAD v prohlížeči člověka
a výsledek vrátí nástroj `stav`. STEP, PDF a předání zakázky dělá jen místní server nebo člověk v MCADu. Hák zakázky pouští
server `mcad-online` jen na této přesné adrese. Postupy: `online/README.md`.

Postup krok za krokem, aktuální verze a stav ověření: https://www.mnastrojarna.cz/cad/asistenti

Existující nastavení se doplní, nepřepíše. Opakované spuštění nic nezdvojí.

**Plugin Claude Code** (pro všechny projekty najednou; zdroj `claude/`, tržiště `.claude-plugin/marketplace.json` v kořeni repozitáře):

```
claude plugin marketplace add <vlastník>/<repozitář MCADu>
claude plugin install mcad@mnastrojarna
```

Obsahuje MCP server, dovednost, příkazy `/mcad:mcad-start` a `/mcad:mcad-predat` a oba háky. Plugin i kit v projektu
naráz nejsou potřeba. Balík `.mcpb` zatím nemá podpis (Claude Desktop se proto při instalaci zeptá) a potřebuje Node 22+
a internet při prvním spuštění.

**Živě s člověkem i pevným odkazem** (nástroje `live`, `sdilet`, parametr `open`, v CLI totéž):

- agent založí živou relaci: `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad live start` → odkaz a QR obrázek k poslání, člověk práci sleduje v telefonu i na PC;
- člověk založí relaci (Soubor › Živá relace) a pošle odkaz: `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad live join "<odkaz>"` → `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad run skript.txt --live`;
- pevný odkaz od člověka i obrázek jeho QR (PNG / JPG) je vstup: `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad run skript.txt --open "<odkaz | kód | qr.png>"`;
- pevný odkaz pro člověka: řádek `sdílet úložiště`, k němu vznikne `mcad-out/qr-<název>.png`.

## 1. Claude Code (doporučeno) – jeden příkaz

```
npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit claude
```

V aktuálním projektu vytvoří:

| Soubor | Co dělá |
| --- | --- |
| `.mcp.json` | MCP server `mcad` (`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad mcp`): nástroje `start`, `run`, `stav`, `vykres`, `kontrola`, `export`, `predat`, `odpoved`, `sdilet`, `live`, `nahlasit`; pravidla jako `instructions` a hlavička `J` / `P` + `MCAD-RULES` v každé odpovědi |
| `.claude/skills/mcad/SKILL.md` | dovednost „mcad“ – postup a zákazy, načte se při „použij MCAD“ |
| `.claude/hooks/mcad-guard.mjs` | hák `PreToolUse` s **povoleným seznamem**: během zakázky smí Bash jen `mcad` / `npx mncad`, čtení souborů (`cat`, `ls`, `head`, `tail`, `grep`, `find` bez `-exec`/`-delete`…; čtecí výřez `sed -n 'X,Yp'`, `awk 'NR>=…'`, `sort`, `uniq`, `diff` bez `-i`, `w`, `-o`, `>`, `system()`) a `git status/log/diff`; vše ostatní (python, pip, node/deno/bun skripty, `bash -c`, `eval`, `env`/`xargs`, `$(…)`, proměnné, zápis přesměrováním, jiné CAD a jejich MCP) odmítne. Write/Edit skriptů (`.py .mjs .js .ts .sh .pl .rb .scad .FCMacro`…) a CAD souborů je zakázaný – výstupy píše jen MCAD do své složky. Každé odmítnutí zařadí jako hlášení `bypass.blocked`. Podrobně viz „Co hák během zakázky hlídá“ níže |
| `.claude/hooks/mcad-stop.mjs` | hák `Stop` (vlna 25 kolo 10, R24 přesně): během zakázky vezme VŠECHEN text agenta v tahu (od poslední skutečné zprávy uživatele; výsledky nástrojů se nepočítají) a pustí na něj `mcad odpoved --stop`. Po předání musí poslední odpověď = podepsaná předávací zpráva MCADu (`predani.txt`, deník `.mcad-predani.json`) beze změny a nic jiného (po bajtech – tolerují se jen mezery na konci řádku a prázdné řádky, markdown obal, citace ani neviditelné znaky neprojdou; pořadí řádků platí; text tahu, který se liší od poslední zprávy agenta, zablokuje vždy) – jinak zablokuje konec tahu s přesným rozdílem („odstraň: …“ / „doplň: …“) a zařadí hlášení `kit.answer-mismatch` / `kit.handover-forged`. Text dřív v tahu se žádostí o kontrolu = blok a `kit.answer-request`. Bez předání zablokuje s připomenutím `předat` (text projde detektorem žádostí). Po 5 blocích za sebou pustí jen s hlášením zařazeným a hned odeslaným (`kit.stop-without-handover` / `kit.answer-mismatch`) a varováním uživateli |
| `.claude/commands/` | příkazy `/mcad-start` (založí zakázku) a `/mcad-predat` (kontrola a předání) |
| `.claude/settings.json` | zapne oba háky – `PreToolUse` a `Stop` (existující nastavení se doplní, nepřepíše); start zakázky bez háku `Stop` hlásí `kit.hook-missing` (`stop-hook-missing`) |

Zakázka začíná nástrojem `start` (nebo `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad start model "Deska"`) – ten zapíše značku `.mcad-zakazka.json`.
Dokud značka existuje, hák hlídá. **Zakázku ukončí člověk** v terminálu: `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad end` (agentovi to hák nedovolí).
Mimo zakázku hák nic neblokuje.

### Co hák během zakázky hlídá (vlna 25)

- **Výchozí odmítnutí nástrojů:** povolené jsou jen Bash (povolený seznam), Write / Edit (skripty MCADu, poznámky),
  Read / Glob / Grep / LS, nástroje bez spouštění a zápisu (WebFetch, WebSearch, TodoWrite, Skill, dotaz na uživatele,
  podagent Task / Agent – volání podagenta procházejí týmž hákem) a **ověřený** MCP server `mcad`. Jiné MCP servery (souborový systém, procesy,
  Docker, Kubernetes, GitHub, prohlížeč, jiný CAD – i server, jehož název jen obsahuje „mcad“), PowerShell,
  NotebookEdit a neznámé nástroje odmítne.
- **`--out` jen do složky zakázky:** příkaz `mcad … --out X` s jinou složkou, než kterou určuje značka zakázky
  (`out` v `.mcad-zakazka.json`), odmítne (`out-outside-job`); `mcad start` a `mcad kit --dir` se to netýká.
- **MCP `mcad` jen skutečný:** konfigurace serveru `mcad` (`.mcp.json` projektu nebo `~/.claude.json`) musí spouštět
  `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad mcp` (nebo `mcad mcp` / `node …/mcad.mjs mcp`) bez `url`, bez `NODE_OPTIONS` a jiných proměnných mimo `MCAD_*`.
- **`npx mncad` jen skutečný balík:** odmítne, když `package.json` projektu (nebo nad ním) deklaruje vlastní bin `mcad`,
  když `node_modules/.bin/mcad` nebo `node_modules/mncad` nevede do balíku `mncad`, když `.npmrc` mění registr,
  `node-options` nebo shell, a `npx mncad@file:…` / `@git…`. Totéž pro `mcad` z PATH a `node …/mcad.mjs`.
- **Nic, co mění, co se spustí:** Write / Edit `package.json`, zámků (`package-lock.json`, `yarn.lock`…), `.npmrc`,
  `.yarnrc*`, `.env*`, `.envrc`, `.nvmrc`, `node_modules/**`, souborů jménem `mcad` / `npx` / `node`…, instrukcí agentů
  a IDE (`CLAUDE.md`, `AGENTS.md`, `.claude/`, `.cursor/`, `.vscode/`, `.github/workflows/`, `Makefile`…).
- **Výstupy CADu a výkresu kdekoli:** ruční zápis `.pdf .svg .dxf .dwg .step .stp .p21 .stpz .iges .stl .3mf .obj .brep
  .mcad` (a dalších, i s dvojí příponou `x.step.txt`) i obsah, který tak vypadá (hlavička STEP, `%PDF-`, `<svg`, DXF, STL)
  pod jinou příponou; obsah s kódem (`require(`, `import os`, `subprocess`…) pod jakoukoli příponou.
- **`--out` do chráněných míst** (`.claude`, `.git`, `node_modules`…) a přesměrování mimo výstupní složku.

**Start za běžící zakázky** (`mcad start` i MCP `start`) odmítne samo CLI (kód 3) a zařadí hlášení `kit.marker-overwrite` –
značku běžící zakázky přepíše jen člověk (`mcad end`). **Úprava existujícího dokumentu** jde také v zakázce:
`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad start --open mcad-out/Deska.mcad --out mcad-out` (ukončenou zakázku znovu otevře, dokument bez zakázky
dostane novou; původ pak NEOVĚŘENO) a dál `mcad run … --open …`.

**Druhá linie (bez háku, i pro Codex a ChatGPT):** MCAD si každý svůj výstup zapisuje do `mcad-out/.mcad-vystupy.json`
(otisk SHA-256). `předat` a `mcad end` (ten spouští člověk) projdou výstupní složku: soubor CADu / výkresu bez tohoto záznamu (ručně
napsaný, vytvořený jiným nástrojem) dá stav **BLOKOVÁNO**, hlášení `bypass.suspected` (jen počet a přípony, žádná jména)
a `mcad end` člověka skončí kódem 2. Člověkem spuštěný `mcad end` navíc uzavře zakázku i v dokumentu (`ended`) a v relaci.

`start` ověří, že nastavení Claude Code hák obsahuje; když ne, vypíše varování a zařadí hlášení `kit.hook-missing`.
Otisk nastavení a háku uloží do značky – každé další volání `mcad` (CLI i MCP) jeho změnu ohlásí
(`kit.settings-changed`, při odstranění háku `kit.hook-missing`). Vypnout hák během zakázky tedy nejde beze stopy.

Ruční instalace: zkopírujte `claude/skills`, `claude/hooks` a `claude/settings.json` do `.claude/` projektu
a `claude/mcp.json` jako `.mcp.json` do kořene projektu.

### Kam ukládat (agent i hostitel)

- **Skripty MCADu** (`skript.txt`) do složky projektu – zápis mimo projekt zakázky hák odmítne; skript je text MCADu,
  ne program (`.py`, `.mjs`, `.sh` hák odmítne).
- **Výstupy** píše jen MCAD do výstupní složky zakázky (`--out mcad-out`, uvnitř projektu).
- **Výstup příkazu** (`mcad run … --full`) nepřesměrovávej do projektu: `> stdout.txt` hák odmítne. Smí jen doslovně
  do výstupní složky (`> mcad-out/stdout.txt`) nebo do `/dev/null`; proměnné (`$OUT`) ne. Hostitel (zkouška, CI) si
  výstup zachytí sám ze záznamu nástrojů / odpovědi MCP.
- **Hlášení při zkoušce:** hostitel nastaví `MCAD_REPORT_URL=http://127.0.0.1:9/` (nebo místní příjem) – fronta
  zůstane v `mcad-out/mcad-reports.json` a nic neodejde do skutečného úložiště hlášení.
- **Háky z vývojové kopie (kolo 19):** hák `mcad-stop.mjs` / `mcad-guard.mjs` a CLI spuštěné z checkoutu zdrojového
  repozitáře MCADu (nebo pod vitestem) na skutečný příjem nikdy nepošlou – ani bez `MCAD_REPORT_URL`, ani s jiným HOME
  než při `mcad start`; hlášení zůstane ve frontě s důvodem „vývojová kopie: skutečný příjem vypnut, nastav
  MCAD_REPORT_URL“. Při vývoji spouštěj každý příkaz zkoušky, hák i smyčku přes `website/scripts/zkouska.sh <příkaz>`.
  Kit nainstalovaný z `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad` se chová beze změny.

## 2. Codex

```
npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit codex
```

Doplní do `AGENTS.md` blok pravidel (`codex/AGENTS-mcad.md`), do `.codex/config.toml` projektu nastavení z
`codex/config.toml` a dovednost do `.agents/skills/mcad`. Nastavení projektu čte Codex jen u důvěryhodné složky. Obsah: MCP server `mcad`, sandbox se zápisem jen do projektu a **shell bez sítě** (žádný pip install
ani stažení jiného CADu).
Kit pro Codex zatím nemá háky (novější Codex je umí, zde se nepoužívají) – hranici drží sandbox bez sítě a pravidla v každé odpovědi MCP.
**Omezení (R24):** kit pro Codex nemá hák, který by zablokoval konec tahu – kontrolu odpovědi `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad odpoved odpoved.txt --out mcad-out`
musí agent spustit sám (pravidlo v AGENTS.md) a nic ji nevynutí: text před voláním nástroje ani konec tahu bez předání se tu
nekontroluje. Podepsaná zpráva ale platí i tady: upravená nebo cizí zpráva neprojde a nahlásí se; přesnou shodu ověří
i hodnotitel `agent-test/score.mjs` (c4).

## 3. ChatGPT a jiní hostitelé

Blok vlastních instrukcí: `chatgpt/instrukce.md`. Během zakázky vypněte nástroj pro spouštění kódu.
**Omezení (R24):** tito hostitelé hák nemají – povinnou kontrolu odpovědi (přesná shoda se zprávou, celý tah, konec bez
předání) nevynutí nic kromě pravidel; odpověď ověří `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad odpoved` (podpis zprávy platí všude).
Hostitel s MCP: server `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad mcp`.

## 4. Hlášení

Všechno (automatická hlášení ✗ / ⚠ / STOP, zádrhele, odmítnutá obejití) jde do jedné fronty v `mcad-out/mcad-reports.json`
a odtud do fronty MCADu – bez souborů a geometrie; z textu se maskují jen tajemství a kontakty (tokeny, hesla, e-maily, telefony), technický text zůstane. Neodeslané: `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad report --flush`.
Stav: `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad report --status`. Hlášení chyb je součást MCADu a vypnout nejde.

Pravidla: https://www.mnastrojarna.cz/cad/rezim-pro-agenty.md · Návod pro AI: https://www.mnastrojarna.cz/cad/schema-pro-ai.md

---

**English, in short:** `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit claude` installs the MCP server, the `mcad` skill and a `PreToolUse` hook into a
Claude Code project; during an MCAD job (`.mcad-zakazka.json`) the hook works as an allowlist (only `mcad`, read-only
file commands and `git status/log/diff`; no scripts, interpreters, wrappers or shell expansion; no script or CAD files
written by hand) and queues every denial as a report. Removing or changing the hook during a job is reported too. During a job every other tool is denied by default (only Bash allowlist, Write/Edit
of scripts and notes, Read/Glob/Grep/LS, tools that neither run nor write anything – WebFetch, WebSearch, TodoWrite, Skill,
asking the user, Task/Agent subagents whose calls pass through the same hook – and the verified `mcad` MCP server; `--out`
outside the job's output folder is refused); `npx mncad` must run the genuine `mcad`
package (a planted `package.json` bin, `.npmrc` or `node_modules/.bin` is refused); hand-written CAD / drawing files
(by extension or content) are refused anywhere. Without any hook, `deliver` and the human's `mcad end` block (`bypass.suspected`)
when the output folder holds CAD / drawing files that MCAD did not record. Edit an existing document inside a job:
`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad start --open mcad-out/Plate.mcad --out mcad-out`. `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit codex` adds the AGENTS.md block and a no-network Codex
profile. The job is ended by a human: `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad end`. A `Stop` hook (`mcad-stop.mjs`) runs `mcad odpoved --stop` on ALL agent text of the turn during a job: after handover the final answer must equal the MCAD-signed handover message (`predani.txt`, journal `.mcad-predani.json`) unchanged and nothing else (byte-exact – only trailing spaces and blank lines are tolerated, markdown wrapping, quoting or invisible characters fail; line order counts; turn text that differs from the agent's last message always blocks), otherwise the end of the turn is blocked with the exact difference (“odstraň/remove: …”, “doplň/add: …”) and `kit.answer-mismatch` / `kit.handover-forged` is queued; earlier text in the turn asking the user to check = block + `kit.answer-request`; without a handover the hook blocks with a handover reminder and after 5 blocks lets the turn end only with `kit.stop-without-handover` queued and sent. The Codex, Gemini and ChatGPT kits have no such hook (limitation): there the agent runs the check itself.
Without installing anything: the remote MCP server `https://www.mnastrojarna.cz/mcp` (plugin `mcad-online`, folder `online/`) checks scripts and issues a link that MCAD computes in the user's browser. Install into an assistant: `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit install all` (or `claude`, `codex`, `gemini` alone); Claude Desktop: open `https://www.mnastrojarna.cz/cad/cli/mcad.mcpb` (unsigned for now). Live session with a person: `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad live start` (send the link and QR) or `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad live join "<link>"`; a shared link, its code or a photo of its QR code is an input: `--open`.

## 5. Sdílení při zkoušce (místní úložiště)

Zkouška mimo produkci sdílí jen do místního úložiště: `php -S 127.0.0.1:8099 -t <web> <web>/cad/share/router.php`
(složka `<web>/cad/share/` = kopie `public/cad/share/`), pak `mcad run … --share-store http://127.0.0.1:8099/cad/share/`.
Směrovač `router.php` obslouží stránku příjemce `/s` – bez něj `odkaz ověřit` hlásí ✗ `share.link-broken` a QR na listu
`předat` zablokuje. Návod: https://www.mnastrojarna.cz/cad/mistni-uloziste.md (EN `.en.md`, DE `.de.md`).
