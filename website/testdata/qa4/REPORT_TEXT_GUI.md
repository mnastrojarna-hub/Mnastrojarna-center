# Funkční audit MN CADu · text a ovládání myší

## Inventura grafického rozhraní · 4. prosince 2026

**V hlavním registru je 871 samostatně evidovaných příkazů a ovladačů. Prošlo 753, selhalo 101, blokováno je 17, neověřeno 0.** Proti dřívějším 772 přibylo 99 samostatně evidovaných úkonů (93 úspěšných, 4 neúspěšných, 2 blokovaných). Z těchto úkonů bylo 61 přímo zkoušeno v této revizi a 38 má přesný doklad z předchozího auditu. Součet se vztahuje na identifikované samostatné operace. Kontextová nabídka může zpřístupnit další ovladače podle geometrie a rozpracovaného úkonu. [Konsolidovaný registr](FRONTA_GUI.csv) · [Nově rozlišené příkazy a jejich výsledky](rozsah_2026-12-04/NOVE_PRIKAZY.csv) · [Důvod u každého blokovaného příkazu](rozsah_2026-12-04/BLOKACE_JEDNOTLIVE.csv)

| Co bylo skutečně spočítáno | Rozsah |
|---|---|
| Živá nápověda pro textové modelování | 165 řádků syntaxe. Například samotný řádek 115 popisuje dělicí rovinu, vyhazovače, chlazení i smrštění. |
| Doložené příklady textové nabídky | 150 řádků s ověřeným běžným výsledkem, 14 s nálezem a jeden částečný. V řádku 157 je doloženo třílisté PDF a přenos dat přes Base64. Odeslání souboru z této konzolové cesty na veřejný server zůstává bez důkazu. [Původní záznamy všech 165 řádků](NABIDKA_TEXT.csv) |
| Grafický registr před revizí | 772 jmenných položek. Číslo 665 uvádělo, kolik tehdejších zkoušek prošlo. |
| Současný grafický registr | Samostatný 2D CAD 275, sestavy 114, skica 85 a výrobní výkresy 77. Každé ID má jednu hlavní oblast. [Všechny oblasti s počty a verdikty](rozsah_2026-12-04/POCTY_PODLE_OBLASTI.csv) |
| Podrobný checklist před revizí | 3 270 řádků v poslední uložené verzi, z toho 2 498 bez vlastního záznamu ve sloupci „Příkaz (1×)“. Jsou v nich další samostatné úkony, různé cesty ke stejné funkci, vstupy, zrušení, katalogové hodnoty a kontroly exportů. Samotná paleta ACI zabírala 255 řádků. |
| Živá kontrola hlavních pásů | Pět karet dílu má 120 tlačítek, hlavní pásy sedmi karet 2D editoru 110. Těchto 230 mělo v původní evidenci přímý protějšek nebo rozcestník. Další příkazy zpřístupní dialog, výběr více entit, pravé tlačítko nebo probíhající operace. |

### Výrobní výkres, rozmístění prvků a zobrazení skici

1. **Výkres nabízí celkovou výšku 48 mm a vloží 46,5 mm.** Na přírubě DN50 (obálka 165 × 165 × 48 mm) zvolit v kontrole kót Přidat všechny navržené kóty. Výrobní SVG pak uvádí 46,5 mm. Stejnou nesprávnou hodnotu uvádí protokol při požadavku na výšku Z 48. Opakování přidá další chybnou kótu. Po hromadném doplnění původních devíti návrhů zůstalo sedm nevyřešených. Akceptační zkouška má porovnat hodnotu i dvojici referencí kóty s požadovaným rozměrem 48 mm a prověřit, že opakování nevytváří duplikát. [Ruční SVG](rozsah_2026-12-04/vykres/21_po_vsech_navrzich.svg) · [Text a přesné výsledky](rozsah_2026-12-04/vykres/23_doplneni_text.json) · [Kroky a další výkresové úkony](rozsah_2026-12-04/vykres/VYKRES_ROZSIRENI.csv)
2. **Příkaz Pole zahrnoval pět způsobů rozmístění prvků.** U původních výsledků byly jmenovitě doložené lineární a kruhové pole. Při novém srovnání vytvořilo pole po křivce čtyři otvory, pole podle skici tři a výplň devět. U všech tří vyšly myší a z konzole stejné skutečné polohy, průměry, objemy a přesná platnost tělesa. Dále byly ověřeny tři možnosti výplně. Na stejné desce vyšly počty otvorů 9, 11 a 9. Geometrie obou devítiotvorových variant se liší v souřadnicích. [Kroky a měření](rozsah_2026-12-04/dil/VYSLEDEK.md) · [Další podvolby a STEP](rozsah_2026-12-04/dil/addendum_04.md)
3. **Zobrazit vše ve skice ořízne text kóty.** U profilu 24 × 12 mm se obrys vešel do okna. Číslo 24 na odsazené kótovací čáře se objevilo až po ručním oddálení. Do rozsahu pro přizpůsobení mají vstoupit také viditelné kóty. [Snímek po příkazu](rozsah_2026-12-04/skica/12_zobrazit_vse.jpg) · [Po oddálení](rozsah_2026-12-04/skica/13_oddaleni.jpg)

