# CAD vlna 26 – stopa `vykres` (V26-01 až 10, zbytek N19-16, N22-05/06/07/10, Q26-01/03, AU26-12)

Celý strojařský list: `výkres auto [A4|A3|A2|A1]` (EN `drawing auto`, DE `zeichnung auto`) = tlačítko **Výkres auto** v panelu
listu. Panel volá týž textový příkaz, takže list z menu a z příkazu je stejný. Kód: `website/src/cad/w26vykres/`,
panel `website/src/components/cad/w26-drawing-auto.tsx`.

| Bod | Stav | Test (vše `website/src/cad/w26vykres/`) | Soubor | GUI: cesta v menu + e2e |
|---|---|---|---|---|
| V26-01 formát, měřítko ISO 5455; AU26-12 dlouhý díl podélně | hotovo | `serie.test.ts` (30 dílů: ≥ 80 % A4/A3, 0 překryvů, měřítko z řady), `etalon.test.ts` | `plan.ts`, `auto.ts`, `frame-gap.ts` (kóta u rámu → posun celé skupiny pohledů, `výkres skupina dx dy`) | Výkres → panel listu → **Výkres auto**, formát výběrem; otočení „Bokem“ – e2e 01, 05 |
| V26-02 detaily drobných prvků | hotovo | `nalezy.test.ts` (zápich 1,1 mm; hřídel se třemi zápichy) | `details.ts`, `dim-complete.ts` | Výkres auto; panel „Detailní pohledy“ – měřítko výběrem – e2e 04 |
| V26-03 měřítka u pohledů, menší 3D náhled | hotovo | `etalon.test.ts`, `serie.test.ts` | `free.ts`, `drawing.ts` (`isoAt`) | panel „Pohledy“ → „Menší 3D náhled do volného místa“; „Opravit“ u nálezu – e2e 03 |
| V26-04 promítání, řez místo skrytých hran | hotovo | `etalon.test.ts`, `serie.test.ts` (0 porušení) | `plan.ts`, `score.ts` | Výkres auto; „Kreslit řez místo pohledu ze stejného směru“ – e2e 01 (hlavní pohled v řezu) |
| V26-05 drsnost, povrch, tepelné zpracování | hotovo | `nalezy.test.ts`, `treatment.test.ts` (razítko ze zadání, −5 za chybějící údaj), `fit-callout.test.ts` (drsnost u popisu díry), `plane-surface.test.ts` (dosedací a těsnicí roviny označené v modelu) | `surface.ts`, `plane-surface.ts`, `proposals.ts`, `treatment.ts` | „Potvrdit návrhy“, „Obecná drsnost u razítka“; pole razítka Tepelné zpracování / Povrchová úprava – e2e 02; `cad-w27-vykres` 03 |
| V26-06 razítko, „?“ | hotovo | `nalezy.test.ts` | `proposals.ts` | oddíl Razítko → Číslo výkresu nahradí „?“ – e2e 01, 06 |
| V26-07 kótování, zápichy DIN 509 / DIN 76 | hotovo | `etalon.test.ts`, `serie.test.ts`, `undercut.test.ts`, `norm-kernel.test.ts` | `dim-complete.ts`, `undercut.ts`, `drawing.ts` | Výkres auto |
| V26-08 styl čar a písma | hotovo | `nalezy.test.ts` (2 : 1 ze zpětně čteného PDF) | `drawing-readback.ts`, `score.ts` | součást „Ohodnotit list“ – e2e 03 |
| V26-09 etalon a skóre | hotovo | `etalon.test.ts` (23 dílů, každý ≥ 95), `nalezy.test.ts` (špatný list < 90), `norm-kernel.test.ts` (každá vada z prohlídky = nález a srážka) | `etalon.ts`, `score.ts`, `norm.ts`, `score-sheet.ts` | „Ohodnotit list (0–100)“ – e2e 03 |
| V26-10 jeden příkaz, příkaz opravy u nálezu | hotovo | `fixes.test.ts` (každý nabízený příkaz projde) | `score.ts`, `engine/ops/handover.ts`, `agent-guide.ts`, `agent-cheatsheet.ts` | „Opravit“ u nálezu – e2e 03 |
| N19-16 složitý rotační díl, kolize s id | hotovo | `nalezy.test.ts`, `collisions.test.ts` (id obou objektů, provedený přesun kolizi odstraní) | `details.ts`, `auto.ts`, `collisions.ts` | Výkres auto; text kolize v panelu listu |
| N22-05 počty tolerancí, prázdný rozsah, min/max vůle | hotovo | `nalezy.test.ts` | `tol-count.ts` | „Kontrola kót – co chybí“ → počty tolerancí – e2e 06 |
| N22-06 výjimka z R10 s důvodem | hotovo | `nalezy.test.ts` | `tol-why.ts`, `drawing-tolrules.ts` | Tol. u kóty → „Proč platí číselná tolerance“ – e2e 06 |
| N22-07 souosý vývrt není duplicita | hotovo | `nalezy.test.ts` | `drawing-sheetcheck.ts` | kontrola běží sama, vlastní cestu nemá |
| N22-10 místo pro text tolerance | hotovo (po zadání tolerance `výkres auto` znovu) | `fit-callout.test.ts`, `nalezy.test.ts` | `drawing-symbols.ts`, `drawing-dims-clear.ts`, `auto.ts` | Tol. u kóty → Výkres auto |
| Q26-01 šikmé díry, stupňovité vývrty | hotovo | `skew.test.ts` | `auto.ts`, `plan.ts`, `dim-angles.ts` | Výkres auto |
| Q26-03 soustředné průměry, středy oblouků | hotovo jen strážním testem – na syntetických dílech se nález neopakuje, oprava kódu nebyla | `centers.test.ts` | – | Výkres auto |
| Dávka A 1–4, B 5–11 (prohlídka ukázek) | hotovo | `norm-kernel.test.ts` | `norm.ts`, `uncut.ts`, `step-cut.ts`, `thread-marks.ts` | Řez komponenty: panel komponenty – e2e 09; lomený řez „Opravit“ – e2e 08 |
| N22-08 výkres sestavy | hotovo | `asm-sheet.test.ts` | `asm-items.ts`, `check-preview.ts` | panel listu → **Připojit výkresy dílů**, **Náhled jen pro kontrolu** – e2e 10 |
| N22-09 stejný díl ve více polohách | hotovo | `congruent.test.ts`, `same-parts.test.ts` | `congruent.ts`, `same-parts.ts`, `turn-doc.ts` | Sestava → **Stejné díly** – e2e 11 |
| N20-10 2D list starší než model | hotovo (jen upozornění) | `draft-source.test.ts` | `draft-source.ts`, `draft/ui-source.tsx` | 2D → Výstup → **Zdrojový model** a štítek ve stavovém řádku – e2e 12 |
| N19-20 nesoulad tisku 2D | hotovo (původ viz CAD-W26-VYROBA.md) | `w25vykres19/plot-note.test.ts` | `plot-check.ts`, `draft/ui-layout.tsx` | 2D → Výstup → **Tisk / PDF** – e2e 12; `cad-w27-vykres` 04 |
| N21-03 limit odkazů na list | hotovo | `leaders-per-sheet.test.ts` | `drawing-notes-rules.ts` | kontrola běží sama |
| N21-04 R/Ø v blocích a z papíru do modelu | hotovo | `w26pohyb/radius-label.test.ts` | `radius-label.ts` | kontrola běží sama |
| N20-11 hmotnost sestavy proti předloze | hotovo | `w26pohyb/ref-mass.test.ts` | `asm-mass.ts` | protokol v panelu předlohy |
| Žebro, šikmá díra na rotačním dílu, R oka, odkaz mimo díry, místo pro úchylky | hotovo | `ribs.test.ts`, `skew.test.ts`, `follow-up.test.ts` | `ribs.ts`, `leader-hole.ts`, `drawing-dims-clear.ts` | Výkres auto / Dokótovat |

