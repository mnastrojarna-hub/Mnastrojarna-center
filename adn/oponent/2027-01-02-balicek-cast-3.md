# Balíček pro oponenta, část 3: co přibylo od posudku části 2 (k předání, stav 2. 1. 2027, 02:12 UTC)

> **K předání.** Série G13 (obě části), G1c, G4t a G3a jsou konečné. Série G3b (část 6) a G1d, G12, G17 (část 9)
> ještě běží: jejich čísla jsou průběžná, verdikty jejich mezí tu nejsou a přijdou v balíčku části 4.

Navazuje na [balíček části 2](2027-01-01-balicek-cast-2.md) a na [posudek části 2](2027-01-01-posudek-cast-2.md).
Tady je jen to, co oponent ještě neviděl. Úplné tabulky, meze a výklad: [deník 15](../docs/15-adn-r-vyzkumna-vetev.md).

Pravidla čtení: každé číslo říká, co měří. „Převzato“ = ověřil to někdo jiný a neměříme to znovu. „Nové“ = rešerše
nenašla, že by to někdo změřil. „Neupravený“ = cizí veřejný model tak, jak je. Závěry platí až po kontrole.

| Část | Co | Stav | Deník 15 |
|---|---|---|---|
| 1 | Co jsme změnili podle posudku části 2 | zapsáno | kap. 19 |
| 2 | Pyramida s naučeným „vím / nevím“ (G13), patro se 14 mld. vah | konečné | kap. 15 |
| 3 | Pyramida s naučeným „vím / nevím“ (G13), všech pět pater: meze V1 až V7, pohled po oborech | konečné | kap. 15 |
| 4 | Paměť minulých výsledků jako rozhodovač předání; předání podle potvrzení pamětí (díra E-20) | pohled bez meze; meze E1 až E3 | kap. 15 a 10 |
| 5 | Šachovnice s jedním políčkem (G3a): oprava výkladu podle křivky učení | konečné, jedno losování, 19 běhů | kap. 11 |
| 6 | Součet políček (G3b): první srovnání, dodatek mezí, učení po blocích | průběžné (série běží) | kap. 11, oddíl G3b |
| 7 | Fakta, nebo odvozování? (G1c): čtyřikrát větší síť, tři losování, křivky | konečné, 114 běhů | kap. 13 |
| 8 | Provoz do paměti, nebo do vah (G4t): oba studenti konečně | konečné | kap. 10 |
| 9 | Série připravené po posudku: G1d, G12 (návrhy oponenta), G17, G14 | meze před prvním během | kap. 16, 18, 19, 20 |
| 10 | Změny plánu, pravidel, předpisu učení; nově převzaté díly a díry | zapsáno | README, dok. 16 a 17 |

## 1. Co jsme změnili podle posudku části 2

Úplně v deníku, kapitola 19. Hlavní body:

- Závěr G1c jsme zúžili na: „při stejném rozpočtu učení je naučit pravidla tím těžší, čím víc faktů síť drží ve
  vahách“. Jestli je to trvalá mez, má rozhodnout série G1d (navrhl oponent): stejná pravidla, učení do ustálení,
  fakta podle pravidla proti náhodným, obrácené pořadí.
- Hlavní osu „přesnost vah × paměť“ jsme rozepsali jako sérii G12 s mezemi Q0 až Q4.
- Do G3b jsme přidali soupeře, kterého oponent chtěl: hotová přesná síť převedená na hrubé váhy a **doučená
  s tabulkou** (1 % a 5 % učení, plná a třetinová rychlost učení); mez P5b.
- Všechny nové série se učí **po blocích do ustálení** (hlavní číslo se mezi dvěma bloky pohne o méně než
  2 body); neustálený běh nedostane verdikt.
- Pravidlo 15: každou půlhodinu revize seznamů (co jde do modelu, slepé cesty s konfigurací, co se zkoumá),
  každou hodinu nové čtení zadání.

## 2. Pyramida s naučeným „vím / nevím“ (G13), patro se 14 mld. vah (konečné)

Patro je veřejný model Qwen1.5 se 14 mld. vah, **námi doučený** malými přídavnými váhami na 7 300 otázkách
s výběrem ze čtyř možností, aby říkal „jsem si jistý / nejsem“ (převzatý recept). Vrcholy (32, 72, 110 mld. vah)
jsou **neupravené**, z veřejných záznamů. 14 042 otázek; každá polovina se měří modelem, který ji při doučení
neviděl; prahy se volí na jedné polovině a čtou z druhé. Data: větev `claude/adn-g1b-karta`, složka
`adn/experiments/vetev/results/g13`.