U zkratky 2D Kopie byl v témže modelu odhalen další rozdíl. Zadání prvního bodu jako vektoru (3, 6) a Enter vrátilo nula kopií. Výslovná volba Posunutí přesunula kopii kružnice z (25, 40) do (28, 46). Výsledek patří k této cestě; základní příkaz má vlastní verdikt. [Čtrnáct původně otevřených podvoleb a výsledky](rozsah_2026-12-04/2d/RUCNI_PODVOLBY.csv)

Při volbě Soukolí s tímto kolem zadání m2, z21, šířka 10 mm, posunutí profilu 0,3 založilo dva členy a vazbu 60/21. První člen v uložené sestavě má 21 zubů, šířku 11 mm a posunutí 0 podle výchozího nastavení nového průvodce. Při požadavku na zachování původního kola je třeba tyto hodnoty zkontrolovat. [Vstupní obrazovka](rozsah_2026-12-04/konzole/soukolí_pred.txt) · [Nativní sestava](rozsah_2026-12-04/konzole/Soukoli_z21_z60.mncad)

Uložené výsledky zahrnují běžné kliknutí, záznamy živých kontextů, původní nativní dokumenty, SVG, výpočet pohybu komponent a kontrolu geometrie STEP. Odlišné výsledky v editoru modelu, skici a výrobního listu mají samostatný důkaz. Oba směry zvětšení téhož pracovního okna, katalogové velikosti, opakované cesty ke stejnému výsledku a alternativní hodnoty zůstávají u společného příkazu. [Živý seznam textové konzole](rozsah_2026-12-04/konzole/165_radku.txt)

### Rozpad starého checklistu a otevřené zkoušky

Všech 2 498 dříve nezařazených řádků bylo posouzeno podle druhu úkonu a dohledatelného původního důkazu. V navazující frontě konkrétně určených konstrukčních metod zbývá 0 otevřených zkoušek. Popsané blokace platí i po této kontrole. Historické kontroly různých katalogových hodnot a vstupů zůstávají dohledatelné jednotlivě. Revize je uzavřena 4. 12. 2026 před 15:00 kanárského času. Samostatná zpráva ve 30. hodině nebyla odeslána. Protokol rozlišuje přesně změřené výsledky, blokované úkony a meze zkoumaných vstupů. [Všech 2 498 původních řádků](rozsah_2026-12-04/trideni/HISTORICKE_RADKY_2498.csv) · [Otevřené zkoušky](rozsah_2026-12-04/trideni/FRONTA_DALSI.csv) · [Doplněné výsledky konkrétních metod](rozsah_2026-12-04/trideni/VYSLEDKY_METOD.csv)

Tato fronta odděluje další konstrukční metody od samostatně evidovaných příkazů. Například k bodu zadávanému přes referenci patří 14 metod. Každý doložený výsledek platí pro zapsané zadání. Různé přístupové cesty, katalogové hodnoty a stejné místní vrácení kroku v několika nástrojích jsou dohledatelné jednotlivě i při společném započtení. [Sloučené lokální příkazy a jejich výsledky](rozsah_2026-12-04/trideni/SDRUZENE_CESTY.csv)

U volby barvy entity a typu čáry byl dřívější důkaz založen na vlastnostech hladiny. Obě opravy mají vlastní skutečný běh na dvou úsečkách. V DXF má vybraná entita barvu ACI 1 a typ DASHED. Kontrolní úsečka na stejné hladině si ponechala obě vlastnosti ByLayer. [Výstup obou před/po zkoušek](rozsah_2026-12-04/data/entity/overeni.json)

### Přesnost výběru myší a kontrola ozubení

V samostatném 2D editoru se u nabídky úchopů opakovala závada B91. Kliknutí na volbu Nejbližší zavřelo nabídku a volba zůstala vypnutá. Překryv zasahoval všech deset přepínačů. Pomocí Tab a mezerníku šlo vybrat každý režim a následně myší vložit skutečný bod. Všech deset koncových souřadnic odpovídalo konstrukci, včetně paty kolmice a bodu dotyku tečny. Výběr režimu myší má nadále výsledek SELHAL. [Reprodukce a souřadnice e95 až e104](rozsah_2026-12-04/2d/UCHOPY_2D.md)