## Nové textové příkazy a jejich tlačítka (pro `w26menu/command-paths.test.ts`)

Všechny jsou v zobrazení Výkres, v panelu listu.

| Příkaz | Tlačítko | e2e |
|---|---|---|
| `výkres auto [A4…A1]` | **Výkres auto** + výběr formátu | 01 |
| `výkres hodnocení` | **Ohodnotit list (0–100)** | 03 |
| `výkres drsnost potvrdit` | **Potvrdit návrhy** | 02 |
| `výkres náhled auto` / `náhled 1:2 v x y` | Pohledy → **Menší 3D náhled do volného místa** | 03 |
| `výkres skupina dx dy` | Pohledy → **Posun všech pohledů** (šipky, 5 mm) | 07 |
| `výkres řez … místo předního` | Řez → **Kreslit řez místo pohledu ze stejného směru** | bez samostatného kroku |
| `výkres auto lomený řez` | **Opravit** u nálezu „řez neukazuje díry“ | 08 |
| `sestava komponenta "X" řez ano\|ne\|auto` | panel komponenty → **Řez výkresu podél osy** | 09 |
| `sestava stejné díly [sjednotit]` | Sestava → **Stejné díly** | 11 |
| `2d zdroj ["model" \| potvrdit \| zrušit]` | 2D → Výstup → **Zdrojový model** | 12 |
| důvod číselné tolerance (N22-06) | Tol. u kóty → **Proč platí číselná tolerance** | 06 |

