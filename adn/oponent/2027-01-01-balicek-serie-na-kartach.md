# Balíček pro oponenta: série na grafických kartách (1. 1. 2027)

Stav 1. 1. 2027, 19:30 UTC. Balíček se doplňuje, jak série dobíhají; u každé části je napsáno, jestli je konečná.
**Oponentura má dvě části.** První část (teď): části 1 až 5 tohoto balíčku, tedy tři konečné série a dva návrhy
před výsledky. Zadání pro oponenta: [2027-01-01-zadani-oponent-cast-1.md](2027-01-01-zadani-oponent-cast-1.md).
Druhá část (po doběhnutí): části 6 až 9 a výsledky sérií G3a a G4t.
Podrobnosti ke každé sérii: [deník 15](../docs/15-adn-r-vyzkumna-vetev.md). Převzaté díly a díry:
[dokument 16](../docs/16-plan-stavby.md). Co z výsledků plyne pro učení finálního modelu:
[předpis učení](../docs/17-predpis-uceni.md).

Pravidla čtení: každé číslo říká, co měří. „Převzato“ = ověřil to někdo jiný a neměříme to znovu. „Nové“ = nenašli
jsme, že by to někdo změřil. Meze byly u každé série zapsané před prvním během na kartě; číslo commitu je u série.
Závěry platí až po kontrole oponenta.

| Část | Série | Stav |
|---|---|---|
| 1 | Svět faktů na třech pořadích učení (G1b) | konečné |
| 2 | Svět pravidel: uvolní paměť místo na odvozování? (G1b) | konečné |
| 3 | Pyramida učená v jedné síti (G7) | konečné |
| 4 | Šachovnice učená se sítí (G3a) | návrh a meze, před výsledky |
| 5 | Provoz do paměti, nebo do vah (G4t) | návrh a meze, před výsledky |
| 6 | Vrstvy jistoty na skutečných otázkách (G1) | běží, průběžná čísla |
| 7 | Hromada převzatých dílů a hrubé váhy s pamětí (G2) | běží, průběžná čísla |
| 8 | Malý model s rostoucí pamětí proti většímu (G4) | běží, průběžná čísla |
| 9 | Dva veřejné modely stejné velikosti, s pamětí a bez (G1b, dvojčata) | běží |

## 1. Svět faktů na třech pořadích učení (konečné)

Deník 15, kapitoly 3 a 4 (oddíl „Opakování na kartě“). Umělý svět faktů, síť 1,7 MB učená od nuly, 8 milionů
otázek, tři pořadí učení. Tabulky `adn/experiments/vetev/results/g1b/f/` (větev `claude/adn-g1b-karta`).

- **Nové a opakuje se (rozptyl pod 1 bod):** síť učená s pamětí, která je v pětině otázek rušená, ví, kdy neví
  (odchylka koeficientu jistoty nejvýš 4,8 bodu; špatných odpovědí při vysoké jistotě 1,8 až 2,1 % proti 3,2 až
  4,2 % u sítě učené s čistou pamětí). S pamětí, která se sama opravuje, získá 17 bodů místo 6.
- **Vyvrácené i na třech pořadích (H4):** mylné domněnce v paměti síť věří vždy (0,0 až 0,1 % správně), i když
  fakt sama zná.
- **Paměť roste z dodaných oprav, ne z pouhých verdiktů hodnotitelů:** 48 → 94 % proti 48 → 65 %.
- **Kontrola oponenta z minula:** přesná tabulka má na směsi 89,7 %, síť s pamětí 80,4 až 80,8 %. Síť tady není
  lepší než sklad, který si pamatuje všechno.

## 2. Svět pravidel: uvolní paměť místo na odvozování? (konečné)

Deník 15, kapitola 6, část A. Meze N1–N4 a N7 zapsané před prvním během. 54 běhů, tři losování světa, 32 milionů
otázek na běh, karta A40. Tabulky: `adn/experiments/vetev/results/g1b/rules/`.

Umělý svět: 60 000 věcí se dvěma vlastnostmi (fakta) a 200 skrytých pravidel, která z vlastností dělají odvozenou
hodnotu. Paměť drží jen fakta. Pětina dvojic (věc, pravidlo) se v učení nikdy neobjeví; na nich se měří. Stejná
síť jednou s pamětí, jednou bez. Hádání je 6 %.

