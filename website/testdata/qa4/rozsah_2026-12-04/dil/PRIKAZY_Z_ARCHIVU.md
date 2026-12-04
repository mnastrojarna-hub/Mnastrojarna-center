# Díl a skica · přesné výsledky převzaté z dřívějšího ručního auditu

Výpis uchovává místní čísla řádků tehdejšího DENIK.md. Při pozdějším prodloužení určuje zdroj jméno bloku, model a citovaná věta. Převzaté případy nejsou nové běhy. Otázky pro další živý průchod jsou uvedené na konci.

## TEXT-04 · Díl · Tvorba / Text / Vymazat referenci středu

**PROŠEL.** Na kvádru 80 × 50 × 5 mm přemístil odkaz na F3 gravírovaný text z revize re50048 na r2b0479. Volba Vymazat referenci obnovila přesně původní revizi re50048.

Očekávaný účinek: Po vymazání explicitní plochy se má text vrátit do původního umístění a obnovit původní geometrii.

Zdroj: DENIK.md, QA26 Text, ř. 322–323 (1. 12. 2026).

Původní ř. 323:

> re50048úběr436,9,266přesněplatné,celýcentrovanýtext.

Původní ř. 323:

> vybranáF3;poOKr2b0479úběr185,1/42%,175přesněplatné,textposunut khraněaoříznut.B19reprodukceuložena. Vymazatreferencivmenuobnovíre50048.

B19 přetrvává pro samotné odkazované umístění textu. Jeho zaznamenané chování zůstává oddělené od úspěšného vymazání reference.

## NVF-07 · Díl · Nástroje / Filtr výběru / Okno vybírá i skryté

**PROŠEL.** V pohledu Horní zahrnovalo okno celý kvádr 90 × 40 × 20 mm. V zapnutém stavu vybralo osm vrcholů, po vypnutí čtyři viditelné.

Očekávaný účinek: Plocha okna a typ vybírané entity zůstanou stejné. Zapnutí musí rozšířit množinu o zakryté vrcholy.

Zdroj: DENIK.md, checkpoint 51, model QA3_MERENI_FILTRY_SJEDNOCENI.mncad, ř. 875–879.

Původní ř. 879:

> Okno přes celý model v Horní: přepínač Okno vybírá i skryté ON vybere8 vrcholů, OFF4 viditelné.

Po zkoušce obnoven filtr Vše a skryté OFF.

## SKD-SPLINE-UZ · Skica / Spline / Přepnout uzavření vybrané spline

**PROŠEL.** V rovinné skice dílu po dokončení čtyřbodové spline přidal přepínač Uzavřená jeden uzavřený profil (4→5). Po otevření stejné entity se počet vrátil na 4.

Očekávaný účinek: Uzavřením právě této křivky má vzniknout jeden dodatečný profil. Opětovné otevření má profil odstranit.

Zdroj: DENIK.md, checkpoint 29, QA35, skica XY, ř. 398–403, QA3_SKICI_KRUZNICE_OBDELNIK_OBLOUK_SPLINE.mncad.

Původní ř. 402:

> Spline4body[−60,−30],[−50,−20],[−40,−30],[−30,−20],Enter dokončí. Panelbody + checkboxUzavřená + paneltečny p0..p3,úhel/váha.

Původní ř. 402:

> Uzavřená zvýší početprofilů4→5,otevřenávrátí4; Zrušitvšechnytečny.

Počítá se jeden přepínač. Důkaz se týká počtu uzavřených profilů, bez metrické kontroly celé křivky.

## SURF-LOFT-PRID · Díl · Plochy / Šablonování ploch / Přidat průřez

**PROŠEL.** K původním dvěma kružnicím přidána do již existujícího prvku Skica3 (XY +20, R26). Potvrzený seznam se změnil z 2→1 na 2→1→3, revize r4805c0. Předchozí dvojice odebrat/přidat Skica1 obnovila přesně r41ba7a.

Očekávaný účinek: Sekce se připojí k seznamu v určené poloze a přepočte se existující prvek bez ztráty původních řezů.

Zdroj: DENIK.md, checkpoint 28, QA-FULL-34, ř. 392–394, QA3_PLOSNE_SABLONOVANI_TRI_PRUREZY.mncad.

Původní ř. 393:

> Přidat Skica1 obnoví r41ba7a.

Původní ř. 394:

> přidat Skica3, pořadí2→1→3 r4805c0.

Samotné přidání není potvrzením jiných způsobů šablonování.

## SURF-LOFT-POR · Díl · Plochy / Šablonování ploch / Přesunout průřez v pořadí

**PROŠEL.** V již vytvořeném tříprůřezovém loftu se třetí sekce po stisku Posunout výš přesunula doprostřed, pořadí 2→1→3 se změnilo na 2→3→1. Revize r5f730c, dvě kuželové pásové plochy, obálka 52 × 52 × 40 mm.

Očekávaný účinek: Změní se pořadí spojovaných průřezů existující plochy, počet řezů zůstane tři a model použije novou posloupnost.