| vrchol | neupravené patro, prostá jistota | doučené patro, naučené znamení | strop (patro by přesně vědělo, kdy má pravdu) |
|---|---|---|---|
| 32 mld. vah | 0,97× | 1,11× | 1,7× |
| 72 mld. vah | 1,27× | 1,28× | 2,7× až 2,8× |
| 110 mld. vah | 1,35× | 1,40× | 3,1× až 3,2× |

Číslo je, kolikrát méně výpočtu stojí průměrná otázka proti tomu, kdyby všechno počítal vrchol, při ztrátě
nejvýš 1 bod správných odpovědí.

- **V1 nevyšla:** doučené patro si nechá 41,2 % otázek, neupravené 38,9 % (mez byla +10 bodů, vyšlo +2,3).
- **V7 vyšla:** doučení odpovědi nezhoršilo (+1,65 bodu, ±0,46).
- Křivka učení: třídění naučeným znamením vyrostlo z 0,52 na 0,80 v první třetině učení a dál se nehnulo; závěr
  je z ustáleného stavu.

**Co tvrdím:** naučené „vím / nevím“ doučené do hotového modelu přidává proti prostému odstupu dvou nejlepších
odpovědí skoro nic; mezi skutečností (1,4×) a stropem (3,1×) zůstává víc než dvojnásobek. Zavírám to jen pro tuto
konfiguraci: hotové modely učené zvlášť, doučení malými přídavnými váhami, otázky s výběrem ze čtyř možností,
znamení učené na vlastní správnosti. **Slabá místa:** vrcholy odpovídaly s pěti příklady v zadání, naše patra bez;
doučený model viděl otázky stejného druhu (odtud +1,65 bodu); jedna rodina modelů; jeden druh úlohy.

## 3. Pyramida s naučeným „vím / nevím“ (G13), všech pět pater (konečné)

Obě části série doběhly bez chyby (2. 1. 2027, 02:03 UTC). Patra jsou neupravené veřejné modely Qwen1.5 a jejich
podoby s naším doučeným znamením (převzatý recept, malé přídavné váhy); vrcholy jsou neupravené modely téže
rodiny z veřejných záznamů. 14 042 otázek z 57 oborů; prahy se volí na jedné polovině otázek, čte se z druhé.
Data: větev `claude/adn-g1b-karta`, commit `47f0bb15`, složky `results/g13/a` a `results/g13/b`; tabulku a meze
počítá `experiments/vetev/pyramid_trained.py table`.

| patro | neupravené: správně | doučené: správně | jistota třídí: prostý odstup | naučené znamení | naučené znamení na neupravených odpovědích |
|---|---|---|---|---|---|
| 0,5 mld. vah | 38,2 % | 40,5 % | 0,637 | 0,667 | 0,676 |
| 1,8 mld. | 45,1 % | 47,5 % | 0,680 | 0,715 | 0,728 |
| 4 mld. | 54,2 % | 56,9 % | 0,742 | 0,753 | 0,778 |
| 7 mld. | 59,7 % | 62,9 % | 0,771 | 0,777 | 0,807 |
| 14 mld. | 66,0 % | 67,6 % | 0,797 | 0,802 | 0,821 |

„Třídí“ = jak často má správná odpověď vyšší jistotu než špatná (0,5 = náhoda, 1 = dokonale).

Úspora výpočtu proti samotnému vrcholu při povolené ztrátě 1 bod (modely zvlášť, vybraná patra):

| vrchol | strop (patro přesně ví, kdy neví) | neupravená patra, prostý odstup | doučená patra, naučené znamení |
|---|---|---|---|
| 14 mld. vah | 3,5× | 1,03× | 1,13× |
| 32 mld. | 4,7× | 1,09× | 1,15× |
| 72 mld. | 6,7× | 1,27× | 1,29× |
| 110 mld. | 7,3× (doučená patra 8,0×) | 1,35× | 1,40× |

