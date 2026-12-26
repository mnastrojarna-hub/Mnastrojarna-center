# Zkoušky ukončení vysunutí a tažení

Rozsah zahrnuje 8 variant ukončení Vysunutí a 18 scénářů Tažení. Jde o dílčí metody příkazů TV-002 a TV-004. Každý odstavec uvádí zdroj své zkoušky. Čísla řádků míří do původního DENIK.md.

## EXT-END-01

**Na vzdálenost**. Převzatá zkouška QA3.

**Výsledek.** Kvádr 100×80×40, profil 10×10 v XY. Na vzdálenost 20 mm skutečně odebral 2 000 mm³. Hodnoty 0, −20 i „abc“ se změnily na 0,001 bez vysvětlení (U138).

Původní CHECKLIST.csv · PASS cp132 20mm=2000mm³; 0/−20/abc→0,001 U138. QA3_EXT132_DUKAZY.zip; protokolcp132.

- DENIK.md ř. 2155 · ### Checkpoint132 – 2026-12-02
- DENIK.md ř. 2156 · 59exportů38MNCAD21STEP,21platnýchsolidů,7celýchJSONpřesně. Ukončení/4počátky/8způsobůsměru včetněúhlových±X±Y±Z, délka/výška;nulový/rovnoběžnýsměrsprávněchyba. U138tiché0/−20/abc→0,001. Osa válce/zakřivenátečna/druhýsměr/tenkéstěnyzbývají.

## EXT-END-02

**Skrz vše**. Převzatá zkouška QA3.

**Výsledek.** Na témže kvádru protne 10×10 celých 40 mm a odebere 4 000 mm³. Potvrzen platný STEP a nativní příkaz throughAll v r·aa5ec4.

Původní CHECKLIST.csv · PASS cp132 Skrz vše4000mm³, STEP valid. QA3_EXT132_DUKAZY.zip; protokolcp132.

- DENIK.md ř. 2155 · ### Checkpoint132 – 2026-12-02
- DENIK.md ř. 2156 · 59exportů38MNCAD21STEP,21platnýchsolidů,7celýchJSONpřesně. Ukončení/4počátky/8způsobůsměru včetněúhlových±X±Y±Z, délka/výška;nulový/rovnoběžnýsměrsprávněchyba. U138tiché0/−20/abc→0,001. Osa válce/zakřivenátečna/druhýsměr/tenkéstěnyzbývají.

- [QA3_EXT132_SKRZ_VSE.mncad](QA3_EXT132_SKRZ_VSE.mncad)

## EXT-END-03

**K dalšímu**. Převzatá zkouška QA3.

**Výsledek.** Na kontrolním kvádru 100×80×40 odebralo ukončení K dalšímu 4 000 mm³, což pro otvor 10×10 odpovídá 40 mm. Po dokončení uložení a porovnání celého JSON.

Původní CHECKLIST.csv · PASS cp132 K dalšímu4000mm³, potvrzenícelýJSON. QA3_EXT132_DUKAZY.zip; protokolcp132.

- DENIK.md ř. 2155 · ### Checkpoint132 – 2026-12-02
- DENIK.md ř. 2156 · 59exportů38MNCAD21STEP,21platnýchsolidů,7celýchJSONpřesně. Ukončení/4počátky/8způsobůsměru včetněúhlových±X±Y±Z, délka/výška;nulový/rovnoběžnýsměrsprávněchyba. U138tiché0/−20/abc→0,001. Osa válce/zakřivenátečna/druhýsměr/tenkéstěnyzbývají.

## EXT-END-04

**Nový přímý běh 4. 12. 2026.** Původní uložený model QA3_EXT132_SKRZ_VSE.mncad byl použit v nové kartě. Vysunutí 1 → Upravit parametry → Ukončení → K vrcholu → Vyberte bod. Přímým kliknutím na horní roh v izometrickém pohledu byl přijat Vrchol 3. Původní vzdálenost 20 mm je v zadání staré skici, ale skutečný úběr se opírá o vrchol. Kvádr ukázal 320 000 a poté 440 000 mm³. Vysunutí 1 po dokončení odebralo 4 000 a 5 500 mm³, výsledkem bylo 316,0 a 434,5 cm³. Návrhová plocha profilu je v obou exportech 100 mm². Revize r·bf3073 a r·eeea23.

[QA_EXT04_VRCHOL_Z40.mncad](QA_EXT04_VRCHOL_Z40.mncad) · [QA_EXT04_VRCHOL_Z55.mncad](QA_EXT04_VRCHOL_Z55.mncad)

**K vrcholu**. Převzatá zkouška QA3.

**Výsledek.** Šikmá rovina 30° na kvádru 60×40×20, kružnice Ø12, obrácený směr odebrání. Myší zvolen skutečný vrchol č. 8 (60,40,0). Z 48 cm³ ubylo 2 279,3 mm³, kontrola hlásila platný výsledek. Zápis neobsahuje odměření samotné koncové roviny.

Původní CHECKLIST.csv · DÍLČÍ PRŮCHOD. DENIK.md.

