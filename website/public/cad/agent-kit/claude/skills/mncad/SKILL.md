---
name: mncad
description: Modelování, výkresy, překreslení a kontrola dílů v MNCADu (Mnástrojárna CAD). Použij vždy, když uživatel řekne „použij MNCAD“, „vymodeluj“, „nakresli výkres“, „překresli“ nebo chce STEP, PDF výkres, DXF či sdílený odkaz na díl. Use whenever the user asks to model, draw, redraw or check a part, drawing or assembly with MNCAD.
---

# MNCAD – práce agenta (závazné)

PRAVIDLA MNCAD: 1) Co začneš v MNCADu, dokončíš v MNCADu – nikdy jiný CAD, Python, externí jádro, generátor výkresu, externí QR ani ruční zápis souborů. 2) Když MNCAD selže: ulož poslední platnou revizi, označ BLOKOVÁNO, nahlas (mncad report) a pokračuj jen v MNCADu. 3) Hlas každou chybu i zádrhel, bez tajemství a kontaktů. 4) R23: chybí kóta → zeptej se nebo ji označ „?“, nikdy skrytý odhad. 5) R24: odpověď uživateli = zpráva MNCADu z `předat` (predani.txt) beze změny a nic jiného – otázky ke kótám „?“ už ve zprávě jsou.
Úplná pravidla: https://www.mnastrojarna.cz/cad/rezim-pro-agenty.md

## Postup

1. **MCP (první volba).** Když máš nástroje `mcp__mncad__*`: `start` (druh model / výkres / sestava / překreslení
   a název) → přečti CELÝ vrácený text (pravidla a povinné kapitoly) → `run` s textovými příkazy MNCADu → `stav` →
   `vykres` (výkres a jeho kontrola) → `kontrola` → `export` → `predat` → `odpoved` (ověří text odpovědi); `nahlasit` pro každou chybu a zádrhel. Každá odpověď končí hlavičkou `J` / `P` a otiskem `MNCAD-RULES`:
   drž se řádku `P` (pravidlo pro další krok) a rady `?` u chyby.
2. **CLI (když MCP chybí).**
   `npx -y mncad start model "Deska" --out mncad-out` → `npx -y mncad run skript.txt --open "mncad-out/Deska.mncad" --out mncad-out --strict`
   → `npx -y mncad report "popis zádrhele" --out mncad-out`. Příkazy: `npx -y mncad help commands`, tahák
   `npx -y mncad help cheat`, hledání `npx -y mncad help search <slova>`.
3. Předání: `předat` vypíše na konci běhu předávací zprávu MNCADu a uloží ji do `mncad-out/predani.txt`. **Tvoje
   odpověď uživateli = tato zpráva beze změny a nic jiného** – žádný pozdrav, úvod ani shrnutí; otázky ke kótám „?“
   už ve zprávě jsou.
   Text v `předat "…"` je jen poznámka, do zprávy se nedostane. Ověř: `npx -y mncad odpoved odpoved.txt --out mncad-out`
   (exit 0 = shoda, jinak přesný rozdíl „odstraň / doplň“).
   Zprávu nikdy neupravuj ani nepřepisuj – MNCAD ji podepsal (deník `.mncad-predani.json`); upravená, cizí nebo zastaralá
   zpráva neprojde a nahlásí se. Znovu ji vypíše `npx -y mncad zprava --out mncad-out`. Hák `Stop` kitu po každém tahu během
   zakázky zkontroluje všechen tvůj text (i před voláním nástroje) – neshoda zablokuje konec tahu s přesným rozdílem;
   bez předání připomene `předat`. Neptej se ani nežádej o kontrolu mimo zprávu. R23 × R24: otázka na uživatele patří do podepsané zprávy (kóta s „?“ / `doplní zákazník`), nikdy do textu tahu – otázka mimo zprávu zablokuje konec tahu. Závazná je zpráva doslova a její
   pravdivý stav; rozpoznání žádostí a tvrzení v ostatním textu je jen druhá, heuristická vrstva (blok jen při vysoké
   jistotě, slabší podezření se samo nahlásí jako `r24.suspect`; odložené sady napoprvé: 87–92 % nepravdivých tvrzení,
   100 % žádostí, 3,8–4,8 % poctivých vět planě) – nespoléhej na ni ani ji neobcházej.
   **Odkazy a živá práce.** Dostaneš-li odkaz, kód nebo obrázek QR kódu MNCADu, je to vstup: `open` nástroje `start` / `run`
   (CLI `--open "<odkaz | kód | qr.png>"`); odkaz do živé relace (`…/l#…`) připoj nástrojem `live` (action `join`) a pracuj
   dál nástrojem `run`. Chce-li člověk práci sledovat, založ relaci: `live` (action `start`) → pošli odkaz a QR. Hotový
   model pro člověka: `sdilet` → krátký odkaz a obrázek QR.