| mez (zapsaná před prvním během) | výsledek | verdikt |
|---|---|---|
| V1: doučené patro 14 mld. si nechá aspoň o 10 bodů víc otázek | 41,2 % proti 38,9 % | nevyšla |
| V2: úspora s doučenými patry aspoň 1,5× větší než s neupravenými | 1,398× proti 1,354× | nevyšla |
| V3: u vrcholu 110 mld. aspoň 2× větší úspora než u vrcholu 14 mld. | 1,398× proti 1,125× | nevyšla |
| V4: dvě a víc pater pod vrcholem aspoň o 10 % lepší než jedno | 1,257× proti 1,398× | nevyšla |
| V5: aspoň 3× při ztrátě do 1 bodu | 1,398× při ztrátě 1,07 bodu | nevyšla |
| V6: podíl otázek vyřízených patry do 7 mld. vah se mezi nejlehčí a nejtěžší pětinou oborů liší o 30 bodů | 0 % a 0 % (vybraná pyramida má jen patro 14 mld.) | nevyšla |
| V7: doučení nezhorší odpovědi o víc než 1 bod | +1,7 až +3,2 bodu | vyšla |

Dodatečné kontroly z posudku části 2 (zapsané před čtením výsledků): V1+, V3+ a V7+ vyšly, V2+, V4+ a V6+ ne.
Všech pět pater naráz je dražších než vrchol sám (0,91× neupravená, 0,97× doučená).
Strop 3,1× uvedený v části 2 a 4 je strop samotné dvojice 14 → 110 mld. vah; se všemi pěti patry je strop 7,3×.

**Pohled bez mezí po oborech** (dodatečné dělení, skript `experiments/vetev/g13_subjects.py`; obory seřazené
podle vrcholu na polovině pro prahy, čteno z druhé poloviny; nejlehčí pětina = 11 oborů, kde má vrchol 91 %
správně, nejtěžší = 11 oborů s 59 %):

| pyramida (naučené znamení, vrchol 110 mld.) | vyřízeno pod vrcholem: nejtěžší / nejlehčí pětina oborů | z toho patry do 7 mld. vah | úspora: nejtěžší / nejlehčí / vše |
|---|---|---|---|
| patro 14 mld. | 17,0 / 62,5 % | 0 / 0 % | 1,07× / 2,06× / 1,40× |
| patra 7 a 14 mld. | 12,2 / 57,0 % | 10,3 / 47,5 % | 0,95× / 1,85× / 1,26× |
| všech pět pater | 3,3 / 33,1 % | 2,6 / 25,9 % | 0,83× / 1,18× / 0,97× |

Strop malých pater: kdyby patro přesně vědělo, kdy neví, vyřídily by modely do 7 mld. vah 69 % všech otázek
(nejlehčí pětina oborů 84 %, nejtěžší 48 %).

**Jak to čteme:** mezi stropem 7× až 8× a skutečností 1,4× leží jen kvalita znamení; doučení do hotového modelu ji
zlepší o setiny a lepší třídění samo úsporu nedalo (znamení na neupravených odpovědích: 1,345×). Úspora i strop
s velikostí vrcholu rostou, ale mez V3 nevyšla. Úspora je soustředěná v lehkých oborech.

**Slabá místa, která vidíme sami:** zlepšení odpovědí o 1,7 až 3,2 bodu je nejspíš zvyk na tvar otázek (doučovalo
se na druhé polovině stejné sady); vrcholy dostaly v otázce pět příkladů, patra žádný; prahy i čtení jsou
z polovin jedné sady; pohled po oborech je dodatečný a mez V6 byla definovaná jinak (na vybrané pyramidě).

## 4. Paměť minulých výsledků jako rozhodovač předání (pohled bez meze)

Na stejných datech (patro 14 mld., vrchol 110 mld. vah): prostá jistota 1,35×; jistota a úspěšnost v oboru 1,35×;
jistota a výsledek 20 nejpodobnějších dřívějších otázek 1,34×; vše dohromady 1,36×; strop 3,1×. Skript
`pyramid_outcomes.py`. Cizí práce říkají totéž (rozhodovače končí v úzkém pásmu hluboko pod dokonalým výběrem;
dokument 16, díl E26 a slepá cesta E18).

**Co z toho dělám:** hlavní váhu pyramidy přesouvám z „pyramidy podle velikosti“ (malý model → velký model) na
**pyramidu po oborech** (G14, G16), která na znalosti vlastní chyby nestojí. Pyramida podle velikosti zůstává jako
doplněk s 1,35× až 1,5×. Nová díra E-20: předání podle toho, jestli odpověď potvrdí paměť.