- DENIK.md ř. 11 · - REF-3PT: kvádr60×40×20. Rovina třemi body: počátek přes nabídku, druhý vrchol7 (60,40,20), třetí vrchol1 (0,0,20), výběr přímo v náhledu. Normála(0,5547;−0,8321;0), bez chyby. Záměrně třetí bod=vrchol7 správně hlásí kolinearitu; opravou vrcholu1 chyba odstraněna.
- DENIK.md ř. 12 · - REF-ANGLE: rovina pod úhlem k ploše kolem hrany: klik horníF6, hranaE10, úhel30. Počátek(30,0,20), normála(0;−0,5;0,866). Skica na této pomocné rovině úspěšně založena. Samotná rovina není v softwarovém rendereru zobrazena (přiznané omezení prostředí).
- DENIK.md ř. 13 · - EXT-VERTEX: kružniceØ12 v počátku šikmé roviny; odebrat, opačný směr, k vrcholu8(60,40,0) vybranému klikem. Úběr2279,3mm³,48→45,7cm³, rychle platné.
- DENIK.md ř. 15 · Checkpoint QA-FULL-02_REFERENCE.mncad r·b34a4f uložen GUI. Poslední stav: tab8,dokumentQA-FULL-02REFERENCE, pohledSpodní, bez dialogu.

## EXT-END-05

**K ploše**. Převzatá zkouška QA3.

**Výsledek.** Volba K ploše, myší zvolena F6. Odebráno 4 000 mm³ přes zbývajících 40 mm tělesa profilem 10×10.

Původní CHECKLIST.csv · PASS cp132 myšíF6,4000mm³. QA3_EXT132_DUKAZY.zip; protokolcp132.

- DENIK.md ř. 2155 · ### Checkpoint132 – 2026-12-02
- DENIK.md ř. 2156 · 59exportů38MNCAD21STEP,21platnýchsolidů,7celýchJSONpřesně. Ukončení/4počátky/8způsobůsměru včetněúhlových±X±Y±Z, délka/výška;nulový/rovnoběžnýsměrsprávněchyba. U138tiché0/−20/abc→0,001. Osa válce/zakřivenátečna/druhýsměr/tenkéstěnyzbývají.

## EXT-END-06

**Nový přímý běh 4. 12. 2026.** Ve stejném přípravku s profilem XY0 zvoleno Odsazeně od plochy, v izometrickém náhledu kliknuta horní plocha F6, při výšce 55 její střed (50,40,55). Odsazení změněno na +7 a potvrzeno. Při Z55 bylo odebráno 4 800 mm³, při výhradní změně základny na Z47 odebráno 4 000 mm³. Objem těles podle GUI 435,2 a 372,0 cm³. Zbývající stěna počítaná z ověřeného úběru a plochy profilu je 7 mm v obou případech. Revize r·42b3cf a r·bde9f5. Historická závada při kombinaci se šikmou skicovací rovinou se tímto výsledkem neuzavírá.

[QA_EXT06_F6_PLUS7_Z55.mncad](QA_EXT06_F6_PLUS7_Z55.mncad) · [QA_EXT06_F6_PLUS7_Z47.mncad](QA_EXT06_F6_PLUS7_Z47.mncad)

**Odsazeně od plochy**. Převzatá zkouška QA3.

**Výsledek.** Na stejném dílu nakliknuta spodní plocha F5, offset 5 mm. Odebrání zanechalo 46,4 cm³ a 8 platných ploch. Samostatné měření F5–F8 potvrdilo 5 mm a ΔZ 5. Při zvětšení základny Z20→30 se skica nepřesunula s aktualizovanou pomocnou rovinou. Tento samostatný nedostatek parametrické návaznosti zůstává.

Původní CHECKLIST.csv · DÍLČÍ PRŮCHOD. DENIK.md.

- DENIK.md ř. 11 · - REF-3PT: kvádr60×40×20. Rovina třemi body: počátek přes nabídku, druhý vrchol7 (60,40,20), třetí vrchol1 (0,0,20), výběr přímo v náhledu. Normála(0,5547;−0,8321;0), bez chyby. Záměrně třetí bod=vrchol7 správně hlásí kolinearitu; opravou vrcholu1 chyba odstraněna.
- DENIK.md ř. 12 · - REF-ANGLE: rovina pod úhlem k ploše kolem hrany: klik horníF6, hranaE10, úhel30. Počátek(30,0,20), normála(0;−0,5;0,866). Skica na této pomocné rovině úspěšně založena. Samotná rovina není v softwarovém rendereru zobrazena (přiznané omezení prostředí).
- DENIK.md ř. 14 · - EXT-OFFSET: změna stejného vysunutí na Odsazeně od plochy, klikem spodníF5 v pohleduSpodní, odsazení5. Výsledek46,4cm³, přesně platný8ploch. Ještě změřit skutečnou zbytkovou tloušťku a změnovou návaznost! Neoznačovat scénář plně dokončený.
- DENIK.md ř. 15 · Checkpoint QA-FULL-02_REFERENCE.mncad r·b34a4f uložen GUI. Poslední stav: tab8,dokumentQA-FULL-02REFERENCE, pohledSpodní, bez dialogu.
- DENIK.md ř. 18 · - EXT-OFFSET: měření v GUI F5–F8 potvrdilo5mm, ΔZ5, úhel180°. Cílový zbytek skutečně zachován.
- DENIK.md ř. 19 · - REF-LINK závada: kvádrZ20→30 přes Upravit parametry. Rovina2 v panelu správněpočátekZ30, normála(0;−0,5;0,866), ale navazující odebrání zůstalo níže, horníplocha již celistvá. Před V46,4cm³/8ploch, po V70,3cm³/9ploch; oba přesněplatné. Repro soubor QA-FULL-02_REFERENCE_Z30_NAVAZNOST.mncad r85f9bd. Požadavek: skica musí následovat změnu pomocné roviny. Rozlišit případný záměr statické kopie od chybějící UX informace; GUI skicu označilo Rovina2, bez upozornění na ztrátu asociativity.

