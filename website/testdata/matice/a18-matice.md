# Matice příkazů A18 – text × GUI × API (CLI / MCP)

Vlna 25, stopa a18. Generováno `node scripts/cad-a18-matrix.mjs` z naměřených výsledků
(`testdata/matice/a18-{text,api,gui,inventory}.json`). Jen syntetické díly.

Každá buňka porovnává **výsledek**, ne jen nepřítomnost chyby: objem (rel. 1e-6), obálku (1e-2 mm), počet ploch,
hran, těles a strom prvků (typy v pořadí) s referencí kanonického českého zápisu. MCP odpovídá úsporným protokolem
(rozpočet 2048 B bez lidských detailů) – tam se objem porovná v přesnosti tisku (cm³ na 3 desetinná místa), obálka
ze `min=`/`max=` a místo typů stromu jeho délka (`feat=`). Sloupec „překlep ✗“ = překlep musí skončit ✗ s radou
a strom musí zůstat beze změny (nikdy tiše jiný výsledek).

## Modelovací příkazy (66 scénářů × 9 cest)

Vyplněno 591/591 buněk (100.0 %), zelených 591/591 (100.0 %); 3 buněk zdůvodněně neaplikovatelných (mimo jmenovatel, viz níže).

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
| závit (kosmetický) | `závit M20 délka 20` | ✓ | ✓ | ✓ | ✓ 2 | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 9424.778 · 3/3 · 1 · cylinder,thread |
| díra se závitem | `díra závit M8 hloubka 12 v 20 15` | ✓ | ✓ | ✓ | ✓ 2 | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 23539.467 · 8/17 · 1 · box,hole |
| prvek nápověda (model beze změny) | `prvek nápověda split` | ✓ | ✓ | ✓ | ✓ 2 | ✓ | n/a | ✓ | ✓ 3 | ✓ 3 | 1000.000 · 6/12 · 1 · box |
| zaoblit eliptické | `zaoblit eliptické 4 2 hrany horní` | ✓ | ✓ | ✓ | ✓ 2 | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 11771.917 · 10/20 · 1 · box,fillet |
| zaoblit roh (skica) | `zaoblit roh e1 e2 5 ⏎ vysunout 10` | ✓ | ✓ | ✓ | ✓ | ✓ | n/a | ✓ | ✓ 3 | ✓ 3 | 7946.350 · 7/15 · 1 · sketch,extrude |
| srazit roh (skica) | `srazit roh e1 e2 5 ⏎ vysunout 10` | ✓ | ✓ | ✓ | ✓ | ✓ | n/a | ✓ | ✓ 3 | ✓ 3 | 7875.000 · 7/15 · 1 · sketch,extrude |
| úkos | `úkos 3 plochy boční` | ✓ | ✓ | ✓ | ✓ 2 | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 22561.879 · 6/12 · 1 · box,draft |
| zrcadlit podle plochy | `zrcadlit plocha F1` | ✓ | ✓ | ✓ | ✓ | ✓ 2 | ✓ | ✓ | ✓ 3 | ✓ 3 | 4000.000 · 6/12 · 1 · box,mirror |
| text (nápis) | `text "AB" výška 10 hloubka 1 v 5 5` | ✓ | ✓ | ✓ | ✓ 2 | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 4048.267 · 46/118 · 1 · box,text |
| těleso N (cílové těleso) | `těleso 2 ⏎ zaoblit 1 hrany svislé` | ✓ | ✓ | ✓ | ✓ 2 | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 3991.416 · 16/36 · 2 · box,copyBody,fillet |
| sloučit tělesa | `sloučit 1 2` | ✓ | ✓ | ✓ | ✓ 2 | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 3000.000 · 6/12 · 1 · box,copyBody,combine |
| rozříznout (Split) | `rozříznout YZ odsazení 15` | ✓ | ✓ | ✓ | ✓ 3 | ✓ 2 | ✓ | ✓ | ✓ 3 | ✓ 3 | 3000.000 · 6/12 · 1 · box,split |
| žebro | `prvek rib sketchId=$last thickness=4 direction=inPlane` | ✓ | ✓ | ✓ | ✓ 2 | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 104800.000 · 11/24 · 1 · box,sketch,rib |
| pružina tlačná | `pružina tlačná d 2 De 20 L0 50 n 8` | ✓ | ✓ | ✓ | ✓ 2 | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 1706.579 · 9/19 · 1 · ext |
| zaoblit se setbackem | `zaoblit 3 hrany vše setback 5` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 23309.704 · 26/72 · 1 · box,fillet |
| úkos s dělicí křivkou | `úkos 3 plochy boční dělicí "Skica 1"` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 23273.615 · 10/20 · 1 · box,sketch,draft |
| vytáhnout plochu | `prvek pushPull distance=5 faces=horní` | ✓ | ✓ | ✓ | ✓ 2 | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 30000.000 · 6/12 · 1 · box,pushPull |
| odsadit plochu | `prvek offsetFace distance=0,5 faces=válcové` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 22727.655 · 7/15 · 1 · box,hole,offsetFace |
| odstranit plochu | `prvek deleteFace faces=válcové` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 24000.000 · 6/12 · 1 · box,hole,deleteFace |
| zesílit plochu | `prvek thicken thickness=2 faces=horní` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 26400.000 · 6/12 · 1 · box,thicken |
| smazat poslední prvek | `smazat poslední` | ✓ | ✓ | ✓ | ✓ 2 | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 24000.000 · 6/12 · 1 · box |
| pomocná rovina + skica na ní | `prvek datum origin=0;0;20 ⏎ skica rovina "Rovina 1": obdélník 10 10 ⏎ vysunout 5` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 24500.000 · 12/28 · 1 · box,datum,sketch,extrude |
| pomocná osa | `prvek datumAxis def={"kind":"global","axis":"Z"} length=100` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 24000.000 · 6/12 · 1 · box,datumAxis |
| pomocný bod | `prvek datumPoint ref={"kind":"vertex","index":0}` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 24000.000 · 6/12 · 1 · box,datumPoint |
| souřadný systém | `prvek csys origin={"kind":"csys"} xDir={"kind":"axis","axis":"X"} zDir={"kind":"axis","axis":"Z"} size=50` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 24000.000 · 6/12 · 1 · box,csys |
| normálie z knihovny | `normálie M8x30` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 2427.866 · 45/96 · 1 · cylinder,sketch,extrude,chamfer,cylinder,cone,thread |
| skica XZ | `skica XZ: obdélník 40 20 ⏎ vysunout 10` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 8000.000 · 6/12 · 1 · sketch,extrude |
| skica YZ | `skica YZ: obdélník 40 20 ⏎ vysunout 10` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 8000.000 · 6/12 · 1 · sketch,extrude |
| skica XY s odsazením | `skica XY odsazení 20: obdélník 40 20 ⏎ vysunout 10` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 8000.000 · 6/12 · 1 · sketch,extrude |
| skica XZ s odsazením | `skica XZ odsazení 20: obdélník 40 20 ⏎ vysunout 10` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 8000.000 · 6/12 · 1 · sketch,extrude |
| skica YZ s odsazením | `skica YZ odsazení 20: obdélník 40 20 ⏎ vysunout 10` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 8000.000 · 6/12 · 1 · sketch,extrude |
| skica na ploše | `skica plocha horní: obdélník 10 10 ⏎ vysunout 5` | ✓ | ✓ | ✓ | ✓ 2 | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 12500.000 · 11/24 · 1 · box,sketch,extrude |
| skica rovnoběžně s plochou | `skica plocha horní odsazení 10: obdélník 10 10 ⏎ vysunout 5` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 12500.000 · 12/24 · 2 · box,sketch,extrude |
| skica na střední rovině 2 ploch | `skica plocha horní odsazení -10: obdélník 60 10 ⏎ vysunout 5` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 25000.000 · 16/36 · 1 · box,sketch,extrude |
| zaoblení řetězce | `prvek adv.chainFillet edges=horní radius=2` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 11882.891 · 10/20 · 1 · box,ext |
| úkos od dělicí roviny | `prvek adv.partingDraft angle=2 plane=XY` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 11757.181 · 6/12 · 1 · box,ext |
| zrcadlit prvky | `prvek adv.mirrorFeatures all=ano plane=YZ` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 4000.000 · 12/24 · 2 · box,ext |
| měřítko v bodě | `prvek adv.scaleAbout factor=1,5` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 40500.000 · 6/12 · 1 · box,ext |
| znovu použít nástroj | `prvek adv.combineTool feature=$last mode=cut` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 11803.650 · 7/15 · 1 · box,cylinder,ext |
| zkrut | `prvek adv.twist sketch=$last height=30 angle=45` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 6000.002 · 6/12 · 1 · sketch,ext |
| kopule | `prvek adv.dome faces=horní height=8` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 15769.911 · 8/18 · 1 · box,ext |
| text na válci | `prvek adv.textOnCyl faces=válcové text="A1" size=5` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 28270.080 · 24/57 · 1 · cylinder,ext |
| lem / drážka | `prvek adv.lipGroove faces=horní kind=groove width=3` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 11232.000 · 11/24 · 1 · box,ext |
| čelní ozubené kolo | `prvek gear.spur m=2 z=24 b=20 bore=20` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ 3 | ✓ 3 | 29465.209 · 148/438 · 1 · ext |

