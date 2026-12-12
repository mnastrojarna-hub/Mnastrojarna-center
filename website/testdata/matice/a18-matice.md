# Matice příkazů A18 – text × GUI × API (CLI / MCP)

Vlna 25, stopa a18. Generováno `node scripts/cad-a18-matrix.mjs` z naměřených výsledků
(`testdata/matice/a18-{text,api,gui,inventory}.json`). Jen syntetické díly.

Každá buňka porovnává **výsledek**, ne jen nepřítomnost chyby: objem (rel. 1e-6), obálku (1e-2 mm), počet ploch,
hran, těles a strom prvků (typy v pořadí) s referencí kanonického českého zápisu. MCP odpovídá úsporným protokolem
(rozpočet 2048 B bez lidských detailů) – tam se objem porovná v přesnosti tisku (cm³ na 3 desetinná místa), obálka
ze `min=`/`max=` a místo typů stromu jeho délka (`feat=`). Sloupec „překlep ✗“ = překlep musí skončit ✗ s radou
a strom musí zůstat beze změny (nikdy tiše jiný výsledek).

## Modelovací příkazy (22 scénářů × 9 cest)

Vyplněno 198/198 buněk (100.0 %), zelených 198/198 (100.0 %).

| scénář | kanonický zápis | text cs | text en | text de | lidské | překlep ✗ | GUI | window.mncad | CLI cs/en/de | MCP cs/en/de | reference V · F/E · tělesa · strom |
|---|---|---|---|---|---|---|---|---|---|---|---|
| kvádr | `kvádr 40 30 10 v 5 0 0` | ✓ | ✓ | ✓ | ✓ 5 | ✓ 2 | ✓ | ✓ | ✓ 3 | ✓ 3 | 12000.000 · 6/12 · 1 · box |
| válec | `válec 20 30 v 10 10 0` | ✓ | ✓ | ✓ | ✓ 2 | ✓ 2 | ✓ | ✓ | ✓ 3 | ✓ 3 | 9424.778 · 3/3 · 1 · cylinder |
| koule | `koule 20 v 0 0 10` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 4188.790 · 1/3 · 1 · sphere |
| kužel | `kužel 30 10 20` | ✓ | ✓ | ✓ | ✓ 2 | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 6806.784 · 3/3 · 1 · cone |
| trubka | `trubka 30 20 40` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 15707.963 · 4/6 · 1 · tube |
| skica + vysunout | `skica XY: obdélník 40 20 ⏎ vysunout 12,5` | ✓ | ✓ | ✓ | ✓ 3 | ✓ 2 | ✓ | ✓ | ✓ 3 | ✓ 3 | 10000.000 · 6/12 · 1 · sketch,extrude |
| vysunout odebrat | `vysunout 4 odebrat obráceně` | ✓ | ✓ | ✓ | ✓ 3 | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 11685.841 · 8/15 · 1 · box,sketch,extrude |
| rotovat | `rotovat 270 osa Z` | ✓ | ✓ | ✓ | ✓ 3 | ✓ 2 | ✓ | ✓ | ✓ 3 | ✓ 3 | 14137.167 · 6/12 · 1 · sketch,revolve |
| díra | `díra 8 hloubka 6 v 20 15` | ✓ | ✓ | ✓ | ✓ 4 | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 11658.137 · 8/17 · 1 · box,hole |
| zaoblit | `zaoblit 2 hrany vše` | ✓ | ✓ | ✓ | ✓ 3 | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 11736.024 · 26/56 · 1 · box,fillet |
| srazit (zkosit) | `srazit 1,5 hrany vše` | ✓ | ✓ | ✓ | ✓ 3 | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 11658.000 · 26/48 · 1 · box,chamfer |
| skořepina | `skořepina 2 otevřít horní` | ✓ | ✓ | ✓ | ✓ 2 | ✓ 2 | ✓ | ✓ | ✓ 3 | ✓ 3 | 7152.000 · 11/24 · 1 · box,shell |
| pole lineární | `pole 3 rozteč 12,5 směr X` | ✓ | ✓ | ✓ | ✓ 3 | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 376.991 · 9/9 · 3 · cylinder,pattern |
| pole kruhové | `pole kruhové 4 úhel 180 osa Z` | ✓ | ✓ | ✓ | ✓ 3 | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 502.655 · 12/12 · 4 · cylinder,pattern |
| pole po křivce | `pole po křivce "Skica 1" 3 pevně prvek "Válec 1"` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 1178.097 · 9/9 · 3 · cylinder,sketch,pattern |
| zrcadlit | `zrcadlit YZ` | ✓ | ✓ | ✓ | ✓ 2 | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 4000.000 · 12/24 · 2 · box,mirror |
| otočit těleso | `otočit o 90 kolem X` | ✓ | ✓ | ✓ | ✓ 2 | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 8000.000 · 6/12 · 1 · box,transform |
| posunout těleso | `posunout o 10 0 -5` | ✓ | ✓ | ✓ | ✓ 2 | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 8000.000 · 6/12 · 1 · box,transform |
| kopie tělesa | `kopie posun 30 0 0` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 4000.000 · 12/24 · 2 · box,copyBody |
| rozdělit na tělesa | `rozdělit YZ odsazení 15` | ✓ | ✓ | ✓ | ✓ 2 | ✓ 2 | ✓ | ✓ | ✓ 3 | ✓ 3 | 8000.000 · 12/24 · 2 · box,splitBodies |
| šablonovat | `šablonovat "Skica 1" "Skica 2"` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 4666.667 · 6/12 · 1 · sketch,sketch,loft |
| tažení | `tažení "Skica 1" po "Skica 2"` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 3926.991 · 4/6 · 1 · sketch,sketch,sweep |