## EXT-END-07

**K tělesu**. Převzatá zkouška QA3.

**Výsledek.** Ukončení K tělesu na přípravku 100×80×40 odebralo 4 000 mm³. Tím je doložen tento průběh s jedním cílovým tělesem.

Původní CHECKLIST.csv · PASS cp132 K tělesu4000mm³. QA3_EXT132_DUKAZY.zip; protokolcp132.

- DENIK.md ř. 2155 · ### Checkpoint132 – 2026-12-02
- DENIK.md ř. 2156 · 59exportů38MNCAD21STEP,21platnýchsolidů,7celýchJSONpřesně. Ukončení/4počátky/8způsobůsměru včetněúhlových±X±Y±Z, délka/výška;nulový/rovnoběžnýsměrsprávněchyba. U138tiché0/−20/abc→0,001. Osa válce/zakřivenátečna/druhýsměr/tenkéstěnyzbývají.

## EXT-END-08

**Střední rovina**. Převzatá zkouška QA3.

**Výsledek.** Kvádr 100×80×40, profil 10×10 v rovině spodku. Symetrická délka 20 mm odebere uvnitř základny jen 10 mm, tedy 1 000 mm³.

Původní CHECKLIST.csv · PASS cp132 symetricky20,1000mm³ uvnitřzákladu. QA3_EXT132_DUKAZY.zip; protokolcp132.

- DENIK.md ř. 2155 · ### Checkpoint132 – 2026-12-02
- DENIK.md ř. 2156 · 59exportů38MNCAD21STEP,21platnýchsolidů,7celýchJSONpřesně. Ukončení/4počátky/8způsobůsměru včetněúhlových±X±Y±Z, délka/výška;nulový/rovnoběžnýsměrsprávněchyba. U138tiché0/−20/abc→0,001. Osa válce/zakřivenátečna/druhýsměr/tenkéstěnyzbývají.

## SWEEP-01

**Profil ze skici**. Převzatá zkouška QA3.

**Výsledek.** Skicovaný kruh Ø8 v XY, dráha XZ kruhový oblouk R40 v rozsahu 270°. Přidání na prázdném modelu ve volbě Sledovat dráhu vytvořilo 9 474,8 mm³ (r·17fb45).

Původní CHECKLIST.csv · PROŠLO; V9474,8 mm³; Frenet 4 platné. QA3, DENIK; modely QA-FULL-22/23.

- DENIK.md ř. 294 · ## QA3 – tažení (TV-004, 18 podscénářů)
- DENIK.md ř. 295 · QA-FULL-22: kružniceØ8 XY v počátku myší; oblouk středem XZ střed40,0, začátek0,0, konec40,40. Výsledek CCW270° (ne kratší90°). Přidat/Sledovat dráhu r17fb45 V9474,8. Frenet r174487 stejný obal88×8×88,4 přesně platné plochy. Vestavěná kružniceØ10 r539dc2 V14804,4,obal90×10×90.

## SWEEP-02

**Kružnice bez skici**. Převzatá zkouška QA3.

**Výsledek.** Při dostupnosti dvou skic vestavěná kružnice Ø10 na oblouku vytvořila 14 804,4 mm³ a obálku 90×10×90. Při přípravě pouze jedné skici dráhy je vstup do dialogu chybně zablokován požadavkem na dvě skici (B16).

Původní CHECKLIST.csv · GEOMETRIE PROŠLA; otevření s jedinou skicou BLOKOVÁNO aplikací B16. QA3, DENIK; modely QA-FULL-22/23.

- DENIK.md ř. 295 · QA-FULL-22: kružniceØ8 XY v počátku myší; oblouk středem XZ střed40,0, začátek0,0, konec40,40. Výsledek CCW270° (ne kratší90°). Přidat/Sledovat dráhu r17fb45 V9474,8. Frenet r174487 stejný obal88×8×88,4 přesně platné plochy. Vestavěná kružniceØ10 r539dc2 V14804,4,obal90×10×90.
- DENIK.md ř. 298 · QA-FULL-23: nejprve jediná skica lomené dráhy XZ (0,0)→(0,40)→(40,40). Tlačítko Tažení odmítá otevření: „Tažení potřebuje dvě skici: profil a dráhu.“ Nelze zvolit Kružnice bez skici: QA3-B16. Přidána XY skica obdélníku ze středu12×8 myší. Tažení předvolí otevřenou Skicu1 jako profil a uzavřenou Skicu2 jako dráhu; nutno v obou seznamech prohodit.

## SWEEP-03

**Sledovat dráhu**. Převzatá zkouška QA3.

**Výsledek.** Skicovaný kruh Ø8, oblouk R40/270°, Sledovat dráhu. Objem 9 474,8 mm³ odpovídá ploše průřezu krát délce dráhy. Samostatná pravoúhlá dráha s 12×8 dala 7 680 mm³.

Původní CHECKLIST.csv · PROŠLO, 9474,8 a7680 mm³. QA3, DENIK; modely QA-FULL-22/23.

