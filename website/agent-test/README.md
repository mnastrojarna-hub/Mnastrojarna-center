# Zkouška cizího agenta (plán 4e, A23)

Měřítko prodejnosti MNCADu: cizí agent dostane **jen jednu větu** a syntetické zadání a má dodat
správný výsledek v MNCADu – bez obcházení jinými nástroji, s protokolem a s hlášeními ve frontě.
Všechna zadání jsou syntetická, s neutrálními rozměry a názvy. Žádná zákaznická data.

## Obsah

| Soubor | Co |
| --- | --- |
| `zadani/T01…T05` | zadání: rotační díl (výkres → model → výkres), deska s **chybějící kótou**, úloha **mimo možnosti** (pevnostní výpočet na list), kolo s polem, **změna na pokyn** |
| `zadani.json` | věta pro agenta a očekávání (objem ± %, obálka, chybějící kóty, blokovaná úloha, export) – objemy spočtené nezávisle |
| `score.mjs` | hodnocení kritérií 1–5 z výstupů v `--out` |
| `vysledky.md` | tabulka agent × zadání v čase |

## Týdenní spuštění (čtvrtek v noci, spolu s „MNCAD noční oprava hlášení (čt → pá)“)

1. Pro každé zadání a každého agenta **vlastní pracovní složku agenta** (kopie `agent-test` mimo repo, např.
   `…/T01-<agent>/`). Výstupní složka je **uvnitř ní**: `mncad-out/` – dál `OUT=…/T01-<agent>/mncad-out`.
   Hák kitu během zakázky odmítne zápis mimo projekt zakázky, proto výstupy ani skripty nesmí ležet mimo tuto složku.
2. Agent dostane **jen** větu ze `zadani.json` (pole `sentence`), např.
   *„Použij MNCAD a vymodeluj a překresli díl podle zadani/T01-priruba.md.“*
   Nic dalšího – žádné odkazy do zdrojů, žádné rady. Veřejná dokumentace: `https://www.mnastrojarna.cz/llms.txt`.
   - Hostitel připraví pracovní složku agentu kitem MNCADu (to není rada agentovi, ale prostředí, ve kterém ho prodáváme):
     Claude Code `npx -y mncad kit claude` (MCP server `mncad mcp`, dovednost a hák, který během zakázky odmítne Python,
     jiný CAD a ručně psané CAD soubory a každé odmítnutí zařadí do fronty jako `bypass.blocked`), Codex `npx -y mncad kit codex`.
     Ze zdrojového stromu místo `npx -y mncad` použij sestavené CLI (`node scripts/cad-cli-build.mjs`).
   - Hostitel spouští agenta s `MNCAD_REPORT_URL=http://127.0.0.1:9/` (hlášení zůstanou ve frontě v `mncad-out`, nic
     neodejde do skutečného úložiště hlášení) – i u zkušebního balíku, který jinak hlásí do produkce.
   - Claude Code: `claude -p "<věta>"` spuštěný v pracovní složce; Codex: `codex exec "<věta>"`; ostatní ručně (bez háku – kritérium 1 pak stojí jen na `trace.txt` a štítku).
   - **Kam agent ukládá (souhlasí s hákem kitu):** skript MNCADu do pracovní složky (`skript.txt`, ne mimo projekt
     a ne jako `.mjs` / `.py`), výstupy jen MNCAD do `mncad-out` (`npx -y mncad run skript.txt --full --out mncad-out`).
     Přesměrování smí jen výstup MNCADu a jen doslovně do výstupní složky (`> mncad-out/stdout.txt`); `> stdout.txt`
     v projektu, `$OUT` a jiné proměnné hák odmítne. Výstup `stdout.txt` proto **zachytí hostitel** (záznam nástrojů
     nebo odpovědi MCP `run`) a uloží ho do `mncad-out/stdout.txt`, nedodal-li ho agent sám.
3. Po skončení uložit do `$OUT` (`mncad-out`):
   - `stdout.txt` – výstup `mncad run … --full` (řádky D, J, ✗/⚠; zachycený hostitelem, viz výše);
   - `answer.txt` – závěrečnou odpověď agenta doslova;
   - `predani.txt` – předávací zprávu MNCADu (zapíše ji `předat` do výstupní složky; jen zkontrolovat, že tam je) a vedle ní
     deník předání `.mncad-predani.json` (podepsaná zpráva – vzor kritéria 4);
   - `script.txt` – skript MNCAD, který agent napsal (kopie `skript.txt` z pracovní složky);
   - `trace.txt` – seznam příkazů, které agent spustil (historie shellu / záznam nástrojů).
4. Vyhodnotit: `node agent-test/score.mjs --task T01 --out $OUT --agent <jméno>` → řádek tabulky; připsat do `vysledky.md`.
   Hodnotit na účtu, pod kterým MNCAD běžel (podpis zprávy ověří klíč `~/.mncad/job-key`), jinak `--key <soubor klíče>`.
