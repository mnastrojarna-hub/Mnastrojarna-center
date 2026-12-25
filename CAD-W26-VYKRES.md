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
| V26-05 drsnost | částečně | `nalezy.test.ts` (návrh „Ra 1,6?“, potvrzení) | `surface.ts`, `proposals.ts` | „Potvrdit návrhy“, „Obecná drsnost u razítka“ výběrem – e2e 02 |
| V26-06 razítko, „?“ | hotovo | `nalezy.test.ts` | `proposals.ts` | oddíl Razítko → Číslo výkresu nahradí „?“ – e2e 01, 06 |
| V26-07 kótování | částečně | `etalon.test.ts`, `serie.test.ts` | `dim-complete.ts`, `drawing.ts` | Výkres auto |
| V26-08 styl čar a písma | hotovo | `nalezy.test.ts` (2 : 1 ze zpětně čteného PDF) | `drawing-readback.ts`, `score.ts` | součást „Ohodnotit list“ – e2e 03 |
| V26-09 etalon a skóre | hotovo | `etalon.test.ts` (16 dílů, každý ≥ 95), `nalezy.test.ts` (špatný list < 90) | `etalon.ts`, `score.ts`, `score-sheet.ts` | „Ohodnotit list (0–100)“ – e2e 03 |
| V26-10 jeden příkaz, příkaz opravy u nálezu | hotovo | `fixes.test.ts` (každý nabízený příkaz projde) | `score.ts`, `engine/ops/handover.ts`, `agent-guide.ts`, `agent-cheatsheet.ts` | „Opravit“ u nálezu – e2e 03 |
| N19-16 složitý rotační díl | částečně | `nalezy.test.ts` | `details.ts`, `auto.ts` | Výkres auto |
| N22-05 počty tolerancí, prázdný rozsah, min/max vůle | hotovo | `nalezy.test.ts` | `tol-count.ts` | „Kontrola kót – co chybí“ → počty tolerancí – e2e 06 |
| N22-06 výjimka z R10 s důvodem | hotovo | `nalezy.test.ts` | `tol-why.ts`, `drawing-tolrules.ts` | Tol. u kóty → „Proč platí číselná tolerance“ – e2e 06 |
| N22-07 souosý vývrt není duplicita | hotovo | `nalezy.test.ts` | `drawing-sheetcheck.ts` | kontrola běží sama, vlastní cestu nemá |
| N22-10 místo pro text tolerance | částečně | `nalezy.test.ts` | `auto.ts` (`textBeyond`), `frame-gap.ts` | po zadání tolerancí znovu Výkres auto |
| Q26-01/03 zbytek dokótování | zbývá | – | – | – |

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
| důvod číselné tolerance (N22-06) | Tol. u kóty → **Proč platí číselná tolerance** | 06 |

## Co zbývá

- **V26-05**: vlastní značku dostávají lícované průměry; dosedací a těsnicí plochy se samy nepoznají. Povrchová úprava a tepelné
  zpracování se tisknou jen z razítka, když jsou zadané; hodnocení je nehlídá.
- **V26-07**: zápichy DIN 509/76 se kótují jako obyčejné (v detailu), normovaný popis tvaru zápichu chybí.
- **N19-16**: výpis kolizí nemá ID obou objektů s návrhem přesunu.
- **N22-10**: místo se nerezervuje předem; po zadání tolerance je potřeba `výkres auto` znovu. U krátkých osazení s dlouhou tolerancí
  mohou vynášecí čáry průměru vést přes díl.
- **Q26-01/03**: kandidáti pro šikmé plochy, skupiny děr, dia-concentric a arc-center se nezačali.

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
