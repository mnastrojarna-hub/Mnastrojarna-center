# Balíček pro oponenta, část 6: zpětná kontrola všech sérií, nové třídění a dva návrhy před výsledkem (2. 1. 2027, 10:39 UTC)

> Navazuje na [část 5](2027-01-02-balicek-cast-5.md) a na [posudek části 5](2027-01-02-posudek-cast-5.md). Posudek
> části 5 jsme nerozporovali; jeho věcné výhrady jsou zapracované (dokument 19, oddíl o posudku).
> **Kde se tento balíček liší od části 5, platí tento** a [dokument 19](../docs/19-zpetna-kontrola-vysledku.md).

## Zadání pro oponenta

Jsi nezávislý oponent výzkumu ADN-R. Cíl: řádově snížit náročnost nejvýkonnějších jazykových modelů při stejné
kvalitě. Pravidla: co je ověřené jinde, se přebírá; zkoumá se jen nové; každá myšlenka se zkouší v naučené podobě;
meze se píší před prvním během; slepá cesta se zavírá jen pro konfiguraci, ve které padla.

Prosíme o posudek v tomto pořadí: (1) oddíly 4 a 5, návrhy **před výsledkem** (tam má posudek největší cenu);
(2) oddíl 2, nové třídění: co je zavřené moc široce nebo moc úzce a co je v koši „potvrzeno“ neprávem;
(3) oddíl 3, nový výsledek; (4) oddíl 1, jestli zpětná kontrola něco přehlédla.

## 1. Zpětná kontrola všech sérií z karet (G1 až G20)

Co se dělalo: všechna čísla všech sérií přepočítána ze surových výsledkových souborů, sedm zpráv v
[`docs/kontrola/`](../docs/kontrola/), souhrn v [dokumentu 19](../docs/19-zpetna-kontrola-vysledku.md)
(tabulky „Co kontrola našla navíc“ a „Co kontrola opravila“). Nejdůležitější opravy proti části 5:

| Dřívější zápis | Co platí po kontrole |
|---|---|
| hrubý model má „7× menší soubor“ | megabajty byly vypočtené z počtu vah (456,9 / 1 068 / 3 441 / 8 045 MB), modely běžely rozbalené; měří až G21 |
| hrubý model „ztrácí 6,6 až 7 bodů v počtech“ | odpovědi se řezaly po 400 dílcích; u 4 mld. vah je 32 z 35 ztracených úloh nedopsaná odpověď a kde oba modely dopsaly, je rozdíl 2,3 bodu; rozhoduje G19c |
| „skládání dvou pravidel se samo neobjeví; fakta napřed“ | sítě učené na všem naráz dva kroky skládají (74,5 / 44,8 / 46,3 % a 99,7 / 76,6 / 100 %), sítě učené nejdřív na faktech ne (5,7 až 8,3 %); restarty stojí 18 až 41 bodů |
| pyramida „šetří řádově“ | prakticky 1,3 až 1,4×; strop s dokonalým sebepoznáním 2,1 až 2,2× (dvojice) a 4,2 až 4,4× (pět pater); šíře oborů změřená není |
| váha s více hodnotami (G17) „pomáhá“ | při stejné šířce +1,5 až +8,4 bodu, při stejných megabajtech meze nesplněny; adresu dodával program |
| zákony v paměti „57× úspora“ | 57× je jen čtenář; celek asi 10× při 200 zákonech; umělý svět |
| „nepotvrzené odpovědi nejde převzít“ (G4) | artefakt jednoho pravidla brány; jiné pravidlo převezme 21 % kvízových otázek beze ztráty (zpětný pohled) |
| G19t první vlna: „škodí to, na čem se učilo“ | příčinu ze souborů určit nejde (jedna rychlost, jeden tvar cíle, bez kontrolního ramene) |

Co v repozitáři k přepočtu chybí, je vypsané na konci dokumentu 19.

## 2. Nové třídění: jeden seznam, čtyři koše

[Dokument 18](../docs/18-soupis-pokusu-a-rozhodnuti.md) (tvoří se z `docs/soupis_data.py`; stejný zdroj plní README
kap. 6 až 8 a stránku se schématem). Stav 10:40 UTC: **potvrzeno 21** (5 naše měření na skutečném modelu, 6 naše
jen v umělém světě, 10 převzatých; 9 z 11 našich prošlo oponentem), **slibné 9** (S2 až S10, každé s pokusem
a mezí), **stojí za pohled 13**, **zavřeno 26** (vždy jen podoba, ve které se měřilo). Otázky: je v „potvrzeno“
něco, co stojí jen na jednom losování nebo na umělém světě a tváří se silněji? Je některý zavřený směr zavřený
šířeji, než měření dovoluje?

## 3. Nový výsledek: G19t, druhá vlna (paměť vlastních ověřených řešení)

Meze W0 až W4 byly v části 5 (oddíl 4) před výsledkem. Surové soubory: `experiments/vetev/results/g19t/w0/`.
Veřejný model se třemi hodnotami váhy, 1,7 mld. vah; 500 slovních úloh; paměť 6 217 řešení, která přesné dvojče
vyřešilo správně na učicí sadě; ke každé otázce čtyři nejpodobnější řešení jiných úloh; strop odpovědi 400 dílků.