**První měření díry E-20** (uložené odpovědi G4t, skript `memgate.py`, meze E1 až E3 zapsané před výpočtem;
deník kap. 10): student 1,7 mld. vah doučený číst paměť 10 000 neověřených odpovědí většího modelu na podobné
otázky, vrchol 14,8 mld. vah. Potvrzení odpovědi pamětí třídí studentovy správné odpovědi od špatných jen na
0,57 a 0,58 (mez 0,80; pouhá blízkost záznamu 0,59 a 0,63); pyramida neušetří nic (nejvýš 1,17× při ztrátě
1,95 bodu; strop 2,7× až 3,8×). **Všechny tři meze nevyšly.** Zavírám jen tuto konfiguraci; paměť, která drží
přímo potřebný fakt, změřená není. **Slabé místo:** vlastní jistota studenta se neukládala, takže chybí přímé
srovnání „pocit proti paměti“ na stejných otázkách.

## 5. Šachovnice s jedním políčkem (G3a): oprava výkladu

V balíčku části 2 stálo, že mez K2 nevyšla. Z křivek učení je vidět, že **sítě se šachovnicí se na konci
32 milionů otázek ještě učily** (šířka 128: 23,7 → 42,7 → 56,5 → 62,5 % po čtvrtinách učení; šířka 192: 17,4 →
50,3 → 68,3 → 74,6 %). Přesná síť stejné šířky po 96 milionech otázek odvodí 99,9 %. Výrok „K1 až K3 nevyšly“
proto platí jen pro rozpočet 32 milionů otázek; ustálená síť se šachovnicí změřená není.

Další běhy losování 0 (32 milionů otázek; megabajty / odvodí): vlastní tabulka pro každou matici `c2own`
šířky 64 a 96: 0,082 MB / 30,8 % a 0,136 MB / 41,5 %; společná tabulka `c2` týchž šířek: 0,057 MB / 30,1 % a
0,112 MB / 46,3 %. **Mez K5 (jedna tabulka pro celou síť stačí) v tomto losování vyšla.** Součet dvou položek
`c2s` šířky 64 a 96: 0,063 MB / 21,8 % a 0,118 MB / 37,1 % (jedna položka 30,1 a 46,3 %); **K6 nevyšla**. Známé tři hodnoty
váhy `t3` šířky 96 a 128: 0,090 MB / 43,6 % a 0,148 MB / 65,5 %; šachovnice `c2` šířky 128: 0,185 MB / 62,5 %.
K4 se přečíst nedá (80 % neodvodí žádná hrubá síť do šířky 128).

**Co tvrdím:** hrubé tabulkové váhy se učí několikrát pomaleji než přesné; každé srovnání musí být po ustálení.
Známé tři hodnoty váhy jsou v tomto světě na megabajt lepší než šachovnice s jednou položkou.
**Slabé místo:** jedno losování, 19 velkých běhů (série uzavřena, stroj smazán), sítě neustálené; K4 a K7 nečteny.

## 6. Součet políček (G3b, průběžné)

První dvě povinná srovnání, šířka 96, losování 0 (podíl správně odvozených odpovědí na neviděných dvojicích):

| síť | megabajty | odvodí |
|---|---|---|
| přesná síť převedená na konci učení na 4 bity | 0,205 | 63,7 % |
| přesná síť převedená na konci učení na 2 bity | 0,110 | 11,6 % |
| šachovnice 2 bity učená s tabulkou od začátku | 0,112 | 46,3 % |
| převod na 4 bity a doučení s tabulkou na 1 % učení (plná / třetinová rychlost učení) | 0,205 | 77,5 / 83,3 % |
| převod na 4 bity a doučení s tabulkou na 5 % učení (plná rychlost učení) | 0,205 | 87,4 % |
| převod na 2 bity a doučení s tabulkou na 5 % učení (plná rychlost učení) | 0,110 | 27,3 % |
| převod na 4 / 2 bity a doučení 5 % třetinovou rychlostí | 0,205 / 0,110 | 85,8 / 23,0 % |
| **součet 2 políček (`s2`, 1 bit na váhu), šířka 96, první blok** | 0,062 | 22,0 % |
| **součet 4 políček (`s4`, 2 bity na váhu), šířka 96, první blok (křivka ještě roste)** | 0,111 | 34,9 % |
| převod na 2 bity a doučení s tabulkou na 1 % učení (plná / třetinová rychlost učení) | 0,110 | 16,6 / 13,8 % |