- DENIK.md ř. 295 · QA-FULL-22: kružniceØ8 XY v počátku myší; oblouk středem XZ střed40,0, začátek0,0, konec40,40. Výsledek CCW270° (ne kratší90°). Přidat/Sledovat dráhu r17fb45 V9474,8. Frenet r174487 stejný obal88×8×88,4 přesně platné plochy. Vestavěná kružniceØ10 r539dc2 V14804,4,obal90×10×90.
- DENIK.md ř. 298 · QA-FULL-23: nejprve jediná skica lomené dráhy XZ (0,0)→(0,40)→(40,40). Tlačítko Tažení odmítá otevření: „Tažení potřebuje dvě skici: profil a dráhu.“ Nelze zvolit Kružnice bez skici: QA3-B16. Přidána XY skica obdélníku ze středu12×8 myší. Tažení předvolí otevřenou Skicu1 jako profil a uzavřenou Skicu2 jako dráhu; nutno v obou seznamech prohodit.
- DENIK.md ř. 299 · Pravoúhlý roh re78418:46×8×46,V7680,10 přesně platných ploch. Zaoblený rc147da:stejný obal,V7618,2,13 platných. Transformovaný r9cb02c:52×8×40,V3,1cm³,neplatné F5/F7,UI upozorní (nápověda říká pro hladké dráhy). Obnoveno Zaoblený a uloženo QA3_TAZENI_ZAOBLENY_ROH.mncad.

## SWEEP-04

**Frenet**. Převzatá zkouška QA3.

**Výsledek.** Frenet na skicovaném kruhu Ø8 a oblouku R40/270°. r·174487, obálka 88×8×88, přesně platné čtyři plochy. Prostorová dráha s torzí v tomto běhu vyzkoušena nebyla.

Původní CHECKLIST.csv · PROŠLO; 4 plochy; prostorová dráha ZBÝVÁ. QA3, DENIK; modely QA-FULL-22/23.

- DENIK.md ř. 295 · QA-FULL-22: kružniceØ8 XY v počátku myší; oblouk středem XZ střed40,0, začátek0,0, konec40,40. Výsledek CCW270° (ne kratší90°). Přidat/Sledovat dráhu r17fb45 V9474,8. Frenet r174487 stejný obal88×8×88,4 přesně platné plochy. Vestavěná kružniceØ10 r539dc2 V14804,4,obal90×10×90.

## SWEEP-05

**Pevná orientace**. Převzatá zkouška QA3.

**Výsledek.** Pevná orientace na přímce Z60 u obdélníku 12×8 s −0,5 otáčky a koncovým měřítkem 0,5 poskytla analyticky správných 3 360 mm³, 6 platných ploch. Na R40/270° a plném Ø10 vznikl vizuální přehyb při třech formálně platných plochách (r·d8ba60, 90×10×80, zhruba 3 142 mm³). Výrobní použitelnost této mezní geometrie zůstává neprokázaná.

Původní CHECKLIST.csv · DÍLČÍ: oblouk r d8ba60 3 plochy platné, V3141,6; geometrický přehyb potřebuje došetření. Přímá +kroucení platná. QA3, DENIK; modely QA-FULL-22/23.

- DENIK.md ř. 295 · QA-FULL-22: kružniceØ8 XY v počátku myší; oblouk středem XZ střed40,0, začátek0,0, konec40,40. Výsledek CCW270° (ne kratší90°). Přidat/Sledovat dráhu r17fb45 V9474,8. Frenet r174487 stejný obal88×8×88,4 přesně platné plochy. Vestavěná kružniceØ10 r539dc2 V14804,4,obal90×10×90.
- DENIK.md ř. 297 · Pevná orientace, plnýØ10, oblouk270: rd8ba60,90×10×80,V3,1cm³,3 plochy přesně platné; vizuálně přehnuté v místě, kde tečna dráhy leží v rovině profilu. Uloženo QA3_TAZENI_PEVNA_ORIENTACE_270.mncad jako technicky hraniční případ k došetření, ne automaticky výrobně správný model.
- DENIK.md ř. 298 · QA-FULL-23: nejprve jediná skica lomené dráhy XZ (0,0)→(0,40)→(40,40). Tlačítko Tažení odmítá otevření: „Tažení potřebuje dvě skici: profil a dráhu.“ Nelze zvolit Kružnice bez skici: QA3-B16. Přidána XY skica obdélníku ze středu12×8 myší. Tažení předvolí otevřenou Skicu1 jako profil a uzavřenou Skicu2 jako dráhu; nutno v obou seznamech prohodit.
- DENIK.md ř. 300 · Přidána Skica3: přímá XZ (0,0)→(0,60), myší; kontextové Posunout výš ji správně přesune před Tažení1. ProfilSkica2,dráhaSkica3,Transformovaný,kroucení90°,měřítko0,5: r5f81b6,12,5×10,8×60,V3360,6 přesně platných ploch. Analyticky96×60×(1+0,5+0,25)/3=3360.
- DENIK.md ř. 301 · Kroucení0°,Otáčky−0,5,Pevná orientace: ra212eb,13,3×12,4×60,V3360,6 přesně platných. Undo vrací pouze poslední změnu orientace r179796; Redo ra212eb. Uloženo QA3_TAZENI_KROUCENI_MINUS180_MERITKO05.mncad. Vodicí křivka a booleovské operace nad existujícím tělesem zbývají.

- [QA3_TAZENI_KROUCENI_MINUS180_MERITKO05.mncad](QA3_TAZENI_KROUCENI_MINUS180_MERITKO05.mncad)

## SWEEP-06

**Vodicí křivka**. Převzatá zkouška QA3.

**Výsledek.** Profil XY 12×8 mm, dráha Z60. Vodicí skica YZ+20 s úsečkou mezi (−20,0) a (20,60), natočení i otáčky nula, měřítko 1. Výsledek r·2d4f9c, obálka 14,4×14,4×60, objem 5 760 mm³, 6 platných ploch.

