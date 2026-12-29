# 2D výkres: co umíme, co je schované, co chybí (DD27-08)

Stav k 26. 12. 2026. Zdroj: registr příkazů v `website/src/cad/draft` (přes 140 příkazů), tlačítka pásu a proklikání importovaného DXF a DWG
na počítači i v rozměru telefonu. Srovnání s AutoCAD LT, DraftSight, LibreCAD a 2D částí ZW3D je z jejich běžné výbavy
(sloupec „Jinde“: A = AutoCAD LT, D = DraftSight, L = LibreCAD, Z = ZW3D 2D); novinky posledních verzí se zvlášť neověřovaly.

**Stav:** ✓ umíme a je vidět · ◐ umíme, ale je schované (jen text, hluboká karta, cizí slovo) · ✗ neumíme · ▶ hotovo v této vlně.
**Priorita:** P1 = bez toho se v dílně nedá pracovat, P2 = chybí často, P3 = okrajové.

## Hlavní závěr

Jádro (kreslení, úpravy, kóty, DWG a DXF) je silné. K ničemu bylo z jiných důvodů: měření psalo výsledek jen drobně do příkazového
řádku, kóty byly na čtvrté kartě a chtěly znát druh předem, přiblížit šlo jen kolečkem, měřítko po osách neexistovalo, převod
DWG ↔ DXF byl rozdělený mezi Otevřít a Uložit jako na poslední kartě a do 3D vedla jediná cesta z hlášky, která zmizí.
Opravdu chyběly hlavně: vyjmutí a vložení schránkou, výběr podobných, najít a nahradit, práce s vrstvou jedním klepnutím,
tabulky, bublina pozice, značka svaru, rozteče děr a závity. Všechny řádky P1 a P2 jsou teď hotové
(▶) a každá má tlačítko, textový příkaz i řádek v návodu; hlídá to test `shoda.test.ts`.

## Soubor a převody

| Prvek | Jinde | Stav | Priorita | Poznámka |
|---|---|---|---|---|
| Otevřít DXF R12–R2018, DWG R2000–R2018 | A D L(DXF) Z | ✓ | P1 | |
| Otevřít DWG R14 a starší | A D | ✗ | P3 | čtečka je neumí a vlastní by byla práce na týdny; takový soubor se dá uložit jako novější v bezplatném DWG TrueView, program to řekne |
| Uložit DXF R12–R2018, i binární | A D L | ▶ | P1 | Soubor → Uložit jako DXF, kontrola čtením zpět |
| Uložit DWG R2000–R2018 | A D | ▶ | P1 | Soubor → Uložit jako DWG, viz „Zápis DWG“ |
| Převést DWG ↔ DXF jedním krokem, volba verze | D | ▶ | P1 | Soubor → Převést soubory, příkaz `ověřit-převod` |
| Převést víc souborů najednou | A D | ▶ | P1 | stejné okno, výsledek v jednom ZIP |
| Kontrola převodu zpětným čtením, co se ztratí předem | – | ▶ | P1 | počty objektů, vrstvy, texty a rozměr; ztráty před uložením |
| PDF vektorově, papír, měřítko, náhled | A D L Z | ▶ | P1 | červené PDF vpravo nahoře, normalizované měřítko, A4 až A0 |
| PDF jen z oblasti (oknem) | A D | ▶ | P1 | okno PDF → Vybrat oblast, příkaz `oblast-tisku` |
| SVG, PNG | A(PNG) D L | ▶ | P1 | okno PDF, volba formátu |
| Dávkový tisk listů do jednoho PDF | A D | ✓ | P2 | PDF všech rozvržení |
| Načíst PDF jako čáry | A D | ▶ | P3 | PDF z programu; sken čáry nemá, ten se podloží jako fotka |
| Podložený obrázek (fotka výkresu) | A D L Z | ▶ | P2 | Podložit fotku; do DWG a DXF se neukládá, do PDF ano |
| Externí reference (XREF) | A D | ▶ | P3 | chybějící soubory uživatel přiloží, dosadí se podle názvu; cestu na disku prohlížeč nevidí |
| Porovnat dva výkresy | A D | ▶ | P2 | karta Výstup → Porovnat výkresy, `porovnat` |
| Oprava poškozeného výkresu | A D | ◐ | P3 | při načtení se opravuje sám |
| Použít jako skicu do 3D | Z | ▶ | P1 | tlačítko Skica do 3D, `použít-jako-skicu` |

## Zobrazení

| Prvek | Jinde | Stav | Priorita | Poznámka |
|---|---|---|---|---|
| Přiblížit, oddálit, lupa oknem, posun tlačítkem | A D L Z | ▶ | P1 | pět tlačítek vpravo dole, 44 px, na PC i telefonu |
| Celý výkres | A D L Z | ▶ | P1 | vpravo dole i velké tlačítko na kartě Výkres |
| Ostrost na displeji s 3× a víc body | – | ▶ | P1 | plné rozlišení displeje až 4×, překreslení při každé změně |
| Předchozí pohled | A D L | ▶ | P2 | karta Výkres, `zoom zpět` |
| Pojmenované pohledy | A D L | ▶ | P3 | uloží se i do DWG a DXF |
| Tmavé a světlé pozadí | A D L Z | ▶ | P2 | karta Výkres, jedno tlačítko |
| Natočený pracovní systém (UCS) | A D | ✗ | P3 | zasahuje do každého příkazu; v dílně stačí výkres otočit a po práci vrátit |