| Síť (šířka, velikost) | s pamětí | bez paměti | s nespolehlivou pamětí |
|---|---|---|---|
| 24 (0,07 MB) | 33,7 až 35,5 % | 5,5 až 7,3 % | 29,1 až 29,7 % |
| 32 (0,11 MB) | 44,0 až 48,7 % | 6,1 až 7,6 % | 28,2 až 31,8 % |
| 48 (0,22 MB) | 71,0 až 84,8 % | 7,2 až 8,0 % | 51,6 až 59,1 % |
| 64 (0,37 MB) | 94,1 až 96,5 % | 5,8 až 8,6 % | 30,5 až 58,0 % |
| 96 (0,77 MB) | 99,6 až 99,9 % | 9,0 až 17,2 % | 55,2 až 69,2 % |
| 128 (1,33 MB) | 99,9 až 100,0 % | 6,8 až 19,0 % | 31,7 až 55,8 % |

| Mez | Vyšlo | Verdikt |
|---|---|---|
| N1: s pamětí aspoň o 15 bodů výš | u všech šesti velikostí, 28 až 93 bodů | ano |
| N2: bez paměti je na 80 % potřeba aspoň 2× větší síť | s pamětí 0,22 až 0,37 MB; bez paměti nestačí ani 1,33 MB | ano, ale z jiné příčiny |
| N7: bez paměti aspoň 2× víc otázek na 80 % | s pamětí 8 až 24 milionů; bez paměti je po 32 milionech na 7 až 19 % | ano u šířky 128; u šířky 96 v jednom losování nerozhodnuto |
| N3: dvě pravidla po sobě aspoň 50 % | 7 až 44 %; jedna síť z osmnácti 94 % | ne |
| N4: s nespolehlivou pamětí zůstane polovina zisku | podle šířky 26 až 84 % | nejednotně |

**Co tvrdím:** síť, která fakta dostává z paměti, se pravidla naučí; stejná síť bez paměti za stejnou dobu uvízne na
učení faktů (zná jich 7 až 40 %).

**Co netvrdím:** že síť s pamětí „uvažuje líp“ při stejné znalosti faktů. N2 vyšla formálně, ale síť bez paměti
nebrzdí místo (má ho 3,5× víc, než potřebuje), brzdí ji rychlost učení faktů. Program, který zná stavbu světa, má
100 % při 0,09 MB; síť tedy není lepší než ručně napsaný program.

**Slabá místa, o kterých vím:**

1. Svět je postavený tak, že faktů je mnohem víc, než se síť za 32 milionů otázek stihne naučit. Výsledek je proto
   spíš o rychlosti učení než o místě. Delší učení sítě bez paměti by rozdíl zmenšilo; kolik, nevím.
2. Skládání dvou pravidel nevyšlo. Jedna síť ho zvládla skokem na konci učení (17 → 59 → 94 %), proto běží
   trojnásobně delší učení (mez N3b, zapsaná předem).
3. Síť učená s nespolehlivou pamětí se učí nerovnoměrně (30 až 69 %) a špatnému záznamu věří vždy.

## 3. Pyramida učená v jedné síti (konečné)

Deník 15, kapitola 9. Meze P1–P8 zapsané před prvním během (commit `6568b05`). Karta RTX 4090, 45 minut.
Tabulka a meze doslova: `adn/experiments/vetev/results/g7/g7.csv`, `limits.log`.

**Převzato:** veřejná rodina tří modelů vložených do sebe (0,5 / 1,5 / 3,2 mld. vah), kterou autoři učili společně.
Nic na ní neměníme. **Nové:** kolik otázek vyřídí nejmenší část sama, když odpovědi celku zůstanou stejně dobré, a
kolik výpočtu to ušetří. Učí se jen malá hlavička, která rozhoduje „stačí malá část“ nebo „počítat celek“.

7 195 zkušebních otázek s výběrem odpovědi ze šesti veřejných sad. Nejmenší část sama 48,0 % správně, plný model
56,3 %.