Šípové kolo s levým stoupáním a bez střední drážky bylo v původním přehledu vedeno jako nezkoušené. V novém dílu byly zadány mₙ 2, z 24, β 30°, šířka věnce 20 mm a drážka 0 mm. Přesná kontrola v CADu potvrdila 358 platných ploch. Ve skutečném exportu STL odpovídá všech osm příčných řezů 24 zubům. V první polovině se boky vůči výchozímu řezu pootočily o −10,70°, ve druhé se vrátily do výchozí polohy. Těsně před středem i za ním je shodný hlavový poloměr 29,713 mm. Zkouška doplňuje původní příkaz GEAR-03. [Původní nativní kolo](rozsah_2026-12-04/konzole/Sipove_leve_bez_drazky.mncad) · [Přesná kontrola v CADu](rozsah_2026-12-04/konzole/Sipove_leve_presne.txt) · [Osm proměřených průřezů](rozsah_2026-12-04/konzole/Sipove_leve_rezy.json)

U jednoho fyzického kola z12, jehož model obsahuje polotovar a následné řezání zubů, se na list vložily **dvě stejné tabulky ozubení** vedle sebe. Obě mají správné údaje včetně z₂ = 36, a_w = 48,600 mm, W2 = 9,553 mm a rozměru přes kuličky 31,051 mm. Pro vývojáře je zde reprodukční model i požadovaný výsledek. Po zapnutí tabulky má výkres hotového kola nabídnout jednu tabulku pro vyráběné ozubení nebo umožnit zvolit konkrétní prvek. [Výrobní list SVG](rozsah_2026-12-04/konzole/Kolo_z12_vyrobni_tabulka.svg) · [Poloha a obsah obou tabulek](rozsah_2026-12-04/konzole/Kolo_z12_srovnani_tabulek.json) · [Vstupní model](rozsah_2026-12-04/konzole/QA-FULL-14_CELO.mncad)

### Další výsledky s dopadem na výrobu

- **Pravidlo „horní“ u dílu se dvěma šikmými čely vybralo spodní základnu.** Ruční výběr obou sousedních šikmých ploch vytvořil dvě křivky dlouhé 21,633 mm, které se setkaly na hřebeni. Automatická volba *horní* v témže modelu vybrala dno s normálou −Z, totéž ukázala textová cesta. První stisk OK při probíhajícím přepočtu nechal dialog otevřený. Po jeho skutečném uzavření obsahoval okamžitý export i export znovu otevřené kopie stejnou jedinou 36mm přímku na nesprávně zvoleném dně. [Volba a přesná měření](rozsah_2026-12-04/data/surf58/overeni_pravidla.json)
- **P1 · Pět exportů závitu M30×2 nese přesně neplatné plochy.** Nativní modely i booleovské objemy vyšly správně. Po znovunačtení exportů odhalila přesná kontrola 7 z 11, 6 z 9, 7 z 12, 6 z 10 a 5 z 8 neplatných ploch podle případu. Pro výstup do CAM má vývojář otestovat přesnou platnost ploch po načtení uloženého STEP. [Měření jednotlivých exportů](rozsah_2026-12-04/dil/Helix_nezavisle_mereni.json) · [Reprodukce v CADu](rozsah_2026-12-04/dil/METODY_ZIVE_04.md)
- **Lem pouze na jednom ze dvou vybraných čel.** Rozhraní přijme a uloží oba výběry na kvádru 60 × 40 × 20 mm. V tělese vznikne jen horní lem a po novém otevření nadále chybí 1 128 mm³. Pro vývojáře je měřitelným kritériem objem 50 256 mm³ pro dva lemy. [Doklad před a po otevření dílu](rozsah_2026-12-04/2d/METODY_3D.md)
- **Šablonování může zvolit chybný směr a přechodová plocha se může složit sama do sebe.** U šablonování dala tečna kružnice i normála válce stejný výstup jako globální Z. Ověřit směr dělicího řezu proti zadané referenci. U přechodu mezi dvěma hranami vytvořilo obrácení druhé hrany ve čtyřech dvojicích odlišných parametrů stejné body uvnitř plochy (odchylka pod 0,000001 mm). Na kontrolní ploše jsou stejné dvojice vzdálené 40, 32, 20 a 8 mm. Topologická kontrola přitom jednotlivé plochy přijme. Konstruktér potřebuje varování před tímto degenerovaným přechodem. [Šablonování, nativní díly a STEP](rozsah_2026-12-04/skica/LOFT11_13_vysledky.md) · [Nezávislé porovnání obou přechodových ploch](rozsah_2026-12-04/konzole/Prechod_porovnani_ploch.json)

Původní kladné zkoušky byly zachovány také u příkazů, u kterých další běžný vstup odkryl chybu. Hlavní verdikt nyní zahrnuje zjištěné selhání. [Změny hlavních verdiktů a jejich důvody](rozsah_2026-12-04/UPRESNENE_VERDIKTY.csv)