## Měření a dotazy

| Prvek | Jinde | Stav | Priorita | Poznámka |
|---|---|---|---|---|
| Délka, průměr, poloměr klepnutím na čáru | A D Z | ▶ | P1 | Změřit, velké číslo u místa kliknutí |
| Vzdálenost dvou bodů | A D L Z | ▶ | P1 | Změřit, dva body |
| Úhel dvou čar, rozteč rovnoběžek, kolmá vzdálenost | A D L Z | ▶ | P1 | Změřit, druhá čára; tlačítko Úhel |
| Plocha klepnutím dovnitř, díry odečtené | A D | ▶ | P1 | tlačítko Plocha |
| Z měření rovnou kóta | – | ▶ | P1 | Udělat kótu přímo u výsledku |
| Hmotnost plechu z plochy | Z | ▶ | P3 | tloušťka, materiál i označení, díry odečte, kusy sečte |
| Spočítat stejné prvky (díry, bloky) | A | ▶ | P2 | Spočítat, `spočítat` |

## Kóty

| Prvek | Jinde | Stav | Priorita | Poznámka |
|---|---|---|---|---|
| Kóta klepnutím na objekt | A D Z | ▶ | P1 | Kóta na kartě Výkres |
| Kóta ze dvou bodů bez volby druhu | A D | ▶ | P1 | stejné tlačítko, kótuje se dál až do Hotovo |
| Lineární, šikmá, úhel, Ø, R, oblouk, řetězová, od základny, souřadnicová | A D L Z | ▶ | P1 | karta Výkres (průměr, poloměr, úhel) a Poznámky (ostatní) |
| Písmo kót podle velikosti výkresu | – | ▶ | P1 | první kóta si vezme výšku podle velikosti výkresu |
| Styly, tolerance, uložení H7 | A D L Z | ▶ | P1 | Tolerance kóty: ±, +/−, +/+, −/−, H7; `tolerance-kóty` |
| Kóta zobrazí hodnotu v jiném měřítku | A D | ▶ | P2 | Opravit měřítko → Jen čísla kót |
| Rychlé kótování celého obrysu | A D | ▶ | P2 | Okótovat vše, `rychlé-kóty` |
| Srovnat rozestupy kót | A D | ▶ | P2 | Srovnat kóty, `srovnat-kóty` |
| Přerušit kótovací čáru v místě křížení | A D | ▶ | P3 | mezera drží i po posunutí kóty |
| Značka středu a osa | A D L Z | ✓ | P1 | |

## Měřítko

| Prvek | Jinde | Stav | Priorita | Poznámka |
|---|---|---|---|---|
| Změnit měřítko výběru číslem nebo podle míry | A D L Z | ▶ | P1 | Opravit měřítko, celý výkres nebo výběr |
| Jiné měřítko v ose X a Y | L; A jen blokem | ▶ | P1 | Jen X, Jen Y |
| Návrh vysvětlení (palce, 1:2…) a náhled | – | ▶ | P1 | palce, centimetry, 1:2 a další; náhled před potvrzením |
| Kontrola kót po přepočtu, ručně psané zvlášť | – | ▶ | P1 | okno ručně psané kóty vypíše a na přání opraví |

## Kreslení

| Prvek | Jinde | Stav | Priorita | Poznámka |
|---|---|---|---|---|
| Úsečka, křivka, kružnice, oblouk, obdélník, mnohoúhelník, elipsa, spline, přímka, bod | A D L Z | ✓ | P1 | |
| Drážka (dva půlkruhy) | L Z | ▶ | P1 | Drážka, `drážka` |
| Díra s osami: průměr, závit, zahloubení | Z | ▶ | P1 | Díra: 9, 9/15, M8, M8-imbus; `díra` |
| Rozteč děr na kružnici a v mřížce | Z | ▶ | P1 | Díry na kružnici, Díry v mřížce |
| Osy k dílu (kružnice, dvě hrany) | A D Z | ✓ | P1 | |
| Dvojitá čára | A D | ▶ | P3 | kreslí dvě čáry, konce uzavře; styl dvojité čáry s víc než dvěma čárami ne |
| Plný kroužek (donut) | A D | ▶ | P2 | Plný kroužek, `plný-kroužek` |
| Zakrytí (wipeout) | A D | ▶ | P2 | Zakrýt místo; v DWG a DXF bílá plocha |
| Tečna ke dvěma kružnicím, kolmice, rovnoběžka | L; ostatní uchopením | ▶ | P2 | Tečna, Kolmice; rovnoběžka je ekvidistanta |
| Zalomení kreslené čáry (řez) | A D Z | ▶ | P2 | Čára přerušení |

## Úpravy