## Sestava po podsestavách (V26-11)

`výkres kusovník podsestavy|díly` (volba listu `bomLevel`), v okně výkresu panel „Pozice a překryvy“ › „Řádky a pozice“.

- `w26podsestavy/bom-level.ts`: `drawExtras` dává `atLevel(úroveň)`, `sheetMeta` vybere kusovník i pozice podle listu. Totéž CSV, protokol
  předlohy a kontrolní náhled. Bez volby se nic nemění. Volba platí pro všechny listy výkresu včetně listu „Kusovník“.
- Řádek podsestavy: název, číslo (komponenta, vlastnosti, razítko jejího listu), počet, hmotnost 1 ks. Podsestava s dílem bez známé
  hmotnosti hmotnost neuvede.
- `w26podsestavy/sub-sheets.ts`: `výkres připojit díly` připojí i listy podsestav (jen při shodné geometrii a revizi). `sestava obnovit vše`
  podsestavy dál nemění.
- `výkresy dílů` (i `plán`) založí listy podsestav, nejdřív nejhlubší. List po podsestavách bez jejich výkresu = `drawing.asm-incomplete`.
- Zkoušky: `w26podsestavy/podsestavy.test.ts`, `e2e/cad-w26-podsestavy.e2e.cjs` (PC i telefon).
- Zkušební nástroj ze dvou skupin: po podsestavách 2 pozice (5,48 + 3,81 = 9,3 kg jako razítko), po dílech 7 pozic, 0 překryvů, 0 křížení;
  PDF dokumentu má hlavní list, kusovník, 2 podsestavy a 7 dílů.

## Co zbývá

- **V26-05**: ze samotného tvaru se dosedací a těsnicí plocha nepozná (drážka O-kroužku vypadá jako zápich, dotyk dílů v sestavě nemusí být
  dosedací plocha). Vlastní drsnost dostane jen rovina označená v modelu: základna, funkční plocha, nebo popis / podmínka „těsnicí“, „dosedací“.
  Není-li na listu čisté místo, značka se nevloží a hláška ji vypíše k ručnímu doplnění. Válce jen s uložením, jako dosud.