U prostorové **Výplně N-stran** vytvořil vstup G0 ze šesti hran novou plochu 1 584,042 mm². Všech šest hran má po přesném načtení STEP chybu vztahu mezi prostorovou křivkou a plochou. U **Průniku kopule** R8, H2 s obdélníkovým čelem 12 × 8 mm rychlá kontrola přijala těleso. Přesná kontrola po načtení určila šest vadných ploch z 23. Oba případy mají přímo opakovatelné samostatné těleso nebo plošný výstup. [N-stranná výplň a její hrany](rozsah_2026-12-04/sest/surf_metody/SURF-30.md) · [Průnik kopule](rozsah_2026-12-04/data/adv09_12/kopule_overeni.json)


## Předchozí měření a nalezené vady · stav 3. prosince

**Pro Jirku a vývojáře Mnástrojárny · 3. prosince 2026**  
Testovaná aplikace: https://www.mnastrojarna.cz/cad/

**Nejvyšší prioritu má výpočet poloměru a kontrola STEP před výrobou.** Na válci Ø16 mm plošná analýza vypíše R16, přestože hrany téhož tělesa mají R8. Při zaoblení všech hran dalšího dílu lze běžným exportem uložit STEP, který po zpětném načtení obsahuje 8 vadných ploch z 26. Oba případy jsou níže reprodukovatelné z dodaných vstupů.

## Aktuální výsledek po pokračování · 3. prosince 2026

**Hlavní textová nabídka má 150 položek s doloženým výsledkem běžného scénáře, 14 s nálezem a jednu částečnou ze 165.** Přibyly snímky pro styl zobrazení, řez a barvu plochy, čtyři dekódované snímky PNG i videa a nezávislá kontrola třílistého PDF. U řádku 157 zůstává bez přímého ověření nahrání souboru z textové konzole na veřejný server. [Výsledky všech 165 položek](NABIDKA_TEXT.csv)

U souřadného systému se v novém modelu po opětovném výběru potvrdil počátek (12, 17, 9) mm a směr místní osy Z (1, 0, 0). Editor uchoval zadanou referenci X. Pokus přiřadit rovinu XY následnému prvku přes historii skončil návratem do editace souřadného systému. Výsledná orientace všech tří os zůstává částečně doložená. [Model a reprodukce](pokracovani_01/axes/VERDIKT.md)

**Ruční příkazy** mají v této revizi 665 prošlých, 92 selhaných, 15 blokovaných a 0 čekajících na posouzení přesného důkazu. Celkem 772 unikátních ID. Původní audit vykázal 668 / 91 / 13 / 0. Obě hodnocení jsou v [trvalé frontě](FRONTA_GUI.csv), vždy na samostatném řádku konkrétního příkazu. V evidenci nezbývá ID bez verdiktu. Každá blokace je doložena samostatně.

Samostatná přesná kontrola přiloženého STEP s rohovým zaoblením v Open CASCADE potvrdila osm vadných ploch z 26. Rychlá metoda na stejném souboru označila všechny plochy za platné. Kontrolní soubor se čtyřmi plochami prošel oběma metodami. [Výsledek a čísla ploch](pokracovani_01/step/step_vysledek.json)

V samostatném 2D editoru se při revizi změnil verdikt ovladače **Měřítko čar (LTSCALE)**. Po jeho použití se pouze vypíše aktuální číslo. Změnu lze provést přes panel Vlastnosti bez výběru objektu. Přesná cesta z původního checklistu se proto vede jako selhání.

[Jednotlivé důvody blokací a otevřených případů](ZBYVAJICI_DUVODY.csv) · [Přesný bod navázání](pokracovani_01/NAVAZANI.md)

Další živé zkoušky a výsledky: [převod motoru a 37 poloh čepu](pokracovani_01/share/AS282_vysledek.md), [dekódování videa](pokracovani_01/media/dekodovani.json), [zobrazení příruby](pokracovani_01/visual/VYSLEDEK.md), [software bez WebGL](pokracovani_01/blok/VYSLEDEK.md) a [kružnice R18 a její kóta Ø36](pokracovani_01/media/2d/vysledek.txt).

## Původní etapa · historický rozsah a výsledek