Srovnání při podobných megabajtech: přesná síť šířky 24 (0,069 MB) odvodí 33,7 %, šířky 32 (0,111 MB) 44,0 %;
šachovnice s jedním políčkem šířky 96 (0,112 MB) 46,3 %; stará podoba součtu dvou položek z G3a (0,118 MB) 37,1 %.
Měřidlo zaplnění tabulky (kolik kombinací políček síť používá): `s2` 96,9 %, `s4` 27,6 %.

**Dodatek mezí P5b, P6, P7** zapsaný 2. 1. 2027 v 00:25 UTC, dřív než jsme přečetli jediný výsledek součtové
podoby: P5b (součet 4 políček aspoň o 10 bodů nad nejlepším z „převod a doučení s tabulkou“), P6 (tabulka
zapnutá až v půlce učení aspoň o 5 bodů nad tabulkou od začátku), P7 (verdikt jen po ustálení). Série byla
v 00:36 UTC znovu spuštěna na stejném stroji z nové verze skriptu; rozjeté běhy navázaly od uloženého kroku.
**Stav při předání (02:12 UTC):** série běží (12 běhů hotových, žádný ještě ustálený; pojistka stroje 05:34 UTC).
Meze P1 až P7 se čtou až po ustálení; verdikty přijdou v balíčku části 4.

## 7. Fakta, nebo odvozování? (G1c, konečné)

Šířka 128 (čtyřikrát větší síť), síť bez paměti, 48 milionů otázek. Číslo je podíl správně odvozených odpovědí
na neviděných dvojicích, když síť dostane správné vlastnosti; fakta zná na 99,9 až 100 %.

| počet věcí | 2 000 | 5 000 | 10 000 | 20 000 | 40 000 |
|---|---|---|---|---|---|
| losování 0 | 96,2 % | 79,0 % | 99,8 % | 18,3 % | 8,3 % (při 60 000 věcech 19,5 %) |
| losování 1 | 64,2 % | 69,0 % | 22,6 % | 10,4 % | 8,9 % (při 60 000 věcech 7,1 %) |
| losování 2 | 86,4 % | 26,8 % | 42,4 % | 18,2 % | 7,0 % (při 60 000 věcech 21,6 %) |

Síť **s pamětí** stejné šířky při 60 000 věcech (všechna tři losování): odvodí 100 %, i dva kroky za sebou
(mez C6 vychází ve všech třech losováních).

Křivky učení (skript `g1c_limits.py`, 42 hotových běhů druhé fáze): čím víc faktů síť bez paměti drží, tím později se
odvozování „chytí“: při 2 000 věcech po čtvrtině učení, při 5 000 po polovině až třech čtvrtinách, při 10 000 na
konci nebo ne, od 20 000 věcí do 48 milionů otázek vůbec. Podle meze C5 je ustálených jen 6 z 29 běhů bez paměti,
takže C2 a C3 verdikt nedostanou.

**Co tvrdím:** jen to, co připustil posudek části 2: při stejném rozpočtu učení stojí fakta ve vahách síť
schopnost odvozovat; síť s pamětí ji má hned. Větší síť zlom neposunula dřív. **Slabá místa:** neustáleno;
s počtem věcí se v G1c mění i pravidla; losování se při šířce 128 silně rozcházejí (22,6 až 99,8 % při 10 000
věcech). 

**Meze po všech třech losováních (114 běhů, žádný nespadl; `g1c_limits.py`; data větev `claude/adn-g1-karta`,
commit `f97208ec`, složky `results/g1c/w0` až `w2`):**

| mez | výsledek | verdikt |
|---|---|---|
| C1: při 60 000 věcech a šířce 128 je síť s pamětí aspoň o 10 bodů nad sítí bez paměti | 100 proti 19,5; 100 proti 7,1; 100 proti 21,6 | číselně vyšla ve všech třech; podle C5 ustálené jen losování 1, takže formálně bez verdiktu |
| C2: u šířky 64 pokles aspoň 15 bodů, síť s pamětí se změní nejvýš o 5 | pokles 80,0 / 76,9 / 85,4; síť s pamětí se zlepší o 4,5 / 5,1 / 3,3 | bez verdiktu (neustáleno); podle písmene druhá půlka v losování 1 těsně nevyšla |
| C3: u šířky 128 je pokles nejvýš poloviční | 76,7 proti 80,0; 57,1 proti 76,9; 64,8 proti 85,4 | bez verdiktu; podle písmene nevyšla |
| C4: síť fakta opravdu drží | 27 z 36 běhů bez paměti zná aspoň 90 % faktů | platnost |
| C5: učení doběhlo | ustáleno 10 z 36 běhů bez paměti, 13 z 18 s pamětí | platnost |
| C6: druhý krok se správným mezivýsledkem aspoň 80 % (s pamětí, šířka 128, 60 000 věcí) | 100 / 100 / 99,7 % | vyšla ve všech třech |

