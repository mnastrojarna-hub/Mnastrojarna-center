# 2D výkres (DWG, DXF): kde to drhlo a co se změnilo (DD27-02 až DD27-12)

Zkoušeno jen klikáním na vlastním vzoru (deska 120 × 80 × 12, díra Ø 30, čtyři díry Ø 9, jedna v bloku, osy, český text, list s razítkem)
na počítači 1440 × 900 a v rozměru telefonu 390 × 844, zvlášť z DXF a zvlášť z DWG. Úplná tabulka prvků je v `CAD-W27-2D-ANALYZA.md`.

## Před: sedm úloh očima člověka z dílny

| Úloha | Kde to drhlo |
|---|---|
| a) otevřít, zjistit rozměr a průměr | Otevření končilo oknem přes pás, které se muselo odkliknout. Přiblížit šlo jen kolečkem. Měření bylo pod slovem „Dotazy → Vzdálenost“, výsledek jen drobně v příkazovém řádku. Klik na čáru neměřil nic, průměr díry ukázal jen Výpis. |
| b) okótovat | Kóty byly na čtvrté kartě „Poznámky“ a chtěly znát druh předem. Po každé kótě nástroj skončil. |
| c) měřítko 25,4× nebo 2× | „Měřítko“ bylo schované v rodině Posun a chtělo součinitel. Vysvětlení ani náhled nebyl. |
| d) stažení jen v ose X | Nešlo vůbec. |
| e) PDF | Na poslední kartě, sedm rozbalovacích polí, výchozí A3 a měřítko 2,763092:1. Výřez oknem chyběl, na telefonu bylo tlačítko Tisk pod okrajem. Zelený text na bílém papíru nebyl vidět. |
| f) díra, smazat, uložit | Díra jen jako kružnice bez os. Uložení DXF na poslední kartě, bez kontroly výsledku. |
| g) najít soubor | Název v kartě byl vidět, na telefonu za jedním klepnutím. |

## Po: počet kliknutí

Počítá se každé kliknutí i klepnutí včetně míst ve výkresu, psaní čísel ne. Po = spočítala automatická zkouška, na počítači i telefonu
stejně. Před je přibližné: nejkratší cesta odečtená z tlačítek a snímků původního programu, ne změřená; na telefonu k ní patřilo ještě posouvání pásu.

| Úloha | Před | Po |
|---|---|---|
| a) otevřít, délka, průměr | 8 (díra v bloku nešla) | 5 i s dírou v bloku |
| b) dvě kóty | 7 | 6 |
| c) oprava palců | 5 a součinitel spočítat ručně | 6 bez počítání, s náhledem |
| d) stažení v ose X | nešlo | 5 |
| e) PDF A4 ve správném měřítku | 7 | 2 |
| e) navíc PDF A3 2:1 | 5 | 5 |
| f) díra, smazat čáru, uložit | 8 bez kontroly | 10 i s kontrolou souboru a zavřením okna |
| g) zpět k souboru | 1 (telefon 2) | 1 (telefon 2) |
| převod sedmi DWG a DXF | 35 (5 na soubor) | 4 |
| z výkresu 3D díl s dírami | jen skica z hlášky po otevření | 3 |

## Co je jinak

- **Karta Výkres** se otevře první: Zobrazit, Změřit, Kóty, Kreslit, Upravit, Měřítko, Vrstvy, Výstup. Vpravo stále červené **PDF**, vlevo **Soubor**.
- **Vpravo dole** plus, minus, celý výkres, lupa oknem a posun, 44 bodů, na počítači i telefonu. Celý výkres se vejde vedle nich a na telefonu nad otevřené okno.
- **Změřit** a **Kóta**: jedno tlačítko, pak čára, kružnice nebo dva body. Přesně trefená čára má přednost před bodem opodál (důležité pro prst).
- **Opravit měřítko** podle známé míry, i jen v jedné ose, s náhledem a vysvětlením. Ručně psané kóty vypíše zvlášť.
- **PDF** navrhne papír a normalizované měřítko; ověřeno zpětným čtením: hrana 80 mm má v A4 1:1 80,00 mm a v A3 2:1 160,00 mm.
- **Převést soubory** DWG a DXF ve zvolené verzi, víc najednou, výsledek program hned přečte zpět a řekne, co formát neunesl.
- **Skica do 3D**, díry se závitem, drážky, schránka mezi výkresy, tabulky, pozice, kusovník, svar, tolerance se znaménky, porovnání revizí, podložená fotka.

## Druhá dávka: co přibylo

- **Hladina podle obrysu:** díra, drážka, kružnice, obdélník a mnohoúhelník nakreslené dovnitř obrysu mají jeho hladinu a tloušťku, dokud si uživatel hladinu sám nevybere.
- **Hmotnost plechu:** tloušťka, materiál nebo označení (S235, 1.4301), klik dovnitř; díry odečte, víc kusů sečte.
- **Připojené výkresy (XREF):** přiložené soubory se dosadí podle názvu, jejich hladiny jdou vypnout zvlášť.
- **Přerušit kótu**, **Dvojitá čára**, **Uložené pohledy**, **Stavy vrstev**, **PDF jako čáry**, **Tabulka tisku CTB**.