| Co se počítá | Výsledek této etapy |
|---|---|
| 165 řádků hlavní textové nabídky | 146 s doloženým výstupem scénáře, 14 s nálezem, 5 částečně ověřených. Každý řádek odkazuje na konkrétní běh. Jeden řádek může obsahovat více voleb. |
| 100 pojmenovaných příkazů samostatného 2D CADu | 98 prošlo, 2 selhalo v popsaném scénáři. U každého je skutečný vstup, odezva a důkaz. Obecné pole a zkratka pole-polární zde použily stejnou geometrickou operaci. |
| 95 odlišných modelových prvků, stejný díl z myši a z textu | 85 shod, 3 shody s výhradou, 5 selhání zkoušeného případu, 1 správné odmítnutí nevhodného vstupu a 1 neprůkazný výsledek. |
| 86 modelových rozšíření v nápovědě | Všech 86 má vstup a výstup. Část patří zároveň mezi 95 porovnaných modelových prvků. |
| Sestavové vazby | 22 z 23 párových zkoušek mělo shodnou vyřešenou vazbu a polohu komponent. Obě cesty u vazby Kolmo skončily konfliktem. Další příkaz Vystředit umístil čep na [50, 40, 10] mm. |
| Skica v modeláři | 13 druhů vazeb a 8 druhů kót. U každého je potvrzený zápis řešiče a stav skici po zadání. |
| Generátor soukolí | Všech 12 druhů zadáno. Jedenáct sestav dostalo převodovou vazbu, cykloidní reduktor zůstal bez ní. |
| Akce rozšíření | 12 identifikátorů z živého seznamu. Devět vrátilo data nebo soubor, dva vracejí návod k vlastní tvorbě kola či páru, jeden hlásí chybu po otevření funkčního panelu. |
| Předchozí ruční inventář | Porovnáno 772 pojmenovaných ručních příkazů. U 655 je doložená textová cesta nebo příbuzná rodina, u 117 není potvrzená srovnatelná cesta v konzoli. Detail je u každého ID. |

Kategorie v jednotlivých řádcích tabulky se překrývají. Procento získané jejich sečtením by například počítalo stejné šnekové kolo v generátoru, mezi rozšířeními a znovu mezi porovnanými modely.

V hlavním registru je **173 nativních protokolů a 2 804 vstupních řádků**. Samotný CAD vykázal souhrnně 12 min 3 s výpočtu. Mezi uložením prvního a posledního protokolu hlavního registru uplynulo přibližně 60 minut. Samostatné ruční kontrolní kroky, porovnání vyexportovaných souborů a sestavení zprávy jsou práce navíc.

## Co opravit

### TXT-09 · P1 · Analýza křivosti vrací dvojnásobný poloměr válce

V novém dílu zadejte `válec 16 20`, `měřit válce`, `analýza křivosti`, `měřit hrany kruhové` a `analýza hřebenu`. Měření najde válcovou F1 o Ø16. Plošná analýza vrátí maximum 0,0625 mm⁻¹ a „nejmenší poloměr ≈ 16 mm“. Hřeben na E1 i E3 správně vrátí 0,125 mm⁻¹ a R8. Na průchozí díře Ø10 ukazuje textová analýza R10. Kontrolní koule Ø16 dává správně R8. Při kliknutí na mapu téhož válce běžel prohlížeč v softwarovém náhledu, který neposkytl viditelnou barevnou legendu.

**Akceptace opravy.** U válce Ø16 vykázat nejmenší hlavní poloměr 8 mm. Chce-li CAD uvádět střední křivost, označit ji samostatně. U desky s dírou Ø10 zachovat informaci o vydutí a správný poloměr 5 mm. [Válec a koule](beh/N_114_polomer.json) · [díra Ø10](beh/13_analyzy.json) · [ruční mapa](mys/GUI_09_krivost.png)

### TXT-01 · P1 · Stejný setback R3 / 6 mm projde na třech hranách a vytvoří vadný STEP na všech dvanácti

Kvádr 60 × 40 × 20 mm. V ručním Zaoblit vyberte s Ctrl tři hrany u jednoho vrcholu, E10, E6 a E5. Zadejte R3 a setback 6 mm. Výsledek má 10 platných ploch a objem 47 768,59 mm³. Přes Upravit parametry změňte jen výběr na **Všechny hrany**. Rychlá kontrola označí těleso jako platné. Přesná kontrola najde 2 vadné plochy z 26. Textové `zaoblit 3 setback 6` reprodukuje tentýž stav.

Běžný export vydá STEP o 597 576 B. Po jeho zpětném načtení má stejnou obálku a objem, ale **8 z 26 ploch je neplatných**. Přísný režim export správně zastaví. Nový je rozsah selhání a průkazný výsledek v souboru STEP. Původní tiket QA3-B13 se týkal lokálního setbacku.

**Akceptace opravy.** Při naprosto stejných parametrech musí rozšíření výběru přinést platný model, nebo se operace musí vrátit s označením problémových hran. Soubor označený jako výrobně způsobilý má projít kontrolou po opětovném načtení. [Tři hrany a běžný export](beh/24_protizkouska.json) · [přísný režim](beh/47_prisne.json) · [vadný STEP pro reprodukci](exporty/91_vadny_step_QA_NEVYROBNI_VADNY.step) · [ruční kontrola](mys/GUI_03_presna_kontrola.jpg)