Síť s pamětí odvodí 99 až 100 % ve všech 18 bězích (šířka 64: 94,4 až 99,9 %; šířka 128: 99,9 až 100 %) a 95 %
dosáhne zhruba v polovině učení bez ohledu na počet věcí. Při šířce 64 ale druhý krok se správným mezivýsledkem
zvládá nespolehlivě (12 až 99 %). Síť bez paměti při 60 000 věcech a šířce 128 na konci učení ještě stoupala ve
dvou losováních (7 → 20 % a 8 → 22 %), ve třetím stála na 6 až 7 %.

## 8. Provoz do paměti, nebo do vah (G4t; oba studenti konečně)

Student = veřejný model Qwen3 s 1,7 mld. vah, **neupravený**, plus naše malé přídavné váhy (17 milionů čísel).
Větší model (neupravený Qwen3 se 14,8 mld. vah) odpověděl na 10 000 otázek provozu; odpovědi jdou buď do paměti,
nebo se jimi student doučí. Podíl správných odpovědí na 2 000 zkušebních otázkách proudu (otázky z vyhledávače /
kvíz), v závorce 95% rozpětí. Data: větev `claude/adn-g4-karta`, commit `73b994a3`, složka
`adn/experiments/vetev/results/g4t/a`; meze přepočítány z uložených odpovědí (`adn/gpu/g4t.py limits`).

| podoba studenta | otázky | kvíz |
|---|---|---|
| neupravený, bez paměti | 10,5 % (9,2 až 11,9) | 20,8 % (19,0 až 22,5) |
| neupravený, s pamětí | 13,2 % (11,8 až 14,7) | 25,7 % (23,7 až 27,6) |
| doučený „do vah“, bez paměti | 13,5 % (12,0 až 15,0) | 27,3 % (25,4 až 29,3) |
| doučený číst paměť, s pamětí | 15,0 % (13,4 až 16,6) | 30,7 % (28,7 až 32,7) |
| doučený „do vah“ a k tomu paměť | 14,2 % (12,7 až 15,7) | 30,1 % (28,1 až 32,1) |
| doučený číst paměť, s náhodnými záznamy | 13,0 % | 26,9 % |
| doučený číst paměť, v záznamech správné odpovědi | 18,0 % | 31,6 % |
| větší model sám | 27,8 % | 53,6 % |

| mez (musí vyjít na obou proudech) | otázky | kvíz | vyšla |
|---|---|---|---|
| T1: naučený čtenář o 5 bodů nad nenaučeným | +1,8 (0,6 až 3,0) | +5,0 (3,5 až 6,7) | ne |
| T2: čtenář s pamětí o 3 body nad studentem „do vah“ | +1,45 (0,4 až 2,5) | +3,35 (2,0 až 4,7) | ne |
| T3: 10 000 otázek provozu o 4 body nad 1 000 | +2,55 | +4,2 | ne |
| T4: převezme 15 % otázek při kvalitě většího modelu | 0 % | 0 % | ne |
| T5: náhodné záznamy o 3 body horší, a neškodí | 1,95 a −0,15 | 3,75 a −0,25 | ne |

**Co tvrdím:** provoz od většího modelu studenta zvedne (zavře čtvrtinu až třetinu mezery), ale k většímu modelu
nevede; paměť podobných otázek vychází o 1,45 a 3,35 bodu nad učením do vah, což je pod předem danou mezí.
Přínos paměti proti vahám se neprokázal; rovnost netvrdím. Zavírám jen tuto konfiguraci (hotový student,
přídavné matice, 10 000 neověřených odpovědí na podobné otázky). **Slabá místa:** T3 není měřená u zmrazeného
čtenáře (dodatek z oponentury se nestihl zabudovat do skriptu); zkoušky T4a a T5a se neměřily; čtenář je po
třetím průchodu horší než po druhém (přeučení), takže číslo čtenáře je spíš podhodnocené; jen dva proudy otázek.