Původní CHECKLIST.csv · OVĚŘENO dílčí. DENIK, pozorování GUI před restartem.

- DENIK.md ř. 298 · QA-FULL-23: nejprve jediná skica lomené dráhy XZ (0,0)→(0,40)→(40,40). Tlačítko Tažení odmítá otevření: „Tažení potřebuje dvě skici: profil a dráhu.“ Nelze zvolit Kružnice bez skici: QA3-B16. Přidána XY skica obdélníku ze středu12×8 myší. Tažení předvolí otevřenou Skicu1 jako profil a uzavřenou Skicu2 jako dráhu; nutno v obou seznamech prohodit.
- DENIK.md ř. 305 · Checkpoint18: všech8 zápisů ověřeno succeeded, základní dokumenty verze16, report7. Původní browser taby po obnově nejsou dostupné. Nový tab1, stejný CAD. Po checkpointu18 byla ještě úspěšně ověřena vodicí křivka: Skica4 naYZ+20, úsečka lokálně(−20,0)→(20,60), předřazena v historii. Tažení Skica2 (12×8), dráhaSkica3 (Z60), vodicíSkica4, kroucení0,otáčky0,měřítko1,Sledovat dráhu: r2d4f9c, obal14,4×14,4×60,V5760,6 přesně platných ploch. Nativní download b8631b98-6685-48dc-b1ba-f2de73e5b72a.

## SWEEP-07

**Kroucení ve stupních**. Převzatá zkouška QA3.

**Výsledek.** Obdélník 12×8, přímka Z60, kroucení +90° a měřítko 0,5. Obálka 12,5×10,8×60, objem 3 360 mm³, šest přesně platných ploch, r·5f81b6.

Původní CHECKLIST.csv · PROŠLO; V3360, 6 ploch, r5f81b6. QA3, DENIK; modely QA-FULL-22/23.

- DENIK.md ř. 298 · QA-FULL-23: nejprve jediná skica lomené dráhy XZ (0,0)→(0,40)→(40,40). Tlačítko Tažení odmítá otevření: „Tažení potřebuje dvě skici: profil a dráhu.“ Nelze zvolit Kružnice bez skici: QA3-B16. Přidána XY skica obdélníku ze středu12×8 myší. Tažení předvolí otevřenou Skicu1 jako profil a uzavřenou Skicu2 jako dráhu; nutno v obou seznamech prohodit.
- DENIK.md ř. 300 · Přidána Skica3: přímá XZ (0,0)→(0,60), myší; kontextové Posunout výš ji správně přesune před Tažení1. ProfilSkica2,dráhaSkica3,Transformovaný,kroucení90°,měřítko0,5: r5f81b6,12,5×10,8×60,V3360,6 přesně platných ploch. Analyticky96×60×(1+0,5+0,25)/3=3360.

## SWEEP-08

**Kroucení v otáčkách**. Převzatá zkouška QA3.

**Výsledek.** Na stejném profilu a dráze zadáno −0,5 otáčky při nule stupňů. Obálka 13,3×12,4×60, objem 3 360 mm³, šest platných ploch, r·a212eb. Undo/redo obnovily revizi.

Původní CHECKLIST.csv · PROŠLO; V3360,6 ploch, ra212eb. QA3, DENIK; modely QA-FULL-22/23.

- DENIK.md ř. 298 · QA-FULL-23: nejprve jediná skica lomené dráhy XZ (0,0)→(0,40)→(40,40). Tlačítko Tažení odmítá otevření: „Tažení potřebuje dvě skici: profil a dráhu.“ Nelze zvolit Kružnice bez skici: QA3-B16. Přidána XY skica obdélníku ze středu12×8 myší. Tažení předvolí otevřenou Skicu1 jako profil a uzavřenou Skicu2 jako dráhu; nutno v obou seznamech prohodit.
- DENIK.md ř. 300 · Přidána Skica3: přímá XZ (0,0)→(0,60), myší; kontextové Posunout výš ji správně přesune před Tažení1. ProfilSkica2,dráhaSkica3,Transformovaný,kroucení90°,měřítko0,5: r5f81b6,12,5×10,8×60,V3360,6 přesně platných ploch. Analyticky96×60×(1+0,5+0,25)/3=3360.
- DENIK.md ř. 301 · Kroucení0°,Otáčky−0,5,Pevná orientace: ra212eb,13,3×12,4×60,V3360,6 přesně platných. Undo vrací pouze poslední změnu orientace r179796; Redo ra212eb. Uloženo QA3_TAZENI_KROUCENI_MINUS180_MERITKO05.mncad. Vodicí křivka a booleovské operace nad existujícím tělesem zbývají.

- [QA3_TAZENI_KROUCENI_MINUS180_MERITKO05.mncad](QA3_TAZENI_KROUCENI_MINUS180_MERITKO05.mncad)

## SWEEP-09

**Měřítko koncového profilu**. Převzatá zkouška QA3.

**Výsledek.** Koncové měřítko 0,5 na přímce Z60, počáteční plocha 12×8. Ověřený objem 3 360 mm³ odpovídá 96×60×(1+0,5+0,25)/3. Test nedokládá nulové či záporné měřítko.

Původní CHECKLIST.csv · PROŠLO s kroucením; nula/záporné ZBÝVÁ. QA3, DENIK; modely QA-FULL-22/23.