### TXT-08 · Výrobní DXF · Kóty lze přečíst, při editaci se rozpadnou na jednotlivé objekty

Z desky 80 × 40 × 10 mm vytvořte horní pohled 1:1, celkové kóty a výrobní DXF. V jeho sekci ENTITIES jsou hodnoty 80 a 40 na vrstvě KOTY objekty TEXT. Čáry a šipky jsou samostatné LINE a SOLID. Soubor obsahuje **0 entit DIMENSION**. Zpětné porovnání v MN CADu přitom potvrzuje 80 i 40 mm a vzájemné pokrytí obrysu 100 %. Výrobní DXF vytvořené myší ve starším případu VY-006 má také rozložené kóty.

**Dopad a akceptace.** Dodavatel při změně kóty musí zvlášť upravit text, vynášecí čáry a šipky. Pro editovatelný výrobní DXF nabídnout kótu jako DIMENSION a ověřit změnu v dalším otevření. Jestli je účelem konkrétního exportu výlučně tisk, vyznačit tuto vlastnost exportu v dialogu. Výsledek platí pro dvě prověřená výrobní DXF. [Kontrolovaný DXF](exporty/42_geometrie_listu_TX4Podklad.dxf) · [zpětné porovnání](beh/49_predloha_shoda.json) · [rozbor výkresů](kontroly/rev_vykresy.csv)

### TXT-02 · P2 · Po smrštění 2 % přesná kontrola označí správně vyrobenou díru za chybějící

Deska 80 × 60 × 20 mm, průchozí díra Ø10 na [40, 30, 20]. Textem použijte `smrštění 2`, myší **Nástroje → Formařské nástroje → Smrštění → PE-HD 2 % → Použít**. Oběma cestami vzroste objem z 94,429 na 100,209 cm³ a obálka na 81,6 × 61,2 × 20,4 mm. Funkce Měřit díry najde F7, Ø10,2, skrz, na [40,8, 30,6, 20,4]. Ve stejné přesné kontrole přijde `check.hole-missing` pro prvek „Díra 1“.

**Akceptace opravy.** Po transformaci stále přiřadit nalezenou válcovou plochu k původní díře. Přesná kontrola, seznam děr a poloha musí souhlasit. [Text](beh/58_smrs_pred.json) · [po aplikaci myší](beh/71_smrs_overeni.json) · [nativní model](mys/GUI_smrsteni.mncad)

### TXT-10 · P2 · Uzavření ploch vytvoří platné těleso, ale historie hlásí nulový účinek

Na kopii sešitých šikmých ploch najde přesná kontrola **0 těles a objem 0**. Po `prvek surf.close mode="add" tolerance=0.01` najde přesná kontrola **1 platné těleso**, 6 ploch, 20 784,609691 mm³ a hmotnost 0,163159 kg. CAD souběžně vrátí `effect=none`, nulovou objemovou změnu a varování, že nástroj leží mimo. Stejný výsledný tvar produkuje kopie dílu pořízeného přes ruční rozhraní.

**Akceptace opravy.** Vyhodnotit i přechod od otevřené plochy k objemovému tělesu. Historie operace a přesná geometrická kontrola pak musí říct totéž. [Stav před a po na jednom dílu](beh/R_UZAVRENI.json) · [párové srovnání](MODELY.csv)

### TXT-07 · P2 · Dva výkresy po jednom listu vykázané jako dva listy jednoho výkresu

Na jednom dílu vytvořte samostatný výrobní výkres TX4-V01 (A4) a montážní TX4-M02 (A3). Každý má jeden list. Strojová odpověď v montážním výkresu uvede `sheet=2/2`, po návratu k výrobnímu `sheet=1/2`. V obou skutečných SVG je v razítku správně **List 1/1** a oba formáty papíru odpovídají. Při sestavování dokumentace z těchto zpráv může automat považovat druhý výkres za druhý list prvního.

**Akceptace opravy.** Zveřejnit zvlášť index výkresu a index listu. V tomto příkladu bude pole listu vždy `1/1`. [Protokol na řádcích 12–17](beh/V_01.json) · [výrobní SVG](exporty/V_01_TX4_PrvniJedinyList.svg) · [montážní SVG](exporty/V_01_TX4_DruhyJedinyList.svg)

### TXT-06 · P2 · Stejné měření návaznosti funguje myší i příkazem, volání přes „akce“ oznámí selhání

Na plochách s jedním přechodem zvolte **Návaznost a křivost hran → Všechny hrany**. Ruční panel vrátí 10 hran, 2× G2 a 8 volných. Příkaz `analýza návaznosti` vrátí totéž, včetně výsledků na E4 a E7. Ve stejném dílu vrátí `akce surf.analysis` chybu „nic nevytvořila: bez hlášky“, ačkoli otevře funkční panel.