| Kdo rozhoduje o předání | Vyřídí malá část | Ztráta proti plnému modelu | Výpočet (plný model = 1) |
|---|---|---|---|
| předání náhodou | 5,2 % | 0,49 bodu | 0,97 |
| práh na odstupu dvou nejlepších možností, nic se neučí | 38,4 % | 0,58 | 0,69 |
| hlavička učená ze shody s celkem (na ní jsou meze) | 27,8 % | 0,35 | 0,78 |
| hlavička jen nad pěti čísly o odpovědi | 39,4 % | 0,64 | 0,68 |
| hlavička jen nad stavem malé části | 5,6 % | 0,33 | 0,97 |
| předání, které ví, kde malá část chybuje (strop) | 87,9 % | celek o 3,8 bodu lepší | 0,26 |

Meze: P1 (aspoň 40 % otázek) ne; P2 (hlavička lepší než práh bez učení) ne; P4 (výpočet nejvýš 0,75) ne; P3, P5
(tři úrovně: výpočet 0,56 při ztrátě 1,0 bodu), P6 (4,5 bitu na váhu), P7 (sada, kterou hlavička neviděla), P8
(podíl roste s provozem: 8,8 → 27,8 %) ano.

**Co tvrdím:** v této podobě pyramida šetří 1,3× až 1,8× výpočtu, ne řádově. Úzké hrdlo je rozhodnutí o předání:
mezi dosaženým (28 až 38 %) a stropem (88 %) je celý zisk. Stav malé části o její chybě neříká skoro nic.

**Slabá místa, o kterých vím:**

1. Jen otázky s výběrem odpovědi. U psaných odpovědí je jen horní odhad (46,5 % slov).
2. Rodina není učená na rozhovor; u těžších sad je jen o málo nad hádáním.
3. Výpočet je počet násobených vah, ne změřený čas.
4. Práh bez učení má větší ztrátu (0,58) než hlavička (0,35); srovnání podílů tedy není při úplně stejné kvalitě.
   Obě jsou uvnitř předem dané hranice 1 bodu.
5. Jeden běh; nejistota jen z výběru otázek.

## 4. Šachovnice učená se sítí: návrh a meze před výsledky

Deník 15, kapitola 11. Meze K1–K7 zapsané před prvním během (commit `38d70ce3`).

**Myšlenka majitele:** váhy sítě jsou adresy do jedné tabulky čísel; každé číslo v tabulce stojí jednou. Učí se to
se sítí od začátku.

**Převzato:** tři hodnoty váhy učené od nuly; převod hotového modelu na součty položek z tabulek při 2 bitech
(tabulka pro každou matici); jedna tabulka pro celý model při 3 bitech, jen převod. **Nové:** tabulka učená se
sítí od prvního kroku; jedna tabulka pro celou síť při 2 bitech a 1 bitu; spolu s pamětí.

Měří se ve světě pravidel z části 2 (s pamětí), proti přesným sítím, které tam už změřené jsou. Hlavní mez K2: při
stejných megabajtech je síť se šachovnicí aspoň o 15 bodů lepší než přesná síť (0,11 MB), a o 10 bodů (0,19 proti
0,22 MB). K3: na 80 % stačí aspoň 2× méně megabajtů. K4: není horší než tři hodnoty váhy. K5: jedna tabulka pro
celou síť stačí. K6: součet dvou položek proti jedné. K7: v malém světě bere šachovnice víc síti bez paměti.

**Slabá místa návrhu, o kterých vím:**

1. Srovnání je proti přesné síti se 16 bity na váhu. Přesnou síť jde známým způsobem zhrubit na 4 bity s malou
   ztrátou; proti takové je zisk asi 4× menší.
2. Sítě do 0,4 MB v umělém světě. O modelu s miliardami vah to neříká nic.
3. Vývojová zkouška na procesoru (malý svět, krátké učení): síť se šachovnicí se při stejné šířce učí pomaleji
   (23 až 26 % proti 57 % u přesné sítě po stejném počtu otázek; je ale 6× menší). Na kartě je učení 50× delší.

## 5. Provoz do paměti, nebo do vah: návrh a meze před výsledky