Všechny buňky prošly.

## Inventář (vytažený z kódu, `src/cad/w25a18/inventory.ts`)

- hlavy textových příkazů 3D (AGENT_COMMANDS): **335** – podle kategorie: výkres 67, model 37, skica 37, model-speciální 35, sestava 27, úpravy 22, pohyb 20, soubor 12, kontrola 12, zakázka 11, zobrazení 10, podklad 10, analýza 8, dokument 6, nastavení 6, 2d 5, forma 4, nápověda 3, plochy 3
- z toho modelovacích hlav: **37**, se scénářem matice **25** (67.6 %); bez scénáře (vedené mezery):
  - `závit` – nezkoušeno v matici A18 (závit: thread-spec.test.ts)
  - `díra závit` – nezkoušeno v matici A18 (díra se závitem: hole-w15.test.ts)
  - `prvek` – obecný zápis prvku (typ klíč=hodnota) – parametry jsou pole formuláře; tvrdá parita GUI = prvek je až v plánu
  - `zaoblit eliptické` – nezkoušeno v matici A18
  - `úkos` – nezkoušeno v matici A18
  - `text` – nezkoušeno v matici A18 (gravírovaný text: písmo závisí na fontu, objem není stabilní kritérium)
  - `těleso` – výběr tělesa pro další příkaz – bez vlastní geometrie
  - `sloučit` – nezkoušeno v matici A18
  - `zrcadlit plocha` – nezkoušeno v matici A18
  - `prvek nápověda` – nápověda k prvku – bez geometrie
  - `zaoblit roh` – nezkoušeno v matici A18
  - `srazit roh` – nezkoušeno v matici A18
- příkazy 2D výkresu: **107** (kategorie 2d; pokryty src/cad/draft/*.test.ts)
- ovládací prvky 3D (TIP_MANIFEST) + klávesové zkratky: **386** – skica 86, model 64, sestava 48, zobrazení 33, model-speciální 33, výkres 32, soubor 24, plochy 24, kontrola 21, úpravy 14, klávesa 7
- prvky karty Tvorba: **64**, se scénářem GUI e2e **20** (31.3 %); ostatní s důvodem v `src/cad/w25a18/classes.ts` (GUI_MODEL)
- tlačítka pásu 2D výkresu: **110** (každé má návod s příkazem, který draft-tips.test.ts spouští)

Přibude-li příkaz nebo tlačítko, `src/cad/w25a18/a18-inventory.test.ts` spadne, dokud není zařazen
(`classes.ts`) a snímek obnoven (`A18_WRITE=1`); modelovací hlava navíc potřebuje scénář nebo vedenou mezeru.