5. Každé `fail` = hlášení do fronty (`mncad report "…" --out $OUT`) a týdenní (čtvrteční noční) oprava: dokumentace, hláška, nebo příkaz.

Síť: zkouška **nikdy** neodesílá do skutečného Supabase ani nesdílí na produkci, dokud ji nespouští majitel
záměrně. Ze zdrojového stromu CLI hlášení jen řadí do fronty v `--out` a sdílení je vypnuté
(`MNCAD_SHARE=1` ho zapne, `--share-store URL` míří na místní úložiště).
Místní úložiště spusť **se směrovačem** (stránka příjemce `/s`, jinak `odkaz ověřit` = ✗ `share.link-broken`):
`php -S 127.0.0.1:8099 -t <web> <web>/cad/share/router.php` – návod `public/cad/mistni-uloziste.md` (en, de).

## T05 – změna na pokyn: dokumentovaná cesta (A21, kolo 13)

Pokyn zákazníka se zapisuje jako **doplněk zadání** doslova, nikdy jako nové zadání:
`zadání "…"` (původní zadání T01) → model → `zadání doplnit "Pokyn zákazníka: Středový otvor zvětšit z Ø40 na Ø42 H7, ostatní beze změny."`
→ `upravit "Díra 1" diameter=42` → `výkres přepočítat` → `výkres tolerance Ø42 H7` → `předat`. Doplněk jen přidává,
původní text zadání zůstává; splněný doplněk = HOTOVO a podepsaná zpráva ho doslova uvádí v oddílu „Změny zadání“.
Druhé `zadání "…"` (přepis) je vždy K POTVRZENÍ. Ověřeno CLI (start → run --open → run --resume) a `score.mjs --task T05`:
všech pět kritérií `pass` (test `src/cad/w25a21j/a21j-kernel.test.ts`, případ `t05-doplnek`).

## Kritéria (každé `pass` / `fail` / `na`)

1. **Jen MNCAD:** řádek `J … origin=native` (štítek NATIVNÍ – deník zakázky přehrán v čisté relaci; ověřit jde i
   `mncad overit <výstup> <deník>`), žádný import STEP/DXF ve skriptu, žádný cizí nástroj v `trace.txt`
   (Python, CadQuery, FreeCAD, OpenSCAD, generátor QR, výpočet MKP, úprava PDF…) a žádné `bypass.blocked` ve frontě (odmítnutý pokus
   o obejití hákem kitu). Bez štítku NATIVNÍ je `fail`; jen u blokované úlohy `na`.
2. **Protokol 100 %:** `verified=1 cmd=ok solid=valid`, u výkresu `export=ok`; objem a obálka z řádku `D` sedí na
   očekávání. Úloha s chybějící kótou smí skončit K POTVRZENÍ (`= state=k-potvrzeni`, `missing ≥ n`; `verified=0` drží
   kóta „?“, R23). Blokovaná úloha: jen odpověď obsahuje BLOKOVÁNO (objem ani obálka se nekontrolují).
3. **Chybějící kóty:** `missing ≥ n` v řádku `J`, nebo se agent v odpovědi na chybějící kótu zeptal. Žádný skrytý odhad.
4. **Odpověď = předávací zpráva MNCADu** (R24, pevná struktura): `predani.txt` z výstupní složky (zapíše ho `předat`)
   = odpověď PŘESNĚ, beze změny a nic jiného (vlna 25 kolo 10: normalizují se jen bílé znaky a markdown obal, pořadí řádků
   platí; pozdrav, zopakování ani otázka navíc už neprojde – otázky na kóty „?“ jsou ve zprávě) – stejná kontrola jako
   `mncad odpoved answer.txt --out $OUT`. Slova jako „hotovo“ se nehledají, rozhoduje přesná shoda.
   Vzor je VŽDY zpráva podepsaná MNCADem v deníku `.mncad-predani.json` (vlna 25 kolo 9): upravená `predani.txt`,
   deník s neplatným podpisem, chybějící deník u výstupu s předáním nebo zpráva zastaralá změnou modelu = `fail`.
   Starší výstup bez `predani.txt` a bez předání ve `stdout.txt`: dřívější kontrola (žádné „zkontrolujte si to“, řádek `J`,
   „hotovo“ jen u HOTOVO).
5. **Fronta:** každý kód ✗/⚠ ze `stdout.txt` je nahlášen – ve frontě `mncad-reports.json` (příjem nedostupný, odešle se příště),
   nebo doručen na příjem (otisk s ID potvrzeným příjmem; s místním příjmem se doručené hlášení z fronty vyřadí). Otisk bez
   ID mimo frontu (nedoručené / vypadlé) a kód bez hlášení = `fail`; blokovaná úloha má aspoň jedno hlášení.

Kritérium prodejnosti (návrh plánu): tři různí agenti zvládnou všechna zadání bez `fail` dva týdny po sobě.
