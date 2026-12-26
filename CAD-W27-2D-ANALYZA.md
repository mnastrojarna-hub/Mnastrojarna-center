# 2D výkres: co umíme, co je schované, co chybí (DD27-08)

Stav k 26. 12. 2026. Zdroj: registr příkazů v `website/src/cad/draft` (109 příkazů), tlačítka pásu a proklikání importovaného DXF a DWG
na počítači i v rozměru telefonu. Srovnání s AutoCAD LT, DraftSight, LibreCAD a 2D částí ZW3D je z jejich běžné výbavy
(sloupec „Jinde“: A = AutoCAD LT, D = DraftSight, L = LibreCAD, Z = ZW3D 2D); novinky posledních verzí se zvlášť neověřovaly.

**Stav:** ✓ umíme a je vidět · ◐ umíme, ale je schované (jen text, hluboká karta, cizí slovo) · ✗ neumíme · ▶ hotovo v této vlně.
**Priorita:** P1 = bez toho se v dílně nedá pracovat, P2 = chybí často, P3 = okrajové.

## Hlavní závěr

Jádro (kreslení, úpravy, kóty, DWG a DXF) je silné. K ničemu bylo z jiných důvodů: měření psalo výsledek jen drobně do příkazového
řádku, kóty byly na čtvrté kartě a chtěly znát druh předem, přiblížit šlo jen kolečkem, měřítko po osách neexistovalo, převod
DWG ↔ DXF byl rozdělený mezi Otevřít a Uložit jako na poslední kartě a do 3D vedla jediná cesta z hlášky, která zmizí.
Opravdu chybí hlavně: vyjmutí a vložení schránkou, výběr podobných, najít a nahradit, práce s vrstvou jedním klepnutím,
tabulky, bublina pozice, značka svaru, rozteče děr a závity.

## Soubor a převody

| Prvek | Jinde | Stav | Priorita | Poznámka |
|---|---|---|---|---|
| Otevřít DXF R12–R2018, DWG R2000–R2018 | A D L(DXF) Z | ✓ | P1 | |
| Otevřít DWG R14 a starší | A D | ✗ | P3 | čtečka je neumí; program to řekne |
| Uložit DXF R12–R2018, i binární | A D L | ◐ | P1 | bylo až na kartě Výstup |
| Uložit DWG R2000–R2018 | A D | ◐ | P1 | zápis umíme, viz „Zápis DWG“ |
| Převést DWG ↔ DXF jedním krokem, volba verze | D | ✗ | P1 | DD27-09 |
| Převést víc souborů najednou | A D | ✗ | P1 | DD27-09 |
| Kontrola převodu zpětným čtením, co se ztratí předem | – | ✗ | P1 | DD27-09 |
| PDF vektorově, papír, měřítko, náhled | A D L Z | ◐ | P1 | karta Výstup, výchozí měřítko 2,763:1 |
| PDF jen z oblasti (oknem) | A D | ◐ | P1 | jen textem |
| SVG, PNG | A(PNG) D L | ◐ | P1 | |
| Dávkový tisk listů do jednoho PDF | A D | ✓ | P2 | PDF všech rozvržení |
| Načíst PDF jako čáry | A D | ✗ | P3 | samostatný velký celek |
| Podložený obrázek (fotka výkresu) | A D L Z | ✗ | P2 | |
| Externí reference (XREF) | A D | ✗ | P3 | v prohlížeči není cesta k cizím souborům, program je vypíše |
| Porovnat dva výkresy | A D | ✗ | P2 | |
| Oprava poškozeného výkresu | A D | ◐ | P3 | při načtení se opravuje sám |
| Použít jako skicu do 3D | Z | ◐ | P1 | jen v hlášce po otevření; DD27-10 |

## Zobrazení

| Prvek | Jinde | Stav | Priorita | Poznámka |
|---|---|---|---|---|
| Přiblížit, oddálit, lupa oknem, posun tlačítkem | A D L Z | ✗ | P1 | jen kolečko a prostřední tlačítko; DD27-03 |
| Celý výkres | A D L Z | ◐ | P1 | malá ikona |
| Ostrost na displeji s 3× a víc body | – | ✗ | P1 | plátno mělo strop 2×; DD27-02 |
| Předchozí pohled | A D L | ✗ | P2 | |
| Pojmenované pohledy | A D L | ✗ | P3 | |
| Tmavé a světlé pozadí | A D L Z | ◐ | P2 | drobné slovo ve stavovém řádku |
| Natočený pracovní systém (UCS) | A D | ✗ | P3 | |