**Akceptace opravy.** Textové volání má buď vrátit tabulku, nebo úspěšně oznámit otevření panelu a uvést přesný příkaz pro měření. [Nativní běh](beh/A_04.json) · [panel po kliknutí](mys/GUI_06_navaznost.png)

### TXT-03 a TXT-04 · P2 · 2D výpis ignoruje výslovný cíl při předvýběru a protokol ukazuje na chybný řádek

Vytvořte 30mm úsečku e1 a kružnici e2 o R5. Zadejte `2d vyber e1`, potom `2d výpis e2`. Příkaz skončí chybou „nadbytečné zadání e2“. Samotné `2d výpis` popíše předvybranou úsečku. Po `2d vyber nic` vrátí výslovné e2 správně Ø10, plochu 78,5398 mm² a obvod 31,4159 mm. Kliknutí na každou entitu a ruční Výpis ukázaly odpovídající hodnoty.

Vstup má 9 řádků. Chyba nastala na **řádku 5**, nativní struktura i čitelný protokol ukazují **L1**. V druhé dávce dostaly stejnou chybnou adresu tři různé příkazy. Vývojář může hned použít pravidlo „výslovné ID přebíjí předvýběr“ nebo jasně pojmenovat oba cíle, pokud aplikace vyžaduje vyprázdnění výběru. Pro hlášení chyb uchovat zdrojový řádek každého členu dávky. [Vstup 46](vstupy/46_list_2d.txt) · [výsledek](beh/46_list_2d.json) · [ruční výpis](mys/GUI_04_vypis.jpg)

### TXT-05 · P3 · Obecný návod slibuje automatickou vazbu i u cykloidního reduktoru

Vzor `soukolí cyklodisk n 12 dp 80 čep 8 e 2 b 12` vytvoří kotouč s věncem, dva platné díly a **0 vazeb**. Stejná sestava uložená ručním průvodcem má rovněž 0 vazeb. Průvodce konstruktérovi uvádí potřebu hřídele, unašeče a dalších vazeb. Obecný odstavec nápovědy přitom mezi druhy s automatickou vazbou jmenuje i cyklodisk. Během tvorby text dodatečně upozorní na chybějící vazbu.

**Akceptace opravy.** Popis generátoru má před vytvořením dvojice vymezit kinematiku reduktoru a potřebné další díly. Vývojář může tento rozpor uzavřít úpravou nápovědy. [Srovnání N12 oběma cestami](beh/95_cyklo_vazba.json) · [všech 12 sestav](SOUKOLI.csv)

### TXT-11 · Kontrola výrobního výkresu · Ø12 a R6 na stejné kružnici projdou kontrolou duplicit

Při vložení dvou stejných průměrů Ø12 na tutéž díru kontrola správně najde jednu duplicitu. Při zadání jednoho Ø12 a jednoho R6 na stejnou kružnici uvede „Duplicity: žádné“. Obě číselné kóty jsou ve skutečném SVG. Dodatečný kontrolní list se dvěma Ø12 a jedním R6 znovu rozpozná jen pár Ø12. Jde o výrobní doporučení pro kontrolu nadbytečného kótování. Při ověřování duplicity lze porovnat i referenci na stejnou kružnici a vynechat kótu výslovně označenou jako informativní. [Případ Ø12 a R6](beh/N_78_rucni_koty.json) · [kontrolní případ dvou Ø12](beh/N_78_duplicitni_kota.json)

## Co běžným scénářem skutečně prošlo

- **Přepojení uložení v sestavě.** Po změně na druhý válec Ø20 se čep přemístil z [80, 40, 0] na [20, 40, 0] mm. Obě vazby zůstaly vyřešené. [Řádky 2–8](beh/N_124_prepojit.json)
- **Vrtání a závit.** Jeden otvor obsahuje předvrtání Ø6,8, válcové zahloubení Ø20 × 7 a závit M8. CAD naměřil oba válcové úseky a vypsal všechny tři údaje na výkrese. [Otvor v řezu a popis na listu](beh/N_23_vrtak_zahloubeni.json)
- **Pohyb a lisování.** Čep ujel 20 mm za 2 s. V kvazistatickém vratném zdvihu souhlasí síla v 37 vzorcích s tuhostí 10 N/mm, maximum je 250 N při stlačení o 25 mm. Simulovaný střih Ø20 z 10mm desky vytvořil odpad 3 141,593 mm³. Ražení Ø20 do 0,6 mm odebralo 188,496 mm³ bez odpadu. [Výsledky, předpoklady a kroky](kontroly/rev_pohybu.csv)
- **Geometrie pro další operace.** Rovina natočená o 30°, osa i pomocný bod daly po následném vysunutí, vytvoření válce a umístění koule stejné výsledky na obou kopiích. Sjednocení šestiplochého dílu odstranilo dvě plochy a zachovalo 55 124,479095 mm³, v obou cestách shodně. [Reference](beh/R_REF.json) · [sjednocení](beh/R_SJEDNOCENI.json)