Co z analýzy zůstalo a proč, je u každého řádku v `CAD-W27-2D-ANALYZA.md` (natočený systém UCS, vazby ve výkresu, pravopis, dynamické bloky, DWG R14 a starší).

## Tolerance kóty (DD27-13)

Tlačítko **Tolerance kóty**, pravé tlačítko nebo dvojklik na kótu otevře stejné zadání, jaké má výkres z modelu: ±, úchylky s libovolnými znaménky, uložení a meze.
Nahoře je vidět, co bude na výkresu, a od kolika do kolika se má vyrobit. Změna platí hned, Zpět ji vrátí. Text kóty se upraví tlačítkem v okně.

- **Zápis do DXF a DWG** jde do vlastností kóty tam, kde je čte AutoCAD a ostatní programy. Dřív byl pod jiným názvem, takže ho cizí program neviděl. Ověřeno i nezávislou knihovnou.
- **DXF R12** dřív toleranci po otevření ztratilo, teď ji má i s počtem míst.
- **Text nad čarou:** dvouřádkové úchylky i meze stojí celé nad kótovací čárou se stejnou mezerou jako číslo, ve všech polohách kóty. Když uživatel text na čáru sám posune, čára se pod ním přeruší.
- **Minus** je na obrazovce a v PDF typografické „−“. Do textu kóty v DXF a DWG jde „-“: AutoCAD ho v kótách píše také tak, písma SHX znak „−“ nemají a DXF R12 až R2004 ho neumí. Hodnotu nesou vlastnosti kóty, takže zpětné čtení sedí.
- **Tolerance napsaná v textu** cizího výkresu se přečte a při změně se z textu odebere, aby tam nebyla dvakrát.
- **Kóta s ručně přepsaným číslem** toleranci dostane do textu. Meze do ní nejdou, program to řekne.
- **Úhel** má ± a úchylky ve stupních, uložení ne. Ve výkresu v palcích se uložení počítá z milimetrů.

## DWG a DXF bez okna programu (DD27-14)

- `mncad run skript.txt --open vykres.dwg`, nebo ve skriptu `otevřít "vykres.dwg"` ze složky `--files`. Stejně DXF.
- `2d import "vykres.dwg"` a `… sloučit` vezmou přiložený soubor podle názvu, base64 není potřeba.
- `mncad start --open vykres.dwg` a MCP `start` založí zakázku nad 2D výkresem.
- **Změna:** `otevřít "x.dxf"` dřív založilo díl se skicou. Teď otevře 2D výkres jako okno programu; skicu dá `otevřít "x.dxf" jako skicu` a hláška to připomene.

## Ostrost a rychlost

Plátno má přesně tolik bodů jako displej (zkoušeno 2880 bodů na 1440 širokém okně, strop je čtyřnásobek) a překresluje se při každé změně
pohledu, velikosti i hustoty displeje. Nic se nezvětšuje jako obrázek, ani při pohybu. Měření na 60 500 prvcích, všechny najednou vidět,
na vytíženém počítači bez grafické karty:

| Posun (zvětšeno proti celému výkresu) | Před | Po |
|---|---|---|
| celý výkres, vidět 60 500 prvků | 383 ms na snímek | 33 ms |
| 3× | 333 ms | 67 ms |
| 18× | 67 ms | 67 ms |

Při posunu se hotové body přesunou o celé body displeje a dokreslí se jen odkrytý pruh. Změna přiblížení kreslí vše znovu.

## Co nejde

- **DWG R12 a R14** program nezapíše (knihovna to neumí), místo nich je DXF R12. DWG R14 a starší ani nenačte.
- **Otevření v opravdovém AutoCADu** tu nešlo vyzkoušet. Ověřené je čtení vlastní čtečkou ve všech nabízených verzích.
- **Fotku** pod výkresem neumí DWG ani DXF uložit uvnitř souboru. Zůstává v projektu a v PDF, program to před uložením řekne.
- **Písma SHX** se kreslí nejbližším dostupným písmem, šířka textu se může o něco lišit. Čeština je v pořádku.
- **XREF** (výkres poskládaný z jiných souborů): program chybějící soubory vyjmenuje, sám je nestáhne. Uživatel je přiloží a dosadí se na místo.
- **Stavy vrstev a tabulka tisku CTB** zůstávají jen v projektu MNCAD. **Mezera v kótě** se do DWG a DXF uloží jako kresba; AutoCAD ji po úpravě kóty zacelí.
- **PDF jako čáry** funguje jen pro PDF uložené z programu. Sken čáry nemá, ten se podloží jako fotka.