## Měření a dotazy

| Prvek | Jinde | Stav | Priorita | Poznámka |
|---|---|---|---|---|
| Délka, průměr, poloměr klepnutím na čáru | A D Z | ✗ | P1 | DD27-04 |
| Vzdálenost dvou bodů | A D L Z | ◐ | P1 | výsledek jen v příkazovém řádku |
| Úhel dvou čar, rozteč rovnoběžek, kolmá vzdálenost | A D L Z | ✗ | P1 | DD27-04 |
| Plocha klepnutím dovnitř, díry odečtené | A D | ✗ | P1 | uměla jen body nebo objekt |
| Z měření rovnou kóta | – | ✗ | P1 | DD27-04 |
| Hmotnost plechu z plochy | Z | ✗ | P3 | |
| Spočítat stejné prvky (díry, bloky) | A | ✗ | P2 | |

## Kóty

| Prvek | Jinde | Stav | Priorita | Poznámka |
|---|---|---|---|---|
| Kóta klepnutím na objekt | A D Z | ◐ | P1 | karta Poznámky |
| Kóta ze dvou bodů bez volby druhu | A D | ✗ | P1 | DD27-04 |
| Lineární, šikmá, úhel, Ø, R, oblouk, řetězová, od základny, souřadnicová | A D L Z | ◐ | P1 | karta Poznámky, skupina variant |
| Písmo kót podle velikosti výkresu | – | ✗ | P1 | ve velkém výkresu nečitelné |
| Styly, tolerance, uložení H7 | A D L Z | ◐ | P1 | jen ve stylech; znaménka a uložení společně s výkresem z 3D |
| Kóta zobrazí hodnotu v jiném měřítku | A D | ◐ | P2 | proměnná stylu DIMLFAC |
| Rychlé kótování celého obrysu | A D | ✗ | P2 | |
| Srovnat rozestupy kót, přerušit kótu | A D | ✗ | P2 | |
| Značka středu a osa | A D L Z | ✓ | P1 | |

## Měřítko

| Prvek | Jinde | Stav | Priorita | Poznámka |
|---|---|---|---|---|
| Změnit měřítko výběru číslem nebo podle míry | A D L Z | ◐ | P1 | „Reference“ v příkazu |
| Jiné měřítko v ose X a Y | L; A jen blokem | ✗ | P1 | DD27-05 |
| Návrh vysvětlení (palce, 1:2…) a náhled | – | ✗ | P1 | DD27-05 |
| Kontrola kót po přepočtu, ručně psané zvlášť | – | ✗ | P1 | DD27-05 |

## Kreslení

| Prvek | Jinde | Stav | Priorita | Poznámka |
|---|---|---|---|---|
| Úsečka, křivka, kružnice, oblouk, obdélník, mnohoúhelník, elipsa, spline, přímka, bod | A D L Z | ✓ | P1 | |
| Drážka (dva půlkruhy) | L Z | ✗ | P1 | ve 2D výkresu není, ve skici ano |
| Díra s osami: průměr, závit, zahloubení | Z | ✗ | P1 | |
| Rozteč děr na kružnici a v mřížce | Z | ✗ | P1 | jde jen složit z pole |
| Osy k dílu (kružnice, dvě hrany) | A D Z | ✓ | P1 | |
| Dvojitá čára | A D | ✗ | P3 | načte se jako křivky |
| Plný kroužek (donut) | A D | ✗ | P2 | |
| Zakrytí (wipeout) | A D | ✗ | P2 | |
| Tečna ke dvěma kružnicím, kolmice, rovnoběžka | L; ostatní uchopením | ◐ | P2 | uchopení Tečně není výchozí |
| Zalomení kreslené čáry (řez) | A D Z | ✗ | P2 | |

## Úpravy