- **N22-10**: malý díl ve 2 : 1 na A4 s mnoha popisy nemusí mít místo na 3D náhled (−4 body); menší měřítko se zvolí samo jen u dílu bez
  vlastních drsností.
- **N22-08**: u přeplněného listu může odkaz pozice křížit jiný díl (ukázka se 3 podsestavami: 97 bodů).
- **N22-09**: normálie, nakupované díly a pružiny se neporovnávají; díly s vazbou na hranu nebo vrchol a díly s jiným číslem nebo
  materiálem zůstanou samostatné a vypíšou se. Totéž těleso s jinak rozdělenými plochami se nepozná. Díl otočený jinak než posledními
  prvky historie dostane prvky otočení a jeho kóty z historie kontrola úplnosti nemusí najít.
- **N20-10**: list si model pamatuje podle názvu otevřené záložky; zavřený model se hlásí jako „nejde porovnat“.
- Pořadí pozic (V26-11, vlna 27): pozice se řadí po směru hodin kolem pohledu, nebo v jedné řadě (`drawing-balloons.ts`,
  `w26podsestavy/ring-order.ts`). Kde by čistá řada křížila kótu nebo cizí díl, zůstane původní rozmístění a −3 body v hodnocení
  (sestavy se svislým sloupkem dílů a kótou výšky na téže straně).
- Opraveno 26. 12.: `výkres auto` volil pro skupinu 200 × 120 mm list A1, protože nadpis řezu „A–A“ ležel na středicí značce rámu. Pohledy se teď posunou a stačí A4 1:2 (`auto.ts`, `shifted`).
- Opraveno ve vlně 27: totéž u skupin s deskou 90 × 200 a 400 × 150 mm (nadpis řezu se odsune vedle středicí značky, odkaz pozice smí být
  delší, než by křížil kótu) – A1 1:1 → A3 1:2. Testy `w26podsestavy/ring-order.test.ts`, e2e `cad-w27-vykres` 01.

## Změny chování

- `výkres z modelu` bez formátu a řezu kreslí list přes `výkres auto` (dřív vždy A3). Se zadaným formátem / řezem beze změny.
  Díra, která těleso nezměnila (druhá na stejném místě), list zastaví hláškou.
- Kóta v detailu se počítá do úplnosti kót (R8); dřív ji `výkres dokótovat` přidal do pohledu znovu.
- `sheetOverlaps` a rozmístění kót vidí i čáru řezu A–A.
- Svislé kóty se čtou zprava s textem vlevo (ISO 129-1).
- `předat` s jakýmkoli otevřeným bodem není HOTOVO v žádném jazyce. Dřív česky hlásilo HOTOVO i s bodem „K POTVRZENÍ (návrh …)“.
- `předat` hlásí díru, která těleso nezměnila, jako otevřený bod.
- `výkres auto` nezávisí na předchozím listu: vygenerované kóty bez ruční úpravy se nahradí, tolerance a vlastní kóty zůstanou.
- `výkres náhled auto` náhled i zapne. V GUI listu je teď „?“ v razítku a legenda kót k potvrzení jako v listu z příkazu.
- Funkční poloha určená jen osou souměrnosti je bez tolerance dál ✗ (R9c); výjimka platí jen pro souosou díru.
- Na výšku je patička „Rozměry v mm“ odsazená od rámu. Pozice v řezu sestavy ukazuje na viditelnou část dílu.
- Zlatý snímek `44-help-search`: jen nový text taháku. Test `overlap-layout-fix` (měřítko 1:2): řada děr má jednu kótu, očekávání
  změněno s komentářem.