**Dodatečný pohled bez mezí (dělení otázek podle toho, jestli paměť odpověď obsahuje; `memgate.py cover`).**
Pokrytá = v některém ze tří podaných záznamů je odpověď většího modelu, která je správná i pro tuto otázku
(8,6 % otázek z vyhledávače, 12,8 % kvízových; při 1 000 / 3 000 otázkách provozu 2,5 / 4,5 % a 4,0 / 6,6 %).
Správně na pokrytých / ostatních: neupravený bez paměti 33,9 / 8,3 a 37,6 / 18,3 %; neupravený s pamětí
76,6 / 7,2 a 72,5 / 18,8 %; doučený čtenář s pamětí 74,9 / 9,3 a 73,3 / 24,4 %; doučený „do vah“ bez paměti
58,5 / 9,3 a 59,2 / 22,6 %. Čtu to tak, že meze nevyšly kvůli malému pokrytí, ne kvůli slabému čtení, a že
doučení „číst paměť“ čtení nezlepšilo. Slabé místo: dělení je dodatečné a pokryté otázky jsou lehčí (i bez
paměti 34 až 38 % proti 8 až 18 %).

**Druhý student (veřejný model se třemi hodnotami váhy, 4 mld. vah, 33 milionů doučovaných čísel; konečně,
commit `4dff024e`, složka `results/g4t/b`):** neupravený bez paměti 13,6 / 24,8 %, neupravený s pamětí
14,8 / 29,0 %, doučený „do vah“ bez paměti 15,7 / 28,4 %, doučený čtenář s pamětí 16,1 / 31,3 %, „do vah“
a paměť 15,2 / 30,4 %. Mez T1 (jediná předem daná pro tohoto studenta) nevyšla: +1,3 (0,1 až 2,6) a +2,3
(0,7 až 4,0) bodu. Na pokrytých / ostatních otázkách: neupravený bez paměti 40,4 / 11,1 a 41,2 / 22,4 %;
neupravený s pamětí 72,5 / 9,3 a 74,1 / 22,3 %; čtenář s pamětí 70,8 / 10,9 a 79,6 / 24,2 %; „do vah“ bez
paměti 70,2 / 10,6 a 66,7 / 22,8 %. U tohoto studenta tedy váhy opakovaná fakta udrží skoro stejně jako paměť
(u prvního 59 proti 75 %); pokrytých otázek je jen 172 a 256, rozdíly pod asi 8 bodů jsou v šumu.

## 9. Série připravené po posudku (meze zapsané před prvním během)

- **G1d** (návrh oponenta; deník kap. 19): meze D0 až D5. Losování 0 běží na kartě od 2. 1. 2027 01:15 UTC,
  losování 1 od 02:02 UTC; verdikty až po ustálení. Průběžně po prvním bloku (48 milionů otázek, losování 0):
  síť s pamětí odvodí 99,4 %; síť bez paměti s fakty podle pravidla (nic k zapamatování) 99,1 %; síť bez paměti
  s 2 000 náhodnými věcmi 95,8 %. Běhy s náhodnými fakty při 10 000 věcech ještě jedou.
- **G12** (hlavní osa podle oponenta; kap. 20): meze Q0 až Q4. Losování 0 běží na kartě od 01:28 UTC, losování 1
  od 01:52 UTC. Průběžně (5 000 věcí, losování 0): přesná síť s pamětí se ustálila na 99,5 %; přesná síť bez
  paměti odvodí po prvním bloku 13,4 %; při pouhém ukládání faktů je síť bez paměti udrží na 52 % (1 bit na
  váhu), 90 % (2 bity) a 99 % (4 bity). Hrubé sítě s pamětí ještě jedou.
- **G17** (původní myšlenka majitele: váha s více hodnotami podle dotazu, koeficient směru, sadu může určit
  paměť; kap. 18): meze S1 až S7; díry E-18 a E-19. První zkouška na kartě spadla na naší chybě v kódu (tenzor
  vytvořený mimo kartu), opraveno (commit `4a4bc6ea`); losování 0 běží na kartě od 01:28 UTC.
- **G12, druhý stupeň** (návrh bez mezí; kap. 20, konec): jazykový model s 10 až 100 miliony vah učený od
  začátku na skutečném textu, přesný a hrubý, s pamětí a bez ní. Most z umělého světa k první metě.
- **G14** (pyramida po oborech, která roste podle zaplnění; kap. 16): meze R0 až R10, zkouška skriptu v malém
  prošla celá (23 běhů). Čeká na kredit.

## 10. Změny plánu, pravidel a předpisu učení