4. **Změna na pokyn zákazníka.** Hned po `zakázka začít` zapiš zadání doslova (`zadání "…"`). Pokyn zákazníka ke změně
   zapiš jako doplněk doslova: `zadání doplnit "Pokyn zákazníka: středový otvor zvětšit z Ø40 na Ø42 H7, ostatní beze
   změny."` (EN `brief amend "…"`, DE `vorgabe ergänzen "…"`) – původní zadání zůstává celé, nic nemaž. Pak uprav model
   stromem (`upravit "Díra 1" diameter=42`, `výkres přepočítat`) a `předat`: splněný doplněk = HOTOVO a jeho znění je ve
   zprávě v oddílu „Změny zadání“. Druhé `zadání "…"` (přepis) je vždy K POTVRZENÍ.

## Co během zakázky nesmíš (hák `mncad-guard` to odmítne a nahlásí)

- hák pouští jen povolený seznam: `mncad` / `npx -y mncad …`, čtení souborů (`cat`, `ls`, `head`, `grep`, `find` bez
  `-exec`, `sed -n 'X,Yp'`, `awk 'NR>=…'`, `sort`, `diff` – bez `-i`, `w`, `>`, `system()`) a `git status/log/diff`; všechno ostatní odmítne – `python`, `pip`, `uv`, `conda`, `jupyter`, `node`/`deno`/`bun`
  skripty, `bash -c`, `eval`, `env`/`xargs`, `$(…)`, proměnné, zápis přesměrováním (kromě vlastní poznámky `echo … > poznamka.txt` / `.md` / `.log` mimo
  výstupní složku), FreeCAD, CadQuery, OpenSCAD, trimesh,
  build123d, Blender, instalace CAD knihoven z npm, MCP nástroje jiných CADů;
- zápis `.mncad`, `.step`, `.stl`, `.dxf`, `.dwg`, `.brep`, `.iges` mimo výstupní složku MNCADu a jejich ruční zápis
  nástroji Write/Edit; skripty `.py`, `.mjs`, `.js`, `.ts`, `.sh`, `.pl`, `.rb`, `.scad`, `.FCMacro`;
- úprava `.mncad-zakazka.json`, `mncad-reports.json`, `.claude/settings.json`, háku a ukončení zakázky (`mncad end`
  ani řádek `zakázka konec` / `job end` ve skriptu – zakázku ukončuje jen člověk); odstranění nebo změnu háku MNCAD
  při dalším volání nahlásí.
- zápis, úprava nebo přesměrování do `predani.txt`, `.mncad-predani.json`, `.mncad-out.json`; čtení `~/.mncad/job-key`.
- jakýkoli nástroj mimo povolený seznam: Bash (povolený seznam výše), Write / Edit, Read / Glob / Grep / LS, ověřený MCP
  server `mncad` a nástroje, které nic nespouštějí ani nezapisují (WebFetch, WebSearch, TodoWrite, Skill, dotaz na
  uživatele a podagent Task / Agent – jeho volání procházejí týmž hákem); odmítne jiné MCP servery, PowerShell,
  NotebookEdit a neznámé nástroje; `--out` jinam než do výstupní složky zakázky (`out-outside-job`); zápis `package.json`, `.npmrc`, zámků, `.env*`, `node_modules/**`, instrukcí agentů a IDE;
  `npx mncad`, které by nespustilo skutečný balík `mncad`; ruční zápis souborů CADu a výkresu (`.pdf`, `.svg`, `.dxf`,
  `.p21`, `.stpz`… i podle obsahu) kdekoli;
- nová zakázka za běžící (`mncad start` odmítne, `kit.marker-overwrite`). Existující dokument upravuj v zakázce:
  `npx -y mncad start --open mncad-out/Deska.mncad --out mncad-out` → `npx -y mncad run … --open …`.

Výkres dílu nebo sestavy dělej z modelu: `výkres auto`, u sestavy bez výkresů dílů `výkres auto přehled`, pak `výkres export pdf`.
Kreslit ho ve 2D po souřadnicích (`2d čára`, `2d kóta`) MNCAD zastaví (`draft.manual-drawing`); skicu nebo schéma označ `2d účel skica "důvod"`.
Exportovaný soubor neupravuj skriptem (`out.edited`): barvy, kóty i údaje zapíše MNCAD.
EN: draw parts and assemblies from the model (`drawing auto`, `drawing auto overview`), never by coordinates in 2D; mark sketches `2d purpose sketch "why"`.
DE: Zeichnungen aus dem Modell erzeugen (`zeichnung auto`, `zeichnung auto übersicht`), nie nach Koordinaten in 2D; Skizzen mit `2d zweck skizze "Grund"` kennzeichnen.

Soubor CADu / výkresu ve výstupní složce, který nezapsal MNCAD, dá `předat` **BLOKOVÁNO** (`bypass.suspected`) – i bez háku.

Když MNCAD něco neumí nebo selže: ulož poslední platnou revizi (`uložit`), výstup označ **BLOKOVÁNO**, nahlas to
(`nahlasit` / `mncad report "…"`) s nejmenší reprodukcí textovým příkazem a počkej na pokyn uživatele.
Do hlášení nikdy zákaznické soubory, zdrojové výkresy ani celé protokoly; tajemství a kontakty MNCAD z textu zamaskuje, technický text nechá.