Zdroj: DENIK.md, checkpoint 28, QA-FULL-34, ř. 394, QA3_PLOSNE_SABLONOVANI_TRI_PRUREZY.mncad.

Původní ř. 394:

> přidat Skica3, pořadí2→1→3 r4805c0. Třetí posunout výš:2→3→1 r5f730c, přímkové, bbox52×52×40; vizuálně dvě kuželové pásové plochy.

Směr dolů neobdržel samostatný verdikt. Geometrické pořadí v loftu se liší od pořadí celých prvků v historii.

## SURF-KRIV-HREB · Díl · Plochy / Návaznost a křivost hran / Hřebeny zakřivených hran

**BLOKOVÁN.** Číselná část v GUI na přímce vrátila 0 a pro kružnici R10 hodnotu 0,1 mm⁻¹. Zobrazení vlastních hřebenů v modelu bránil softwarový renderer bez WebGL. I v konzoli mělo Ø16 hodnotu 0,125 mm⁻¹.

Očekávaný účinek: Přímá hrana má mít nulovou křivost, kružnice k=1/R a v náhledu musí být na zakřivené hraně viditelný hřeben.

Zdroj: DENIK.md, checkpoint 25, QA29, ř. 355–357. Samostatný ovladač zobrazen v mys/GUI_navaznost.txt. Konzole: beh/N_114_polomer.json, řádek L7.

Původní ř. 357:

> Hřebeny ukazují obloukyR10 a kružniciR10 správněk0.1,prodlouženépřímky0. Měřítko0→5 lze zadat, vizuální hřebeny bezWebGL nejsou.

Pro číselnou část existuje důkaz; klasifikace celého tlačítka včetně 3D obrazu zůstává blokována. Opakování téhož vstupu v softwarové grafice není potřebné.

## Původní kandidáti před navazujícím živým průchodem

| Širší ID | Přesný stav |
|---|---|
| SURF-52, odebrat průřez | Odebrání jediného průřezu z dvojice skutečně změnilo seznam a správně vyvolalo validaci. Kontrola běžného úspěšného odebrání z trojice na dvojici v plošném loftu schází. DENIK.md, checkpoint 28, ř. 393 uvádí: „Odebrat Skica1, zbývá jedna: r1a0d12 správně odmítá potřebu alespoň dvou skic.“ |
| SURF-37, přesunout řídicí bod tažením | QA29 potvrdil číselný posun; tažení gizmem nešlo kvůli WebGL. Znovu použít jen v prostředí s funkčním WebGL. |
| SURF-39, analyzovat jen vybrané hrany | Archivované mys/GUI_navaznost.txt ukazuje samostatné tlačítko Návaznost vybraných, ale při nulovém výběru neaktivní. Číselný výpočet pro E3/E5 v konzoli má beh/13_analyzy.json, ř. L12. K potvrzení konkrétního vstupu myší je třeba vybrat dvě hrany a porovnat tabulku vybraných s analýzou všech. |
| SURF-39, zobrazit a skrýt mapu | Archivovaný panel nabízí Zebra, Mapa křivosti, Bez mapy a Skrýt barvy a hřebeny. NFP-02/03 již pokrývají další cesty k analýze ploch; zobrazení a odstranění překryvů na vybraném modelu neprokazuje pouhý výčet tlačítek. |
| SETV-015 a SETV-016, předvolba pravoúhlého zobrazení a mřížky | Historická poznámka výslovně uvádí výchozí ON bez přepnutí z Nastavení. ZO-015 a ZO-016 již mají test aktuálního pohledu. V Nastavení změnit předvolbu, vytvořit nový díl a porovnat účinek po opětovném otevření nastavení. |
| SETV-001 až 005, výchozí styl | Na přírubě se po změně předvolby okamžitě viditelně uplatnil drátový styl a bílé pozadí (DENIK.md checkpoint 53, ř. 949). Pět položek popisuje hodnoty jedné volby. Účinek všech pěti při založení nového dokumentu z tohoto testu neplyne. |

Referenční roviny REF-01 až 13 jsou metody uvnitř TV-036. Ř. 79 výslovně spojuje Ručně a jeho volbu Vlastní (počátek, normála, X) na jediné Rovině 10. Osm EXT-END-01 až 08 jsou podmínky ukončení uvnitř TV-002 Vysunout. Jednotlivé geometrické metody zůstávají dohledatelné a nedávají 21 nových příkazů. U SURF-36 má současná revize zvlášť důkazy odstranění posunu CV a zjemnění sítě v addendum_04.md.

## Živá aktualizace kandidátů

Odebrání 3→2 v plošném loftu a výpočet dvou kliknutých hran jsou nyní doložené. V tomto běhu byl také výslovně zapnut přepínač gizma, který v místním rendereru nemá manipulátor k uchopení. Odhalilo se uchování zastaralé analýzy při výměně dokumentu. Přehled včetně známých mezí a dalších zkoušek HELIX-09 obsahuje [živé doplnění](METODY_ZIVE_04.md).