### Zdůvodněně neaplikovatelné buňky

- `prvek-napoveda` · GUI – nápověda polí prvku nemá tlačítko karty Tvorba – v GUI ji dává mikronávod tlačítka (help/tips, kontrolu úplnosti hlídá help/tips.test.ts); měří se, že model zůstane beze změny
- `zaoblit-roh` · GUI – nástroj skicáře (okno skici, kategorie skica) – ne tlačítko karty Tvorba; text skicáře = klik hlídá agent-sketch-text.test.ts (stejné jádro sketch-tools)
- `srazit-roh` · GUI – nástroj skicáře (okno skici, kategorie skica) – ne tlačítko karty Tvorba; text skicáře = klik hlídá agent-sketch-text.test.ts

### Další kontroly GUI v e2e (mimo scénáře)

- `F6-splitBodies` ✓ – výchozí Poloha roviny (Z) = 5, chybových hlášek 0
- `F6-split` ✓ – výchozí Poloha roviny (Z) = 5, chybových hlášek 0
- `FC` ✓ – faceColor + menu:faceColor/* · doc.faceColors {"0":"#e03930"} = {"0":"#e03930"}
- `FC-reset` ✓ – menu:faceColor/reset · doc.faceColors {} = {}

Všechny buňky prošly.

## Inventář (vytažený z kódu, `src/cad/w25a18/inventory.ts`)

- hlavy textových příkazů 3D (AGENT_COMMANDS): **336** – podle kategorie: výkres 67, model 38, skica 37, model-speciální 35, sestava 27, úpravy 22, pohyb 20, soubor 12, kontrola 12, zakázka 11, zobrazení 10, podklad 10, analýza 8, dokument 6, nastavení 6, 2d 5, forma 4, nápověda 3, plochy 3
- z toho modelovacích hlav: **38**, se scénářem matice **38** (100.0 %); bez scénáře (vedené mezery):
  - žádné
- příkazy 2D výkresu: **107** (kategorie 2d; pokryty src/cad/draft/*.test.ts)
- ovládací prvky 3D (TIP_MANIFEST) + klávesové zkratky: **386** – skica 86, model 64, sestava 48, zobrazení 33, model-speciální 33, výkres 32, soubor 24, plochy 24, kontrola 21, úpravy 14, klávesa 7
- prvky karty Tvorba: **64**, se scénářem GUI e2e **58** (90.6 %); ostatní s důvodem v `src/cad/w25a18/classes.ts` (GUI_MODEL):
  - `faceColor` – barva plochy – jen vzhled bez geometrie, CLI app-only; GUI = window.mncad ověřuje e2e cad-w25-a18 blok FC
  - `menu:sketch/pts` – rovina ze 3 vybraných vrcholů – textový jazyk nemá hlavu pro rovinu třemi body (skica bere XY|XZ|YZ, plochu nebo pomocnou rovinu), takže parita text = GUI není definovaná; stejná rovina je dosažitelná přes `pomocná rovina` + `skica rovina "…"` (scénář datum)
  - `menu:faceColor/*` – položky palety Barva plochy – jen vzhled, CLI app-only; GUI = window.mncad ověřuje e2e cad-w25-a18 blok FC (● Červená)
  - `menu:faceColor/reset` – Výchozí barva – jen vzhled, CLI app-only; GUI = window.mncad ověřuje e2e cad-w25-a18 blok FC-reset
  - `menu:sketch/*` – nabídka Skica je jen rozcestník – sama nic nevytváří; každá její položka má vlastní řádek výše
  - `gear.pair` – soukolí vytváří dvě nové záložky dílů a sestavu – výsledkem není jeden díl s měřitelným objemem v aktivní záložce, takže metriky matice nejsou srovnatelné; soukolí kryje agent-gears.test.ts a scénář gear-spur (stejný generátor kola)
- tlačítka pásu 2D výkresu: **110** (každé má návod s příkazem, který draft-tips.test.ts spouští)

Přibude-li příkaz nebo tlačítko, `src/cad/w25a18/a18-inventory.test.ts` spadne, dokud není zařazen
(`classes.ts`) a snímek obnoven (`A18_WRITE=1`); modelovací hlava navíc potřebuje scénář nebo vedenou mezeru.