Deník 15, kapitola 10. Meze T1–T5 zapsané před prvním během (commit `a010bfcc`).

Naučená podoba série G4. Prvních 10 000 otázek každého ze dvou proudů skutečných otázek s odpověďmi většího modelu
(Qwen3 se 14,8 mld. vah). Malý model (Qwen3 s 1,7 mld. vah) se jednou doučí **číst paměť** těch otázek a odpovědí,
podruhé se tytéž otázky a odpovědi učí **rovnou do vah**. Hlavní mez T2: čtenář s pamětí je aspoň o 3 body lepší
než stejný model s provozem ve vahách.

**Slabá místa návrhu:** odpovědi většího modelu se nekontrolují (sám má 27 % a 55 % správně); učí se jen přídavné
matice, ne celý model; jeden běh od každého.

## 6. až 9. Série, které ještě běží (průběžná čísla, druhá část oponentury)

Úplné tabulky jsou v deníku 15 (kapitoly 5, 7, 8). Verdikty mezí se doplní po doběhnutí; tady je jen to hlavní,
aby oponent viděl směr. Jeden běh od každého, nic není konečné.

**6. Vrstvy jistoty na skutečných otázkách (G1; Qwen2.5 doučený s pamětí, 1 999 zkušebních otázek).**
Ověřenému záznamu, který odporuje tomu, co model zná, uvěří model se štítkem vrstvy v 85,1 / 93,2 / 94,3 %
případů (0,5 / 1,5 / 3 mld. vah); kontrola bez štítku ve 45,2 % (1,5 mld. vah). Když je v paměti mylná domněnka,
odpoví správně jen ve 13,2 / 29,6 / 36,2 %. Celkový počet správných odpovědí štítek nezvedá (58,4 proti 57,4 %).

**7. Hromada převzatých dílů a hrubé váhy s pamětí (G2; nic se neučí, 2 000 otázek).** Veřejný model se třemi
hodnotami váhy (soubor 0,46 GB) proti přesnému modelu stejné velikosti (3,4 GB): bez paměti 9,0 proti 10,4 %,
s pamětí 42,9 proti 43,4 %, s odstavcem, který k otázce patří, 72,0 proti 69,8 %; slovní úlohy z aritmetiky
73,0 proti 79,6 %.

**8. Malý model s rostoucí pamětí odpovědí většího modelu (G4; nic se neučí, 3 000 zkušebních otázek).**
Otázky z vyhledávače, větší model sám 27,3 %: model s 0,6 mld. vah bez paměti 4,0 %, s pamětí náhodných cizích
odpovědí 4,2 %, s pamětí odpovědí většího modelu 15,3 %, s pamětí správných odpovědí 30,4 %. Kvízové otázky,
větší model sám 54,6 %: 11,0 / 11,7 / 32,8 / 37,1 %.

**9. Dva veřejné modely stejné velikosti, s pamětí a bez (dvojčata).** Běží; čísla zatím nejsou.

## Otázky na oponenta

1. **Svět pravidel:** je věta „síť s pamětí se pravidla naučí, síť bez paměti uvízne na faktech“ poctivé čtení,
   když příčinou je rychlost učení, ne místo? Jaký pokus by oddělil „uvolněné místo“ od „rychlejšího učení“?
2. **Pyramida:** strop 88 % je předání, které zná správné odpovědi. Je to poctivý strop, nebo se má počítat strop
   pro předání, které zná jen shodu malé části s celkem?
3. **Pyramida:** další krok je doladit rodinu, aby malá část svou nejistotu hlásila sama (způsob existuje pro dva
   oddělené modely), a před předáním si nechat dohledat (návrh majitele). Co by oponent chtěl mít jako kontrolu?
4. **Šachovnice:** je srovnání „při stejných megabajtech proti přesné síti“ správné, nebo má být hlavní srovnání
   proti síti se třemi hodnotami váhy a proti přesné síti zhrubené na 4 bity?
5. **Šachovnice:** stačí umělý svět jako první krok, nebo má závěr cenu až z jazykového modelu?
6. **Obecně:** kde v těchto sériích hrozí, že měříme znovu něco známého?