- DENIK.md ř. 298 · QA-FULL-23: nejprve jediná skica lomené dráhy XZ (0,0)→(0,40)→(40,40). Tlačítko Tažení odmítá otevření: „Tažení potřebuje dvě skici: profil a dráhu.“ Nelze zvolit Kružnice bez skici: QA3-B16. Přidána XY skica obdélníku ze středu12×8 myší. Tažení předvolí otevřenou Skicu1 jako profil a uzavřenou Skicu2 jako dráhu; nutno v obou seznamech prohodit.
- DENIK.md ř. 300 · Přidána Skica3: přímá XZ (0,0)→(0,60), myší; kontextové Posunout výš ji správně přesune před Tažení1. ProfilSkica2,dráhaSkica3,Transformovaný,kroucení90°,měřítko0,5: r5f81b6,12,5×10,8×60,V3360,6 přesně platných ploch. Analyticky96×60×(1+0,5+0,25)/3=3360.
- DENIK.md ř. 301 · Kroucení0°,Otáčky−0,5,Pevná orientace: ra212eb,13,3×12,4×60,V3360,6 přesně platných. Undo vrací pouze poslední změnu orientace r179796; Redo ra212eb. Uloženo QA3_TAZENI_KROUCENI_MINUS180_MERITKO05.mncad. Vodicí křivka a booleovské operace nad existujícím tělesem zbývají.

- [QA3_TAZENI_KROUCENI_MINUS180_MERITKO05.mncad](QA3_TAZENI_KROUCENI_MINUS180_MERITKO05.mncad)

## SWEEP-10

**Pravoúhlý přechod**. Převzatá zkouška QA3.

**Výsledek.** Dvouúseková dráha XZ (0,0)→(0,40)→(40,40), profil 12×8. Pravoúhlý roh r·e78418 vytvořil 46×8×46 a 7 680 mm³, deset platných ploch.

Původní CHECKLIST.csv · PROŠLO; obal46×8×46, V7680,10 ploch, re78418. QA3, DENIK; modely QA-FULL-22/23.

- DENIK.md ř. 298 · QA-FULL-23: nejprve jediná skica lomené dráhy XZ (0,0)→(0,40)→(40,40). Tlačítko Tažení odmítá otevření: „Tažení potřebuje dvě skici: profil a dráhu.“ Nelze zvolit Kružnice bez skici: QA3-B16. Přidána XY skica obdélníku ze středu12×8 myší. Tažení předvolí otevřenou Skicu1 jako profil a uzavřenou Skicu2 jako dráhu; nutno v obou seznamech prohodit.
- DENIK.md ř. 299 · Pravoúhlý roh re78418:46×8×46,V7680,10 přesně platných ploch. Zaoblený rc147da:stejný obal,V7618,2,13 platných. Transformovaný r9cb02c:52×8×40,V3,1cm³,neplatné F5/F7,UI upozorní (nápověda říká pro hladké dráhy). Obnoveno Zaoblený a uloženo QA3_TAZENI_ZAOBLENY_ROH.mncad.

## SWEEP-11

**Zaoblený přechod**. Převzatá zkouška QA3.

**Výsledek.** Týž ostrý roh a profil 12×8, přechod Zaoblený. Obálka 46×8×46, objem 7 618,2 mm³, 13 platných ploch r·c147da.

Původní CHECKLIST.csv · PROŠLO; V7618,2,13 ploch, rc147da. QA3, DENIK; modely QA-FULL-22/23.

- DENIK.md ř. 298 · QA-FULL-23: nejprve jediná skica lomené dráhy XZ (0,0)→(0,40)→(40,40). Tlačítko Tažení odmítá otevření: „Tažení potřebuje dvě skici: profil a dráhu.“ Nelze zvolit Kružnice bez skici: QA3-B16. Přidána XY skica obdélníku ze středu12×8 myší. Tažení předvolí otevřenou Skicu1 jako profil a uzavřenou Skicu2 jako dráhu; nutno v obou seznamech prohodit.
- DENIK.md ř. 299 · Pravoúhlý roh re78418:46×8×46,V7680,10 přesně platných ploch. Zaoblený rc147da:stejný obal,V7618,2,13 platných. Transformovaný r9cb02c:52×8×40,V3,1cm³,neplatné F5/F7,UI upozorní (nápověda říká pro hladké dráhy). Obnoveno Zaoblený a uloženo QA3_TAZENI_ZAOBLENY_ROH.mncad.

## SWEEP-12

**Transformovaný přechod**. Převzatá zkouška QA3.

**Výsledek.** Transformovaný přechod na přímce Z60, profil 12×8 a kroucení +90°, měřítko 0,5: 3 360 mm³ a 6 platných ploch. Na dvouúsekové 90° dráze (40+40) stejná volba dala r·9cb02c, obálku 52×8×40, neplatné F5/F7. CAD upozornil a nápověda vyhrazuje tuto volbu pro hladké dráhy. Oba výsledky zůstávají v evidenci.

Původní CHECKLIST.csv · Roh: neplatné F5/F7, UI správně hlásí; přímá s kroucením platná. QA3, DENIK; modely QA-FULL-22/23.

