# Díl · příkazy na pásu a různé operace pod jedním příkazem

4. 12. 2026. Na kopii ukázkového úhelníku byl z živého CADu zaznamenán každý pojmenovaný ovladač pěti karet. Tvorba má 51 tlačítek, Plochy 24, Plech 20, Svařence 13 a Nástroje 12. Mezi těmito 120 vstupy má 114 přímé ID a šest jich otevírá skupinu funkcí v různých ID. V těchto pěti hlavních pásech jsme nenašli celé tlačítko bez zastoupení v původním seznamu. Přehled názvů, přiřazení a zdrojové živé stromy jsou ve stuzka.csv. Tato zkouška zachycuje hlavní pásy, ukázku formařských podnabídek a dialog Pole. Další vnořené nabídky tato tabulka nepočítá.

## Jeden řádek, pět geometrických operací

U TV-029 Pole jmenuje původní CHECKLIST.csv v ručním důkazu lineární pole 2×2 a kruhové pole šesti prvků. V živém dialogu však byly také druhy Po křivce, Podle skici a Výplň. Jsou to odlišné způsoby konstrukce souřadnic kopií a všechny se skutečně nacházejí pod jedním ovladačem. Řádek 33 hlavní textové nabídky přímo ukazuje lineární a kruhovou syntaxi. Zbývající typy lze zadat přes samostatná rozšíření nebo obecný textový příkaz pro prvek.

Ve všech třech nových párových testech byl použit kvádr 100 × 60 × 10 mm s jednou průchozí dírou Ø4. Na první kopii byl zvolen Tvorba → Pole, kliknut příslušný druh a potvrzeny parametry. Na druhé kopii byl zadán ekvivalentní text. Potom se z výsledné geometrie oběma cestami změřily průměry, polohy, hloubky, objem a přesná platnost tělesa. Rozměry jsou v milimetrech.

| Ovladač | Zadání | Skutečný výsledek shodný oběma cestami | Důkaz myš / text |
|---|---|---|---|
| Po křivce | Dráha (10,25) → (70,25), 4 kusy rovnoměrně, pevné natočení. Textové rozšíření adv.curvePattern s roztečí 20. | 4 otvory v x = 10, 30, 50, 70 a y = 25. Objem 59,497 cm³. | Krivka_mereni.json, Krivka_text.json |
| Podle skici | Původní otvor v (10,10), dva skicové body (30,15) a (65,40). Textový příkaz prvek pattern s kind=sketch. | 3 otvory v přesně uvedených souřadnicích. Objem 59,623 cm³. | Skica_mereni.json, Skica_text.json |
| Výplň | Uzavřený obdélník 64 × 44 se středem (50,30), mřížka, rozteč 15, okraj 4. Textové rozšíření adv.fillPattern se shodnými hodnotami. | 9 otvorů v součinu x = 35, 50, 65 a y = 15, 30, 45. Objem 58,869 cm³. | Vypln_mereni.json, Vypln_text.json |

Všech šest výsledků má 1 přesně platné těleso. Všechny otvory jsou průchozí Ø4 do hloubky 10. U každé dvojice jsou shodné všechny výpisy poloh, počty otvorů, rozměry obálky a objemy. Přípravu obsahují fixture.vstup.txt a Skica_body.vstup.txt, přímé vstupy konzole končí na _text.vstup.txt. Další dva režimy výplně Střídavě a Kruhově byly následně ověřeny na stejné geometrii. Souřadnice otvorů a zkoušky SURF-36 obsahuje [doplnění](addendum_04.md). Jde o zpřesnění rozsahu TV-029, bez přičtení tří nových hlavních tlačítek.