## Co brání tvrzení o plné zaměnitelnosti

**Modelové prvky.** Pět neúspěšných konkrétních zkoušek tvoří zesílení se záporným objemem, žebro plechu, po němž zmizí těleso, neplatné šnekové kolo, neplatná záplata a selhání prodloužení plochy. Stačí je přiřadit k existujícím ručním důkazům. Tři kvalifikované shody se týkají diagnostiky uzavření plochy, ztráty ořezu po přesunu řídicího bodu a vynechání dvou otvorů v konkrétním rozvinu. Jedno správné odmítnutí patří objemové kontrole na otevřené ploše. U souřadného systému je doloženo vytvoření záznamu s referencemi. Textový stav vypíše položku historie. Softwarový režim v prohlížeči nemá zobrazení a odečet všech tří pomocných os, které by potvrdily shodný počátek a natočení. [Odůvodnění a přesný běh pro každý z 95 typů](MODELY.csv)

**Překryté 2D objekty a tabulka děr.** Na dvou částečně se překrývajících širokých křivkách potvrdily text i myš změnu pořadí ve výkresových datech. Na obrazovce a v obou SVG zůstala nadřazená stejná modrá křivka. Nová reprodukce rozšiřuje známý QA3-B80. U čtyř různých pozic děr Ø10 se ve výrobním SVG u každé opakuje „4×“. Toto je nové textové potvrzení známého QA1-B04. [Pořadí ze vstupu myší](mys/GUI_2D_ORDER_mys.svg) · [pořadí z textu](mys/GUI_2D_ORDER_text.svg) · [čtyři otvory](beh/N_71_tabulka_der.json)

**Myš a text.** U 10 konkrétních ovladačů skici uvádí sám návod, že jim vlastní textový příkaz chybí. Mezi nimi jsou ořezání, prodloužení a přesuny entit ve skice modeláře. Obdobné nástroje v samostatném 2D editoru fungují v jiném dokumentu. U 23 dalších položek popisuje návod přístup přes JavaScriptové API. Klávesnici a myš pro stavové přepínače, polární uchopení a přímé úpravy v plátně stále nelze posoudit jen z konzole. U každého ze 772 ID je uvedeno, jak silné srovnání je doloženo. [Mapa rozhraní](MAPA_ROZHRANI.csv)

**Zobrazení, video a sdílení.** U vizuálního stylu, řezu a barvy plochy CAD potvrdil příkaz, ale softwarový náhled bez WebGL nedoložil výsledný vzhled v plné 3D grafice. U PNG/WebM se v novém běhu potvrdilo časování pro 2 snímky. Čitelné snímky ani stopu videa tento protokol nedodal. Naopak změnu 2D zoomu přímo ukazují oba snímky. Přenos DXF a STEP ve formě base64 i opětovné otevření samostatně neseného odkazu prošly. Větev umisťující dokument do veřejného úložiště v tomto běhu nemá ověřený výsledek. [Program videa](beh/90_media.json) · [2D před zoomem](mys/GUI_07_zoom_rozsah.png) · [2D po zoomu](mys/GUI_08_zoom_okno.png) · [ověření odkazu](beh/57_sdileni.json)

## Jak najít důkaz a zopakovat případ

Každý záznam v [BEHY.csv](BEHY.csv) páruje vstup `vstupy/<běh>.txt` s nativní odpovědí `beh/<běh>.json`. V nabídce **Nápověda → Textové příkazy** otevřete konzoli (Ctrl+Shift+K), vložte příkazy a spusťte je. Scénář zahájený `záložka …` navazuje na pojmenovaný model v dřívějším běhu. Párové testy mají výchozí kopii přímo v textu vstupu. Kopie s označením R obsahuje uložený výsledek z myši. Kopie T dostává stejnou historii před cílovým prvkem a příkaz ji znovu postaví. Dílčí test ověřuje právě uvedený prvek nebo režim.

K orientaci slouží [nabídka konzole](NABIDKA_TEXT.csv), [příkazy 2D](2D_PRIKAZY.csv), [rozšíření](ROZSIRENI.csv), [skica](SKICA.csv), [vazby](VAZBY.csv), [akce](AKCE.csv) a [výrobní soubory s jejich kontrolními součty](exporty/INDEX.csv). Nativní odpovědi obsahují i odmítnuté vstupy, opravné pokusy a varování CADu. Uvedené počty používají konečný verdikt každého případu. V záložce 2D jsou skutečné řádky vstupu uvedeny zvlášť kvůli TXT-04.