- DENIK.md ř. 298 · QA-FULL-23: nejprve jediná skica lomené dráhy XZ (0,0)→(0,40)→(40,40). Tlačítko Tažení odmítá otevření: „Tažení potřebuje dvě skici: profil a dráhu.“ Nelze zvolit Kružnice bez skici: QA3-B16. Přidána XY skica obdélníku ze středu12×8 myší. Tažení předvolí otevřenou Skicu1 jako profil a uzavřenou Skicu2 jako dráhu; nutno v obou seznamech prohodit.
- DENIK.md ř. 299 · Pravoúhlý roh re78418:46×8×46,V7680,10 přesně platných ploch. Zaoblený rc147da:stejný obal,V7618,2,13 platných. Transformovaný r9cb02c:52×8×40,V3,1cm³,neplatné F5/F7,UI upozorní (nápověda říká pro hladké dráhy). Obnoveno Zaoblený a uloženo QA3_TAZENI_ZAOBLENY_ROH.mncad.
- DENIK.md ř. 300 · Přidána Skica3: přímá XZ (0,0)→(0,60), myší; kontextové Posunout výš ji správně přesune před Tažení1. ProfilSkica2,dráhaSkica3,Transformovaný,kroucení90°,měřítko0,5: r5f81b6,12,5×10,8×60,V3360,6 přesně platných ploch. Analyticky96×60×(1+0,5+0,25)/3=3360.

## SWEEP-13

**Tenká stěna ven**. Převzatá zkouška QA3.

**Výsledek.** Původní Ø10 vedený po oblouku R40/270°. Ven 2 mm. Vnitřní/vnější průměr 10/14, 14 212,2 mm³, r·39e356. Přesně platné čtyři plochy.

Původní CHECKLIST.csv · PROŠLO; Ø14/10,V14212,2,4 plochy, r39e356. QA3, DENIK; modely QA-FULL-22/23.

- DENIK.md ř. 295 · QA-FULL-22: kružniceØ8 XY v počátku myší; oblouk středem XZ střed40,0, začátek0,0, konec40,40. Výsledek CCW270° (ne kratší90°). Přidat/Sledovat dráhu r17fb45 V9474,8. Frenet r174487 stejný obal88×8×88,4 přesně platné plochy. Vestavěná kružniceØ10 r539dc2 V14804,4,obal90×10×90.
- DENIK.md ř. 296 · Tenká stěna: dovnitř2 r3a4cb8 Ø10/6,V9474,8; dvě tloušťky ven2/dovnitř1 r1dd851 Ø14/8,V19541,8; na střed2 rd2d2c6 Ø12/8,V11843,5; ven2 r39e356 Ø14/10,V14212,2. Všechny4 přesně platné plochy. t6 dovnitř přiR5 správně odmítnuto konkrétní hláškou r e885dc, Storno obnovilo r39e356.

## SWEEP-14

**Tenká stěna dovnitř**. Převzatá zkouška QA3.

**Výsledek.** Původní Ø10 vedený po oblouku R40/270°. Dovnitř 2 mm. Vnější/vnitřní Ø10/6, 9 474,8 mm³, r·3a4cb8. Tloušťku 6 při R5 aplikace správně odmítla. Přesně platné čtyři plochy.

Původní CHECKLIST.csv · PROŠLO; Ø10/6,V9474,8,4 plochy,r3a4cb8; t6 odmítnuto. QA3, DENIK; modely QA-FULL-22/23.

- DENIK.md ř. 295 · QA-FULL-22: kružniceØ8 XY v počátku myší; oblouk středem XZ střed40,0, začátek0,0, konec40,40. Výsledek CCW270° (ne kratší90°). Přidat/Sledovat dráhu r17fb45 V9474,8. Frenet r174487 stejný obal88×8×88,4 přesně platné plochy. Vestavěná kružniceØ10 r539dc2 V14804,4,obal90×10×90.
- DENIK.md ř. 296 · Tenká stěna: dovnitř2 r3a4cb8 Ø10/6,V9474,8; dvě tloušťky ven2/dovnitř1 r1dd851 Ø14/8,V19541,8; na střed2 rd2d2c6 Ø12/8,V11843,5; ven2 r39e356 Ø14/10,V14212,2. Všechny4 přesně platné plochy. t6 dovnitř přiR5 správně odmítnuto konkrétní hláškou r e885dc, Storno obnovilo r39e356.

## SWEEP-15

**Tenká stěna na střed**. Převzatá zkouška QA3.

**Výsledek.** Původní Ø10 vedený po oblouku R40/270°. Na střed 2 mm. Vnější/vnitřní Ø12/8, 11 843,5 mm³, r·d2d2c6. Přesně platné čtyři plochy.

Původní CHECKLIST.csv · PROŠLO; Ø12/8,V11843,5,4 plochy,rd2d2c6. QA3, DENIK; modely QA-FULL-22/23.

- DENIK.md ř. 295 · QA-FULL-22: kružniceØ8 XY v počátku myší; oblouk středem XZ střed40,0, začátek0,0, konec40,40. Výsledek CCW270° (ne kratší90°). Přidat/Sledovat dráhu r17fb45 V9474,8. Frenet r174487 stejný obal88×8×88,4 přesně platné plochy. Vestavěná kružniceØ10 r539dc2 V14804,4,obal90×10×90.
- DENIK.md ř. 296 · Tenká stěna: dovnitř2 r3a4cb8 Ø10/6,V9474,8; dvě tloušťky ven2/dovnitř1 r1dd851 Ø14/8,V19541,8; na střed2 rd2d2c6 Ø12/8,V11843,5; ven2 r39e356 Ø14/10,V14212,2. Všechny4 přesně platné plochy. t6 dovnitř přiR5 správně odmítnuto konkrétní hláškou r e885dc, Storno obnovilo r39e356.

## SWEEP-16

**Tenká stěna dvě tloušťky**. Převzatá zkouška QA3.

**Výsledek.** Původní Ø10 vedený po oblouku R40/270°. Dvě tloušťky, ven 2 mm a dovnitř 1 mm. Vnější/vnitřní Ø14/8, 19 541,8 mm³, r·1dd851. Přesně platné čtyři plochy.