| Prvek | Jinde | Stav | Priorita | Poznámka |
|---|---|---|---|---|
| Posun, kopie, otočení, zrcadlo, oříznout, prodloužit, zaoblit, zkosit, ekvidistanta, protáhnout, spojit, rozložit | A D L Z | ✓ | P1 | |
| Pole obdélníkové, kruhové, po dráze | A D L Z | ✓ | P1 | |
| Vyjmout, kopírovat, vložit (Ctrl+X, C, V), i mezi výkresy | A D L Z | ▶ | P1 | tlačítka i Ctrl+X, C, V, i mezi otevřenými výkresy |
| Odstranit duplicity, obrátit, upravit křivku | A D | ✓ | P2 | |
| Úpravy tažením za úchopy | A D L Z | ✓ | P1 | |
| Skupiny objektů | A D | ▶ | P2 | Seskupit, Zrušit skupinu; do DWG se nepřenáší |
| Vazby (tečně, kolmo, stejně) ve 2D výkresu | A jen úprava, D Z | ✗ | P3 | druhý řešič vedle skici; výkres jde na jedno klepnutí převést na skicu, kde vazby jsou |

## Výběr

| Prvek | Jinde | Stav | Priorita | Poznámka |
|---|---|---|---|---|
| Klik, okno, křížení, přidat, odebrat | A D L Z | ✓ | P1 | |
| Vybrat podobné | A D | ▶ | P1 | Vybrat podobné |
| Výběr podle druhu, vrstvy, barvy | A D L | ▶ | P1 | Vybrat podle míry: průměr, délka, text, vrstva, blok |
| Podle délky nebo průměru (všechny díry Ø 9) | A D | ▶ | P2 | Vybrat podle míry, i rozsah 8..10 |
| Obrátit výběr | L | ▶ | P2 | Obrátit výběr |

## Vrstvy

| Prvek | Jinde | Stav | Priorita | Poznámka |
|---|---|---|---|---|
| Správce, barva, typ čáry, tloušťka, zamknout, zmrazit | A D L Z | ✓ | P1 | |
| Vypnout, zamknout vrstvu klepnutím na objekt | A D L | ✓ | P1 | |
| Nechat jen tuhle vrstvu a vrátit zpět | A D L | ▶ | P1 | Nechat jen vrstvu, Vrstvy zpět |
| Přesunout výběr na vrstvu | A D L Z | ▶ | P1 | Na jinou vrstvu |
| Sloučit a smazat vrstvu i s prvky | A D L | ▶ | P2 | Sloučit vrstvu, Smazat vrstvu, klepnutím na objekt |
| Uložené stavy vrstev | A D | ▶ | P3 | jen v projektu MNCAD, do DWG se nezapíšou |

## Texty, značky, tabulky

| Prvek | Jinde | Stav | Priorita | Poznámka |
|---|---|---|---|---|
| Text, víceřádkový text, styly, odkaz | A D L Z | ✓ | P1 | |
| Najít a nahradit | A D | ▶ | P1 | i v kótách, odkazech, razítku a blocích |
| Tabulka | A D Z | ▶ | P1 | Tabulka s oknem, vloží se i z Excelu, poklepáním se upraví |
| Bublina pozice a kusovník | A(bloky) D Z | ▶ | P2 | Pozice a Kusovník (počítá i vložené bloky) |
| Drsnost, geometrická tolerance, základna | A(tolerance) D Z | ✓ | P1 | |
| Značka svaru | Z | ▶ | P2 | Svar podle ISO 2553 |
| Velikost více textů najednou | A D | ▶ | P2 | Výška textů |
| Šrafy, vzory, plná, přechod | A D L Z | ✓ | P1 | |
| Obláček změny | A D L | ✓ | P2 | |
| Pravopis, pole s hodnotami | A D | ✗ | P3 | slovníky pro tři jazyky by program zvětšily o několik MB; pravopis v psacím poli hlídá prohlížeč |

## Bloky, listy, tisk

| Prvek | Jinde | Stav | Priorita | Poznámka |
|---|---|---|---|---|
| Blok, vložit, upravit, atributy, uložit blok | A D L | ✓ | P1 | |
| Hotové značky (šroub, matice, podložka, ložisko) | A D L Z | ▶ | P2 | karta Bloky → Díl z normy, počítají se do kusovníku |
| Dynamické bloky | A D | ✗ | P3 | pravidla bloku jsou v DWG uložená v nezveřejněné podobě; blok se načte tak, jak právě vypadá |
| Listy, výřezy v měřítku, rámeček a razítko | A D Z | ✓ | P1 | |
| Vyčistit výkres | A D L | ✓ | P2 | |
| Tabulka stylů tisku CTB | A D | ▶ | P3 | tloušťka, barva, zesvětlení a šedá; vzory výplní a tabulky STB ne |

## Zápis DWG: co je a co není jisté

Zapisuje knihovna `acad-ts` (s vlastní opravou velkých výkresů) ve verzích R2000, R2004, R2007, R2010, R2013 a R2018.
DWG R12 a R14 zapsat neumí, místo nich je DXF R12. Otevření v opravdovém AutoCADu tu ověřit nejde, žádný tu není.