- Předpis učení ([dokument 17](../docs/17-predpis-uceni.md)): 37 pokynů (8 platí, 16 předběžně, 13 otevřených).
  Nově: U29 (učit po blocích do ustálení), U32 (počet sčítaných políček; hrubé váhy nikdy převodem bez doučení);
  přepsán U19 (provoz hned do paměti, mimo provoz do malých matic; čtení paměti se doučováním nezlepšilo).
- Plán stavby ([dokument 16](../docs/16-plan-stavby.md)): převzato A18 (model učený od začátku s dohledáváním je
  srovnatelný s modelem s 25× více vahami), E26, E27; slepé cesty A12 (zisk z překryvu databáze a testu), E18;
  díry E-18, E-19, E-20; nově převzato E28 (využití tabulky a podíl zásahů paměti jako běžné míry) a díra E-21
  (obě míry jako spouštěč růstu sítě: hledání nenašlo).
- [README](../README.md), kap. 6 G: hlavní sázka je malé jádro s pamětí; pyramida po oborech; šachovnice jako
  součet políček. Kap. 6 H: nová kombinace „dvě měřidla růstu“ (zaplnění tabulky vah a pokrytí paměti).
- Pravidlo 15 (majitel): půlhodinová revize seznamů a hodinové čtení zadání, dokud běží pokusy.

## Souhrn: co je vyloučené, co potvrzené a kam jdeme hlouběji

- **Vyloučeno (jen pro uvedenou konfiguraci):** naučené „vím / nevím“ doučené do hotového modelu jako zdroj
  velké úspory pyramidy podle velikosti a pyramida složená z hotových modelů jako pater (G13, celá: 1,40× proti
  1,35×, víc pater škodí); paměť minulých výsledků jako rozhodovač předání; předání
  podle potvrzení odpovědi pamětí podobných otázek (E-20); naučené čtení paměti podobných otázek jako cesta,
  jak z provozu dohnat větší model (G4t, oba studenti).
- **Opraveno:** šachovnice s jedním políčkem není zavřená obecně, jen při rozpočtu 32 milionů otázek.
- **Podpořeno, neustáleno:** fakta ve vahách zdržují odvozování; síť s pamětí odvozuje hned (G1c).
- **Kam jdeme hlouběji:** G1d a G12 (malé jádro s pamětí a hrubými vahami), G3b (součet políček do ustálení),
  G14 a G16 (pyramida po oborech), G17 (koeficient směru), G4t (provoz do paměti).

## Otázky na oponenta

1. G13: je zavření správně zúžené na konfiguraci? Která podoba „vím / nevím“ má největší šanci dostat se ke
   stropu 7× až 8× (patra učená společně od začátku, znamení z paměti, shoda s vrcholem)? Obstojí dodatečný
   pohled po oborech (úspora 2,06× v nejlehčí pětině oborů) jako podklad pro pyramidu po oborech, když přidání
   oboru k jistotě úsporu nezvedlo?
2. G3a a G3b: je pravidlo ustálení (méně než 2 body mezi dvěma bloky, nejvýš tři bloky) dost přísné, když se
   křivky hrubých sítí zvedají skokem po dlouhé rovině?
3. G3b: je „převod a doučení s tabulkou“ (1 % a 5 % učení) už dost silný soupeř, nebo chybí delší doučení?
4. G1c: losování se při šířce 128 rozcházejí od 22,6 do 99,8 %. Je to vlastnost úlohy (zlom přichází náhodně),
   nebo chyba návrhu? Stačí G1d, aby to rozhodla?
5. G4t: žádná mez nevyšla na obou proudech, na kvízu čtyři z pěti. Byly meze (5 a 3 body) nastavené rozumně
   vzhledem ke stropu (správné odpovědi v záznamech: 18,0 a 31,6 %)? Obstojí dodatečné dělení na
   pokryté a nepokryté otázky a výklad „malé pokrytí, ne slabé čtení“? Jakou mez a jaký proud s opakováním
   byste chtěl pro další měření?
6. G14: jdou meze R1 až R10 nesplnit? Co chybí, aby výsledek z malého světa říkal něco o velkém modelu?
7. G17: existuje koeficient směru vybíraný dotazem u sítě učené od začátku pod jiným jménem?
8. G12, druhý stupeň: který veřejný text a které úlohy byste chtěl, aby výsledek nešel vysvětlit překryvem mezi
   pamětí a zkoušeným textem? Stačí velikosti 10 až 100 milionů vah, aby to něco řeklo o větších modelech?