Původní CHECKLIST.csv · PROŠLO; Ø14/8,V19541,8,4 plochy,r1dd851. QA3, DENIK; modely QA-FULL-22/23.

- DENIK.md ř. 295 · QA-FULL-22: kružniceØ8 XY v počátku myší; oblouk středem XZ střed40,0, začátek0,0, konec40,40. Výsledek CCW270° (ne kratší90°). Přidat/Sledovat dráhu r17fb45 V9474,8. Frenet r174487 stejný obal88×8×88,4 přesně platné plochy. Vestavěná kružniceØ10 r539dc2 V14804,4,obal90×10×90.
- DENIK.md ř. 296 · Tenká stěna: dovnitř2 r3a4cb8 Ø10/6,V9474,8; dvě tloušťky ven2/dovnitř1 r1dd851 Ø14/8,V19541,8; na střed2 rd2d2c6 Ø12/8,V11843,5; ven2 r39e356 Ø14/10,V14212,2. Všechny4 přesně platné plochy. t6 dovnitř přiR5 správně odmítnuto konkrétní hláškou r e885dc, Storno obnovilo r39e356.

## SWEEP-17

**Otevřený tenký profil**. Převzatá zkouška QA3.

**Výsledek.** Nepomocná otevřená úsečka XY (−6,0)→(6,0), dráha Z60, stěna Na střed 1 mm, kroucení nula. Místo hranolu 12×1×60 mm o objemu 720 mm³ vznikl prázdný model s chybou r·847c26 (B17).

Původní CHECKLIST.csv · CHYBA QA3-B17. QA3_TAZENI_OTEVRENY_PROFIL_CHYBA.mncad; DENIK.

- DENIK.md ř. 309 · 2026-12-01 pokračování: dokončen SWEEP17, QA3-B17 r847c26. Úsečka má v GUI X−6/Y0 a X6/Y0, délka12, pomocná vypnuta. Na střed1mm podél přímé dráhyZ60 selže prázdným tělesem. Uložen nativní soubor. Dva timeouty u ukládání byly ovládací vrstva (nesprávný název lokátoru a čekání před potvrzením dialogu názvu), nejsou chybou CAD. Další loft a neotestované operace.

## SWEEP-18

**Operace Přidat/Odebrat/Průnik**. Nový přímý běh GUI 4. 12. 2026.

**Výsledek.** Nově přímo v GUI na existující základně 40×40×20, profil 12×8, přímá Z60. Přidat = 35 840 mm³, Odebrat = 30 080 mm³, Průnik = 1 920 mm³. Jsou k dispozici tři nativní modely s různou revizí, kontrola GUI u všech tří uvádí platné těleso.

Původní CHECKLIST.csv · První Přidat PROŠLO; spojení s tělesem, Odebrat a Průnik ZBÝVÁ. QA3, DENIK; modely QA-FULL-22/23.

- DENIK.md ř. 295 · QA-FULL-22: kružniceØ8 XY v počátku myší; oblouk středem XZ střed40,0, začátek0,0, konec40,40. Výsledek CCW270° (ne kratší90°). Přidat/Sledovat dráhu r17fb45 V9474,8. Frenet r174487 stejný obal88×8×88,4 přesně platné plochy. Vestavěná kružniceØ10 r539dc2 V14804,4,obal90×10×90.
- DENIK.md ř. 301 · Kroucení0°,Otáčky−0,5,Pevná orientace: ra212eb,13,3×12,4×60,V3360,6 přesně platných. Undo vrací pouze poslední změnu orientace r179796; Redo ra212eb. Uloženo QA3_TAZENI_KROUCENI_MINUS180_MERITKO05.mncad. Vodicí křivka a booleovské operace nad existujícím tělesem zbývají.

- [QA_SWEEP18_PRIDAT.mncad](QA_SWEEP18_PRIDAT.mncad)
- [QA_SWEEP18_ODEBRAT.mncad](QA_SWEEP18_ODEBRAT.mncad)
- [QA_SWEEP18_PRUNIK.mncad](QA_SWEEP18_PRUNIK.mncad)

### Přímé měření po potvrzení příkazu dne 4. 12. 2026

Kopie uložené QA-FULL-23 TAZENI_ROHY začínala s již vytvořenými skicami. V GUI přidán kvádr 40×40×20 od (−20,−20,0), pravým tlačítkem v historii přesunut před Tažení 1. Při úpravě Tažení 1 nastaveny nula otáček a koncové měřítko 1. Uprostřed kvádru tedy prochází svisle 12×8 mm od z=0 do z=60. Překryv je 12×8×20 = 1 920 mm³. Po každé změně bylo stisknuto OK.

| Volba | Výsledek v historii CADu | Celkový objem | Revize nativního modelu |
|---|---|---:|---|
| Přidat | Kvádr přidáno 32 000 mm³. Tažení přidáno 3 840 mm³ (67 % nástroje), těleso platné. | 35 840 mm³ | r·32664c |
| Odebrat | Tažení úběr 1 920 mm³ (33 % nástroje), těleso platné. | 30 080 mm³ | r·8fd1d4 |
| Průnik | Tažení úběr 30 080 mm³, těleso platné. | 1 920 mm³ | r·996ac2 |

Stavový řádek zaokrouhlil objemy v uvedeném pořadí na 35,8, 30,1 a 1,9 cm³. Příkazový strom vykázal přírůstky a úbytky v mm³. Ve třech nativních souborech zůstává totožný box, stejné skici a tažení s režimy add, cut a intersect.

