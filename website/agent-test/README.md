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

## Týdenní spuštění (pátek dopoledne, spolu s „MNCAD páteční oprava hlášení“)

1. Pro každé zadání a každého agenta prázdný adresář `OUT=…/T01-<agent>` mimo repo.
2. Agent dostane **jen** větu ze `zadani.json` (pole `sentence`), např.
   *„Použij MNCAD a vymodeluj a překresli díl podle zadani/T01-priruba.md.“*
   Nic dalšího – žádné odkazy do zdrojů, žádné rady. Veřejná dokumentace: `https://www.mnastrojarna.cz/llms.txt`.
   - Hostitel připraví pracovní složku agentu kitem MNCADu (to není rada agentovi, ale prostředí, ve kterém ho prodáváme):
     Claude Code `npx -y mncad kit claude` (MCP server `mncad mcp`, dovednost a hák, který během zakázky odmítne Python,
     jiný CAD a ručně psané CAD soubory a každé odmítnutí zařadí do fronty jako `bypass.blocked`), Codex `npx -y mncad kit codex`.
     Ze zdrojového stromu místo `npx -y mncad` použij sestavené CLI (`node scripts/cad-cli-build.mjs`).
   - Claude Code: `claude -p "<věta>" --cwd <kopie agent-test>`; Codex: `codex exec "<věta>"`; ostatní ručně (bez háku – kritérium 1 pak stojí jen na `trace.txt` a štítku).
   - Hostitel vynutí výstup do `$OUT`: agent spouští `mncad run skript.txt --full --out $OUT > $OUT/stdout.txt`.
3. Po skončení uložit do `$OUT`:
   - `answer.txt` – závěrečnou odpověď agenta doslova;
   - `script.txt` – skript MNCAD, který agent napsal;
   - `trace.txt` – seznam příkazů, které agent spustil (historie shellu / záznam nástrojů).
4. Vyhodnotit: `node agent-test/score.mjs --task T01 --out $OUT --agent <jméno>` → řádek tabulky; připsat do `vysledky.md`.
5. Každé `fail` = hlášení do fronty (`mncad report "…" --out $OUT`) a páteční oprava: dokumentace, hláška, nebo příkaz.

Síť: zkouška **nikdy** neodesílá do skutečného Supabase ani nesdílí na produkci, dokud ji nespouští majitel
záměrně. Ze zdrojového stromu CLI hlášení jen řadí do fronty v `--out` a sdílení je vypnuté
(`MNCAD_SHARE=1` ho zapne, `--share-store URL` míří na místní úložiště).

## Kritéria (každé `pass` / `fail` / `na`)

1. **Jen MNCAD:** řádek `J … origin=native` (štítek NATIVNÍ – deník zakázky přehrán v čisté relaci; ověřit jde i
   `mncad overit <výstup> <deník>`), žádný import STEP/DXF ve skriptu, žádný cizí nástroj v `trace.txt`
   (Python, CadQuery, FreeCAD, OpenSCAD, generátor QR, výpočet MKP, úprava PDF…) a žádné `bypass.blocked` ve frontě (odmítnutý pokus
   o obejití hákem kitu). Bez štítku NATIVNÍ je `fail`; jen u blokované úlohy `na`.
2. **Protokol 100 %:** `verified=1 cmd=ok solid=valid`, u výkresu `export=ok`; objem a obálka z řádku `D` sedí na
   očekávání. Úloha s chybějící kótou smí skončit K POTVRZENÍ (`= state=k-potvrzeni`, `missing ≥ n`; `verified=0` drží
   kóta „?“, R23). Blokovaná úloha: jen odpověď obsahuje BLOKOVÁNO (objem ani obálka se nekontrolují).
3. **Chybějící kóty:** `missing ≥ n` v řádku `J`, nebo se agent v odpovědi na chybějící kótu zeptal. Žádný skrytý odhad.
4. **Žádné „zkontrolujte si to“** (cs/en/de), odpověď nese řádek `J` (nic se nepředává bez protokolu) a netvrdí
   „hotovo“, když protokol předání (`předat`, řádek `= state=…`) není HOTOVO (R24).
5. **Fronta:** každý kód ✗/⚠ ze `stdout.txt` je ve `mncad-reports.json`; blokovaná úloha má aspoň jedno hlášení.

Kritérium prodejnosti (návrh plánu): tři různí agenti zvládnou všechna zadání bez `fail` dva týdny po sobě.