| Rameno | Správně z 500 | Nedopsaných |
|---|---|---|
| hrubý neučený, sám | 365 = 73,0 % | 38 |
| hrubý neučený + paměť | 343 = 68,6 % (−4,4; pásmo −8,4 až −0,4) | 33 |
| hrubý doučený na ověřených řešeních, sám | 376 = 75,2 % (+2,2; pásmo −1,6 až +5,6) | 19 |
| hrubý doučený číst paměť, s pamětí | 369 = 73,8 % | 21 |
| přesné dvojče samo / s pamětí | 398 = 79,6 % / 392 = 78,4 % | 31 / 13 |

W0 a W4 splněny; W1 (aspoň 75,0 %), W2 (aspoň 78,6 %) a W3 (čtenář aspoň o 2 body nad doučeným bez paměti:
vyšlo −1,4) nesplněny. **Závěr:** paměť řešení podobných úloh se pro počty v této podobě zavírá (Z26, předpis
U41). Zpětné pohledy bez mezí: zisk doučení je celý z dopsaných odpovědí (kde oba dopsali, 79,2 proti 79,7 %);
škoda z paměti není jen v délce zadání (kde odpověď doběhla v obou, 80,0 → 75,2 %); u této menší dvojice
nedopsané odpovědi rozdíl hrubý–přesný nevysvětlují (80,0 proti 86,3 % tam, kde oba dopsali).
Otázka: je zavření správně široké (jeden model, jedna sada, jedno losování, strop 400)?

## 4. Návrh před výsledkem: G19c (deník 15, kap. 27)

Nic se neučí. Čtyři veřejné modely (Qwen3 1,7 a 4 mld. přesné; jejich podoby se třemi hodnotami váhy), všech
1 319 zkušebních úloh GSM8K; prvních 500 je použitých z G2 a G19, **meze se čtou jen na 819 nových**. Každá
odpověď se píše se stropem 400 (jako dřív) a nedopsané znovu se stropem 1 024; ukládá se celý text a délky.
Meze D0 až D6 jsou v kap. 27; hlavní D1: rozdíl přesný − hrubý u 4 mld. vah nejvýš 3,0 bodu s celými odpověďmi.
Pravidlo „zeptej se znovu se čtyřmi ukázkami jen tam, kde odpověď nemá závěrečný řádek“ má mez D3 (předtím bylo
jen zpětným pohledem). Otázky: je 819 úloh dost na rozdíl 3 bodů? Chybí kontrolní podmínka?

## 5. Návrh před výsledkem: G21 (deník 15, kap. 28)

Nic se neučí. Hrubé modely běží jako **sbalené soubory** v běhovém prostředí výrobce (jeho větev llama.cpp,
verze se zapíše do výsledku) proti **běžným 4bitovým souborům přesných modelů stejných megabajtů**: hrubý 4 mld.
(1 075 MB) proti 4bitovému 1,7 mld. (1 107 MB); hrubý 8 mld. (2 182 MB) proti 4bitovému 4 mld. (2 497 MB);
hrubý 27 mld. (5 994 MB) proti 4bitovému 8 mld. (5 028 MB). Měří se megabajty souboru a karty, rychlost,
znalosti bez paměti a s pamětí (přísné hodnocení), dva dané odstavce a počty s celými odpověďmi na 819 nových
úlohách. Meze E0 až E6 v kap. 28; hlavní E2: hrubý 8 mld. minus 4bitový 4 mld. aspoň +2,0 bodu v počtech a čtení
z paměti ne horší než −1,0. Výsledek předem rozhodnutý v obou směrech: vyjde → základem první velké sítě je
největší sbalený hrubý model; nevyjde → základem je běžný 4bitový model a „tři hodnoty váhy jako základ“ se v této
podobě zavírají. Slabá místa, která vidíme sami: 4bitový soubor pro 1,7 mld. vah není od výrobce modelu; největší
hrubý model je z jiné řady (stavěné na režim přemýšlení) a je o 19 % větší než jeho protějšek; jedno běhové
prostředí od výrobce hrubých modelů. Otázky: je „stejné megabajty souboru“ správná laťka, nebo má být laťkou
paměť karty při provozu? Který protějšek chybí?

## 6. Procesor, umělý svět (G18, doplňky; bez nových mezí)

Čtenář s jednobitovými vahami a 200 recepty v paměti, který píše kroky (běh `w64b_200`, 0,034 MB): jeden krok
99,7 %, dva kroky 99,5 %, nová pravidla 99,9 % a 99,3 %. Spodní hranice velikosti čtenáře: šířka 12 a 8 na 1 bit
zákon číst nezvládne (11,5 % a 8,5 %; fakta 100 % a 51 %), šířka 16 na 2 bity 100 %. Běží: prodloužení dvou
svědků na 16 milionů otázek (meze K2 až K5) a zákon mezi čtyřmi podobnými řádky (mez Z6).

## 7. Co běží a není rozhodnuté

G20 (první hromada dílů na skutečném modelu, meze H0 až H4), G17 poslední bloky (meze S5 až S7), G14 (pyramida
po oborech, první losování; běh se 64 obory spadl na chybě programu, opraveno, pustí se znovu).