- Navržené hodnoty (drsnost, prázdné buňky razítka „?“) drží výstup ve stavu K POTVRZENÍ, dokud je člověk nepotvrdí (R23).
- Materiál v razítku je jen značka bez přívlastku; úchylky stojí nad sebou, dřív „(+0,021/0)“.
- Délky hřídele se kótují od čel, shodné průměry jako „2× Ø“, zápich jako „šířka × průměr“ nebo „DIN 509-…“, když sedí všechny rozměry.
- Žebro dílu se v podélném řezu nešrafuje (`ribs.ts`, `ribs.test.ts`). Díra ústící do osazení pod vrchem dílu už nevede k pohledu zespodu.
- Plné hřídele, čepy, šrouby, matice, podložky a kolíky se v podélném řezu sestavy nešrafují.
- Prázdné buňky razítka pro tepelné zpracování, tvrdost a povrch vyplní `výkres auto` doslova ze zadání zakázky.
- Kóta označená `doplní zákazník` se odsune, když by delší text překryl jiný prvek nebo rám.
- Hrana procházející znakem hloubky ↧ v popisu díry je překryv; dřív ji kontrola neviděla.
- Šipka popisu díry se při odsunutí přesadí na bližší stranu kružnice.
- Nový výkres v GUI si dál pamatuje obecné volby posledního listu, ale ne řezy, detaily, posuny a funkční rozměry jiného dílu (`remember.ts`).
- Výtah předlohy z PDF čte úchylky psané nad sebou jako toleranci kóty, ne jako další kótu „0“ (`stacked-devs.ts`).
- Rámeček tolerance a poznámka hledají nejdřív místo mimo hrany dílu.
- Žebro má v kontrole kót tloušťku a výšku; vnější průměr nebo R oka souosé s dírou se vyžadují také, proto roste počet velikostí.
- Šikmá díra na rotačním dílu se kótuje od osy. Řady kót mají rozestup nejméně 5 mm.
- Číselné úchylky v popisu díry stojí nad sebou. Po zadání tolerance se kóty v okolí přerovnají samy, bez nového `výkres auto`.
- Popis dotýkající se čáry je překryv přísněji než dřív; odkaz popisu se vyhne jiné díře i při `výkres dokótovat`.
- Limit 8 odkazů platí na list (popisy z modelu se počítají na každém). Limit 5 řádků volného textu se nemění.
- `2d stav`, tisk a export 2D listu se zdrojovým modelem hlásí ⚠ `draft.outdated`, když se model změnil.
- Kontrola popisků R/Ø vidí i bloky a výřezy, takže u starších 2D výkresů může přibýt ⚠ `draft.radius-label`.
- Hmotnost sestavy s nepotvrzenou hustotou dílu nebo s dílem bez hmotnosti už v protokolu předlohy není SHODA. Razítko beze změny.
- Pozice sestavy se rozdělují do všech pohledů tak, aby odkaz nevedl přes cizí díl (N22-08). Podle toho jsou upravené zlaté snímky
  `79b-drawing-balloons` a `79f-balloons-100-a1` (v obou dál 0 křížení, 0 nevešlo se; list se 100 pozicemi prohlédnut).
- Sloupec kusovníku na listu se jmenuje „Hmotnost/ks“ (dřív „Hmotnost“, hodnota byla vždy na 1 kus).
- `výkresy dílů` zakládá i listy podsestav; `výkres připojit díly` a `výkres auto` sestavy připojí i je.
- Řádek podsestavy na listu nese jen název, druh „podsestava“ je ve sloupci materiálu.
- Vlna 27 (VM27-01 až 09): výkres má pás s velkými ikonami a klik na pohled, kótu nebo značku otevře jeho nastavení. Pohledy mají vlastní
  měřítko, posun a výřez, ISO natočení a vzhled, detail i oknem. Kóta má druh, tvar tolerance se znaménkem na klik a počet míst;
  ručně jde vložit svar a stav hrany. Změny modelu jsou na listu označené. Přehled je v `CAD-W27-VYKRES-ANALYZA.md`.
- Ručně umístěný pomocný pohled nevyjede z rámu listu a po změně měřítka nezůstane ležet přes jiný pohled.