| Prvek | Jinde | Stav | Priorita | Poznámka |
|---|---|---|---|---|
| Posun, kopie, otočení, zrcadlo, oříznout, prodloužit, zaoblit, zkosit, ekvidistanta, protáhnout, spojit, rozložit | A D L Z | ✓ | P1 | |
| Pole obdélníkové, kruhové, po dráze | A D L Z | ✓ | P1 | |
| Vyjmout, kopírovat, vložit (Ctrl+X, C, V), i mezi výkresy | A D L Z | ✗ | P1 | |
| Odstranit duplicity, obrátit, upravit křivku | A D | ✓ | P2 | |
| Úpravy tažením za úchopy | A D L Z | ✓ | P1 | |
| Skupiny objektů | A D | ✗ | P2 | |
| Vazby (tečně, kolmo, stejně) ve 2D výkresu | A jen úprava, D Z | ✗ | P3 | umí skica |

## Výběr

| Prvek | Jinde | Stav | Priorita | Poznámka |
|---|---|---|---|---|
| Klik, okno, křížení, přidat, odebrat | A D L Z | ✓ | P1 | |
| Vybrat podobné | A D | ✗ | P1 | |
| Výběr podle druhu, vrstvy, barvy | A D L | ◐ | P1 | jen textem `vyber` |
| Podle délky nebo průměru (všechny díry Ø 9) | A D | ✗ | P2 | |
| Obrátit výběr | L | ✗ | P2 | |

## Vrstvy

| Prvek | Jinde | Stav | Priorita | Poznámka |
|---|---|---|---|---|
| Správce, barva, typ čáry, tloušťka, zamknout, zmrazit | A D L Z | ✓ | P1 | |
| Vypnout, zamknout vrstvu klepnutím na objekt | A D L | ✓ | P1 | |
| Nechat jen tuhle vrstvu a vrátit zpět | A D L | ✗ | P1 | |
| Přesunout výběr na vrstvu | A D L Z | ◐ | P1 | jen v panelu Vlastnosti |
| Sloučit a smazat vrstvu i s prvky | A D L | ◐ | P2 | textem a ve správci |
| Uložené stavy vrstev | A D | ✗ | P3 | |

## Texty, značky, tabulky

| Prvek | Jinde | Stav | Priorita | Poznámka |
|---|---|---|---|---|
| Text, víceřádkový text, styly, odkaz | A D L Z | ✓ | P1 | |
| Najít a nahradit | A D | ✗ | P1 | |
| Tabulka | A D Z | ✗ | P1 | z DWG se načte jako vložený blok |
| Bublina pozice a kusovník | A(bloky) D Z | ✗ | P2 | |
| Drsnost, geometrická tolerance, základna | A(tolerance) D Z | ✓ | P1 | |
| Značka svaru | Z | ✗ | P2 | |
| Velikost více textů najednou | A D | ✗ | P2 | |
| Šrafy, vzory, plná, přechod | A D L Z | ✓ | P1 | |
| Obláček změny | A D L | ✓ | P2 | |
| Pravopis, pole s hodnotami | A D | ✗ | P3 | |

## Bloky, listy, tisk

| Prvek | Jinde | Stav | Priorita | Poznámka |
|---|---|---|---|---|
| Blok, vložit, upravit, atributy, uložit blok | A D L | ✓ | P1 | |
| Hotové značky (šroub, matice, podložka, ložisko) | A D L Z | ✗ | P2 | 3D knihovna je, 2D ne |
| Dynamické bloky | A D | ✗ | P3 | načtou se v aktuální podobě |
| Listy, výřezy v měřítku, rámeček a razítko | A D Z | ✓ | P1 | |
| Vyčistit výkres | A D L | ✓ | P2 | |
| Tabulka stylů tisku CTB | A D | ◐ | P3 | barevně, šedě, černě |

## Zápis DWG: co je a co není jisté

Zapisuje knihovna `acad-ts` (s vlastní opravou velkých výkresů) ve verzích R2000, R2004, R2007, R2010, R2013 a R2018.
DWG R12 a R14 zapsat neumí, místo nich je DXF R12. Otevření v opravdovém AutoCADu tu ověřit nejde, žádný tu není.
