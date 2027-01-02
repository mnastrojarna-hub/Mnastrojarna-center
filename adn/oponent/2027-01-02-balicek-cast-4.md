# Balíček pro oponenta, část 4: k předání (stav 2. 1. 2027, 07:02 UTC)

> **K předání teď.** Hotové a s verdikty mezí: **G1d** (část 9), **G3b** (část 5), **G19** (část 8), **G18
> vlny 1 až 4** (části 7 a 11). Návrhy k posouzení před výsledkem: **G12b** (část 1), **G19t** (část 10, běží
> na kartě), **G18 pátá vlna** (část 11, běží). Průběžné, verdikty přijdou v části 5: **G12** (část 2) a **G17**
> (část 4). Pořadí, ve kterém prosíme číst: 9, 8, 11, 10, 1, potom zbytek.

Navazuje na [balíček části 3](2027-01-02-balicek-cast-3.md). Úplné tabulky, meze a výklad:
[deník 15](../docs/15-adn-r-vyzkumna-vetev.md).

Pravidla čtení: každé číslo říká, co měří. „Převzato“ = ověřil to někdo jiný a neměříme to znovu. „Nové“ = rešerše
nenašla, že by to někdo změřil. Závěry platí až po kontrole.

| Část | Co | Stav | Deník 15 |
|---|---|---|---|
| 1 | Návrh G12b: jazykový model na skutečném textu, paměť × hrubé váhy | **návrh k posouzení před prvním během** | kap. 20, druhý stupeň |
| 2 | G12: paměť × hrubé váhy ve světě pravidel | průběžné (verdikty Q0 až Q4 v části 5) | kap. 20 |
| 3 | G1d: proč síť bez paměti hůř odvozuje | **celá, dvě losování, verdikty D0 až D5** (na konci balíčku) | kap. 19 |
| 4 | G17: váha s koeficientem směru | průběžné (verdikty S1 až S7 v části 5) | kap. 18 |
| 5 | G3b: šachovnice jako součet políček | **skončeno** (jedno losování, neustáleno) | kap. 11 |
| 6 | Nově převzaté cizí výsledky | zapsáno | dok. 16 |
| 7 + 11 | G18: zákony v paměti (procesor, bez karty) | **čtyři vlny hotové** (meze Z a J); pátá vlna běží (návrh k posouzení) | kap. 21 |
| 8 | G19: paměť řešených postupů u veřejných modelů (karta) | **celá, verdikty V0 až V3: nevyšlo, zavřeno v podobě bez učení** | kap. 22 |
| 9 | G1d: konečné verdikty | **celá** | kap. 19 |
| 10 | G19t: hrubý veřejný model doučený číst paměť postupů | návrh k posouzení; běží na kartě od 06:37 | kap. 23 |

## 1. Návrh G12b (k posouzení před prvním během)

**Otázka (díra B-1, nové):** snese síť, která má potřebná fakta v paměti při učení i v provozu, hrubší váhy než
stejná síť bez paměti? Hlavní číslo je **cena hrubých vah** (o kolik bitů na kousek textu je hrubá síť horší než
přesná síť stejné velikosti) s pamětí proti téže ceně bez paměti.

**Co je převzaté a neměří se znovu:** síť učená s dohledaným textem ve vstupu (A18), hrubé váhy učené od prvního
kroku (B11). Rešerše 2. 1. 2027 (tři hledání, pět abstraktů): práci, která by měřila cenu hrubých vah s pamětí
proti stejné síti bez paměti, jsme nenašli.

**Stavba** (program `experiments/vetev/memtext.py`, skript `gpu/run12b.sh`):

- Text: WikiText-103 ve 4 096 slovních kouscích, 153 milionů kousků, bloky po 512 kouscích. Každý šestnáctý blok
  je **držený** (nikdy se neučí, není v paměti). Poslední 2 miliony kousků jsou čerstvý text (zápis bez učení).
- Paměť: ostatní text po úsecích 32 kousků (asi 4,4 milionu úseků, asi 500 MB na disku; do megabajtů sítě se
  nepočítá a uvádí se zvlášť). Drží tedy ostatní části každého článku.
- Okno: 96 cílů; před nimi 32 kousků dotazu a 128 kousků vlastního předchozího textu (obě podoby stejně). Prvních
  128 míst vstupu vyplní buď dva dohledané úseky paměti s pokračováním (2 × 64), nebo ještě starší vlastní text.
  Stejný výpočet (384 kousků).
- Hledání není naučené a je pro všechny sítě stejné (náhodné průměty vážených součtů slov a dvojic slov, 48
  kandidátů přeřazených přesným váženým překryvem). Soused nikdy neleží blíž než 512 kousků od okna, při učení
  i ve všech zkouškách. Program si rozložení sám kontroluje.
- Sítě: 12 a 42 milionů vah (třetí velikost 105 milionů podle výsledku); váhy přesné, tři hodnoty, 1 bit (jedna
  společná tabulka s měřítkem řádku od prvního kroku); každá s pamětí a bez ní; jeden průchod textem (134 milionů
  cílů); rychlost učení pro každou velikost určená předem a stejná pro všechny podoby.
- Zkoušené texty: **známé články** (držené bloky, meze se čtou tady), nové články (zkušební text, v paměti nejsou;
  bez mezí), čerstvý text před zápisem a po zápisu do paměti, vzorek učeného textu.

**Meze L0 až L6** (zapsané 2. 1. 2027 ve 02:24 UTC; znění od té doby beze změny):

- L0 platnost: přesná síť s pamětí má aspoň o 2 % méně bitů než bez paměti. Jinak se ostatní nečtou.
- L1 hlavní: u tří hodnot váhy je cena hrubých vah s pamětí nejvýš 70 % ceny bez paměti, u obou velikostí. Nad
  90 % = paměť cenu hrubých vah v této konfiguraci nesnižuje.
- L2: síť se třemi hodnotami váhy a s pamětí má nejvýš tolik bitů jako přesná síť stejné velikosti bez paměti.
- L3: L1 i na oknech bez překryvu se sousedy (nejvýš 85 %).
- L4: u hrubé sítě ušetří paměť na vzácných kouscích aspoň dvakrát víc bitů než na běžných.
- L5: zápis nikdy neviděného textu do paměti sníží bity na sousedních blocích aspoň o 3 %, bez učení.
- L6: hrubá síť s pamětí je aspoň tak dobrá jako přesná síť bez paměti s aspoň dvojnásobkem vah.

**Co jsme změnili po zapsání mezí a před prvním během (02:38 až 02:50 UTC), přiznaně:** první znění dávalo do
paměti jen cizí články (vlastní článek okna se vynechával) a meze se měly číst na zkušebním textu nových článků;
paměť také nahrazovala celý vlastní předchozí text okna. Změnili jsme (a) paměť drží zbytek téhož článku a meze se
čtou na drženém textu známých článků; (b) obě podoby čtou stejných 128 předchozích kousků. Důvod: otázka je o síti,
která fakta v paměti **má**; a rozdíl mezi podobami nemá míchat přínos paměti se ztrátou vlastního kontextu. Čísla
pro nové články (případ prvního znění) se uvádějí vedle. Zkouška prvního znění v malém (jen kontrola chodu, síť
šířky 96, paměť 20 milionů kousků): po 2,5 / 5 / 10 milionech cílů s pamětí 7,33 / 6,83 / 6,43 bitu, bez paměti
7,35 / 6,82 / 6,40 bitu.

**Slabá místa, která vidíme sami:** hledání je prosté; jeden průchod textem (přesná síť si do vah o jednotlivých
článcích uloží málo, cena hrubých vah je pak hlavně cena dovedností); hledá se jednou za okno; vložená slova jsou
u hrubých sítí také hrubá; paměť ukazuje i pozdější části téhož článku (cíle okna nikdy); jedno pořadí učení.

**Otázky k návrhu:**

1. Je čtení mezí na drženém textu známých článků správná odpověď na otázku B-1, nebo má hlavní zkouška zůstat na
   nových článcích?
2. Je vzdálenost 512 kousků dost na to, aby paměť nebyla jen opisování sousedního textu? (Hlídá to i mez L3.)
3. Má první vlna raději učit text vícekrát (aby přesná síť fakta opravdu držela ve vahách), i když to stojí
   několikrát víc?
4. Chybí nějaké srovnání, bez kterého by výsledek nešel číst (například hrubá síť s přesnými vloženými slovy)?

## 2. G12: paměť × hrubé váhy ve světě pravidel (průběžné, dvě losování)

Přesné sítě, 5 000 věcí: síť s pamětí odvodí po prvním bloku (32 milionů otázek) 98,5 % a ustálila se na 99,5 %;
síť bez paměti 13,4 → 71,8 → 84,5 → 90,9 % po čtyřech blocích (strop bloků, neustáleno). Hrubé sítě bez paměti po
prvním bloku: 1 bit 6,2 % (fakta 58,2 %), 2 bity 5,7 % (fakta 94,9 %), 4 bity 16,4 %. Druhé losování po prvním
bloku: 95,4 % proti 17,4 %. Jen ukládání faktů bez paměti: 1 bit 52,1 %, 2 bity 89,6 %, 4 bity 99,0 % (s pamětí se
fakta čtou na 100 %).

**Hrubé sítě s pamětí (hlavní otázka), první blok, losování 0, neustáleno:**

| váhy sítě s pamětí | megabajty | odvodí | křivka po čtvrtinách | dva kroky |
|---|---|---|---|---|
| přesné | 0,369 | 98,5 % (ustáleno 99,5 %) | | 36,3 % |
| 4 bity | 0,100 | 62,8 % | 44,2 → 59,7 → 65,3 → 62,8 | 35,4 % |
| 2 bity | 0,055 | 39,4 % | 25,2 → 32,1 → 36,8 → 39,4 | 18,5 % |
| 1 bit | 0,032 | 20,0 % | 14,8 → 17,1 → 19,7 → 20,0 | 10,0 % |

**Druhý blok (stav 04:32 UTC):** s pamětí 4 bity 72,2 %, 2 bity **ustáleno 40,0 %**, 1 bit 22,5 %. **Bez paměti
se síť na 4 bity rozběhla: 16,4 → 44,3 %** (roste), takže rozdíl proti síti s pamětí při stejných megabajtech je po
druhém bloku 28 bodů, ne 46; 2 bity bez paměti 9,0 % ve třech čtvrtinách, 1 bit u hádání. Přesná síť bez paměti,
druhé losování: 84,4 % po čtyřech blocích (neustáleno).

Stejně hrubá síť bez paměti (4 bity, první blok): fakta 99,4 %, odvodí 16,4 %. Druhé losování: přesná síť
s pamětí 95,4 → 99,6 %. Verdikty mezí Q0 až Q4 až po ustálení.

**Náš výklad (pohled bez mezí, prosíme o kontrolu úvahy):** pravidla světa jsou skryté tabulky, 200 × 256 buněk
× 4 bity = 204 800 bitů, a musí ležet ve vahách; fakta o 5 000 věcech mají 40 000 bitů. Z podílu správných
odpovědí (správně = podíl známých buněk + 1/16 u neznámých) vychází, že hrubé sítě drží 30 / 72 / 124 tisíc bitů
pravidel (1 / 2 / 4 bity), tedy 0,17 / 0,40 / 0,68 bitu na váhu a 8,6 / 6,1 / 6,5 bitu souboru na bit pravidla;
přesná síť nejvýš 14,6 (je u stropu). Čteme to jako kapacitu menšího souboru, ne jako doklad, že úvaha potřebuje
přesné váhy. Shoduje se to se sérií G3a (šachovnice při stejných megabajtech +2,3 bodu proti přesné síti).
První čtení ve 03:00 UTC („odvozování potřebuje přesnost vah“) jsme ve 03:15 UTC opravili; v deníku je obojí.

## 3. G1d: proč síť bez paměti hůř odvozuje (průběžný stav po prvním bloku; KONEČNÉ verdikty jsou v části 9)

| běh | fakta | odvodí o krok dál | dva kroky |
|---|---|---|---|
| s pamětí (10 000 náhodných věcí v paměti) | 100 % | 99,4 % | 73,8 % |
| bez paměti, fakta plynou z pravidla (nic k zapamatování) | 100 % | 99,1 % | 46,4 % |
| bez paměti, 2 000 náhodných věcí | 100 % | 95,8 % | 6,6 % |
| bez paměti, polovina náhodná | 100 % | 85,9 % | 8,1 % |
| bez paměti, 5 000 náhodných věcí | 100 % | 56,6 % | 5,8 % |
| bez paměti, 10 000 náhodných věcí | 100 % | 24,4 % | 6,7 % |

Druhý blok (losování 0): s pamětí 99,9 % (ustáleno), nic k zapamatování 99,7 % (ustáleno), 2 000 věcí 97,8 %,
polovina náhodně 95,4 %. Losování 1, první blok: 99,9 / 99,8 / 94,1 / 77,0 / 28,2 % (paměť / nic / 2 000 / polovina /
5 000). Skládání dvou kroků se mezi losováními liší tak, že z něj o paměti nejde říct nic (síť s pamětí 86,3 a 12,1 %).

Křivka běhu s 10 000 náhodnými věcmi: odvozování se zvedá až poté, co jsou fakta uložená (7,9 → 6,3 → 10,1 →
24,4 %). Obrácené pořadí: síť, která odvozovala na 99,4 %, po uložení 10 000 náhodných faktů do vah odvodí 6,0 %.
Verdikty mezí D0 až D5 až po ustálení.

Třetí blok (losování 0, 144 milionů otázek; 03:52 UTC): 2 000 věcí 98,9 % (**ustáleno**), polovina náhodně 97,5 %,
5 000 věcí 88,8 %, 10 000 věcí 85,2 % (obě rostou); běh s obráceným pořadím („y“: návrat odvozování po přemazání)
61,9 → 81,9 %. Losování 1, druhý blok: paměť 99,8 % (ustáleno), nic 99,8 % (ustáleno), 2 000 věcí 97,8 %, polovina
88,3 %, 5 000 věcí 73,9 %. **Naše průběžné čtení: sítě bez paměti síť s pamětí dohánějí, jen potřebují dvakrát až
třikrát víc učení; trvalou mez zatím data neukazují.** To je proti naší původní sázce „paměť uvolní místo na
uvažování“ v tomto světě a při této šířce; výhoda paměti je tu doložená jako kratší učení.

**Losování 0 celé (04:52 UTC).** Jeden krok po posledním bloku: s pamětí 99,9 %; bez paměti 99,7 % (nic
k zapamatování), 98,9 % (2 000 věcí), 98,5 % (polovina náhodně), 93,9 % (5 000 věcí, neustáleno), 90,4 % (10 000
věcí, neustáleno); návrat po přemazání 94,0 % (neustáleno).

**Pohled bez meze (04:54 UTC): dva kroky za sebou.** Žádná síť s náhodnými fakty ve vahách nezačala skládat dva
kroky: 17 běhů ze 17 (G1d a G12, obě losování, až 192 milionů otázek) má 5,8 až 9,1 % (hádání 6,25 %), přitom
devět z nich dělá jeden krok na 90 až 99 %. Síť s pamětí: přesná 86,3 a 48,7 % v losování 0, ale 15,9 a 9,1 %
v losování 1; na 4 bity 42,8 a 40,2 %; na 2 bity 18,0 a 17,5 %. Síť bez paměti, která nemá co držet: 59,3 a 93,9 %.
Rešerše (05:06 UTC, jen souhrny): jev je známý jako „prokletí dvou kroků“
([2411.16353](https://arxiv.org/abs/2411.16353), [2509.24653](https://arxiv.org/abs/2509.24653),
[2405.15071](https://arxiv.org/abs/2405.15071)); přebíráme ho jako díl A22 a pokyn U40 a znovu ho neměříme.
**Otázka pro oponenta:** je převzetí oprávněné (cizí měření jsou na velkých doučených modelech a na malých sítích
od nuly, naše na sítích tří vrstev s pamětí)? A dá se z našich čísel číst to, co jinde změřené není: že síť na
4 bity s pamětí (0,10 MB) skládá dva kroky na 43 a 40 %, kdežto přesná síť bez paměti v souboru 3,7× větším je
u hádání? Výhrada, kterou vidíme sami: přesná síť s pamětí v losování 1 také neskládá (9 až 16 %).

## 4. G17: váha s koeficientem směru (průběžné, první blok, jedno losování)

| síť | megabajty | výpočet na kousek | odvodí | dva kroky |
|---|---|---|---|---|
| běžná, šířka 24 | 0,069 | 32 tisíc násobení | 60,5 % | 9,1 % |
| běžná, šířka 32 | 0,111 | 56,4 tisíce | 69,1 % | 34,0 % |
| šířka 32 + koeficient směru, sadu vybírá každá vrstva sama (4 sady) | 0,115 | 57,3 tisíce | 69,7 % | 26,8 % |
| šířka 32 + koeficient směru, sadu vybírá první vrstva (4 sady) | 0,115 | 57,1 tisíce | 70,5 % | 33,6 % |
| šířka 32 + koeficient směru, sadu vybírá políčko paměti (8 sad) | 0,118 | 56,9 tisíce | 74,3 % | 41,2 % |
| běžná, šířka 40 | 0,161 | 82,1 tisíce | 89,2 % | 41,8 % |
| běžná, šířka 48 | 0,221 | 112 tisíc | 98,9 % | 50,8 % |

Při stejných megabajtech (přímka mezi šířkou 32 a 40) je náskok výběru podle paměti zatím asi 2 body; mez S4 chce
10. Naučený výběr nepřidal skoro nic a sady obory nenašly (31 až 34 % otázek v hlavním oboru své sady; mez S7 chce
50 %). Verdikty mezí S1 až S7 až po ustálení.

Druhý blok (03:52 UTC, neustáleno): výběr podle políčka paměti 74,3 → 79,7 % (dva kroky 42,5 %); běžné sítě šířka 24
61,4 % (ustáleno), šířka 32 73,0 %, šířka 40 94,0 %, šířka 48 99,6 % (ustáleno), šířka 64 100,0 % (ustáleno). Při
stejných megabajtech je náskok výběru podle paměti asi 3,5 bodu.

**Ustáleno, losování 0 (04:54 UTC):** běžná síť šířky 32 73,5 % (0,1107 MB), šířky 40 95,4 % (0,1614 MB); výběr
podle políčka paměti 80,0 % (0,1184 MB). Při stejných megabajtech +3,2 bodu (křivka 76,8 %): **S4 nevychází**
(mez 10 bodů); úspora megabajtů 1,06× (S2 chce 1,5×). Naučený výběr je ve čtyřech podobách pod křivkou běžných
sítí (71,6 až 73,4 %; neustáleno) a sady obory nesledují (31 až 41 %, mez 50 %).

## 5. G3b: šachovnice jako součet políček (skončeno; jedno losování, neustáleno)

Soupeř (hotová síť převedená na 4 bity a doučená 5 %): 87,4 % při 0,205 MB; na 2 bity 27,3 % při 0,110 MB. Vlastní
podoby po prvním bloku: součet 2 políček 22,0 % (0,062 MB), 4 políček 34,9 % (0,111 MB), 6 políček 32,1 %
(0,159 MB; křivka skoro stojí; učení 7× pomalejší než u přesné sítě). **Součet 8 políček (0,207 MB, stejné
megabajty jako soupeř na 4 bity): 11,3 %** (křivka 10,4 → 14,1 → 11,7 → 11,3; blok trval 4 h 40 min). Škála se
po prvním bloku láme (22,0 / 34,9 / 32,1 / 11,3 %). Stroj se kvůli zůstatku vypíná dřív; verdikt mezí P1 až P7
z jednoho bloku neděláme, ale doklad pro součet políček učený od prvního kroku zatím není žádný (jediný bod
vpředu: 4 políčka 34,9 % proti převodu na 2 bity 27,3 % při 0,11 MB).

**Konec série (03:58 UTC, stroj smazán; jedno losování, nic neustáleno; úplná tabulka v deníku 15, kap. 11).**
Druhé bloky: součet 2 políček 23,1 %, 4 políčka 34,6 %, 6 políček 28,3 % (žádné zlepšení); 12 a 20 políček v prvním
bloku 15,0 a 16,1 % (nedoběhly). Tabulka zapnutá v polovině učení: přesná síť měla před zapnutím 87,0 %, po zapnutí
4 políček 27,8 → 30,7 % (konec), 8 políček 51,3 % ve třech čtvrtinách (nedoběhl). Soupeř ve druhém bloku: převod
na 4 bity 90,6 %, na 2 bity 53,3 % a roste. **Náš závěr: součet políček učený od prvního kroku nebo od poloviny
učení je v této konfiguraci slepá cesta (meze P1, P2, P3, P5b nevychází; P5 vychází; P4 a P6 nerozhodnuto; podle
P7 formálně „nedoučeno“). Do stavby jde šachovnice jen jako převod hotové sítě (převzato, B14).** Otázka na
oponenta: smíme sérii zavřít, když žádná podoba nebyla ustálená a běželo jedno losování? Náš důvod: křivky
vlastních podob stojí (34,6 po 34,9 %), soupeřovy rostou, a rozdíl je 40 až 80 bodů.

## 6. Nově převzaté cizí výsledky (z abstraktů, práce nečteny celé)

- B16, [2608.28809](https://arxiv.org/abs/2608.28809): převod hotového modelu se 752 mil. vah na tři hodnoty ztrácí
  hlavně odborná fakta (43,8 → 26,2 %), dovednosti drží na 77 až 96 %.
- A21, [2310.07064](https://arxiv.org/abs/2310.07064): knihovna pravidel, kterou si velký model sám sbírá a ověřuje,
  +10 až 30 bodů přesnosti u úloh na vztahy a počty; pravidla přenosná na jiný model. Do stavby: zákony do paměti.
- B17, [2505.11574](https://arxiv.org/abs/2505.11574) (jen souhrn z hledání): převod na 4 bity zhorší matematickou
  úvahu (GSM8K asi o 7 %, MATH asi o 15 %); doučení na 332 vybraných příkladech za minuty ji vrátí. Do stavby: po
  zhrubení krátké cílené doučení. Nenašli jsme, jestli totéž vrátí paměť řešených postupů bez doučení (návrh G19).
- [2311.08360](https://arxiv.org/abs/2311.08360) (jen souhrn z hledání): čtení ze zadání se při učení objeví a zase
  slábne, protože si síť totéž uloží do vah. Do předpisu učení (U38): učení zastavit podle zkoušky na neviděných
  zákonech.
- A20, [2607.27919](https://arxiv.org/abs/2607.27919) a [2508.01832](https://arxiv.org/abs/2508.01832): paměť jako
  samostatná naučená síť; malý model s ní dorovná model s více vahami (39 % méně vah celkem).

- **Doplněno 06:30 (dva díly z rešerše ke G19t, z abstraktů; plán stavby B18 a B19):**
  [LoTA-QAF](https://arxiv.org/abs/2505.18724): doučený přídavek se třemi hodnotami se do hrubých vah vloží beze
  ztráty (Llama 3.1/3.3, Qwen 2.5; u doučení na jednu úlohu je podle autorů běžný 16bitový přídavek lepší).
  [BitNet Distillation](https://arxiv.org/abs/2510.13998): přesný Qwen doučený do tří hodnot váhy pro konkrétní
  úlohu je srovnatelný s přesným modelem, až 10× méně paměti, 2,65× rychlejší na procesoru. Důsledek pro nás:
  „hrubý model stejně dobrý na jedné úloze“ je známé; nové je totéž napříč obory s pamětí.

## Hlavní otázky na oponenta (07:02; podrobné otázky jsou u každé části)

1. **G1d (část 9):** souhlasíte se závěrem „ne trvalé vytlačení, ale pomalejší a nespolehlivé učení“ a s tím,
   že megabajtovou sázku už neopíráme o G1c?
2. **G19 (část 8):** je správné zavřít „paměť řešených úloh jen přiloženou k hotovému hrubému modelu“ jen pro
   tuto konfiguraci (bez učení, 1,7 a 4 mld. vah, slovní úlohy, čtyři ukázky)? Smíme z rozdílu velikostí a z toho,
   že náhodné ukázky byly lepší než podobné, něco vyvozovat?
3. **G18, čtvrtá vlna (část 11):** rozdíl 2 body při šumu asi 2 body: je 43 kombinací mimo učení dostatečná
   pojistka proti výkladu „síť se naučila tabulku kombinací“? Je správně vymezeno, co je naše (daná procenta,
   řetěz, kombinace mimo učení, 1 bit) a co převzaté (učení jistoty ze zpětné vazby)?
4. **G18, pátá vlna (část 11):** návrh se dvěma svědky; přiznaně slabá mez K3. Co by udělalo výsledek
   přesvědčivým (závislí svědci, tři svědci, jiná čísla než šest značek)?
5. **G19t (část 10):** tři otázky u návrhu; navíc zda vadí, že neučená čísla byla měřena se zrychlovacím
   balíčkem knihovny a učená bez něj.
6. **G12b (část 1):** čtyři otázky k návrhu před prvním během na kartě.
7. **Směr:** po G19t chceme první hromadu na skutečném modelu napříč obory (hrubý model + paměť faktů + učené
   čtení postupů + krátké doučení, proti přesnému dvojčeti). Je to správný další krok k metě „náš Qwen 2× až 3×
   lepší než standardní“, nebo vidíte levnější rozhodující pokus?

## 7. Série G18: zákony v paměti (návrh k posouzení; první vlna běží na procesoru od 03:25 UTC, první výsledky níže)

Vzniklo z výkladu G12 výše: megabajty na kartě šetří to, co ve vahách vůbec nemusí být, a pravidla jsou v našem
světě 5× větší než fakta. Majitelova druhá vrstva paměti („přepisovatelné zákony“) v naučené podobě: paměť drží
i pravidla; síť přečte záznam věci, napíše vlastnosti, paměť jí vrátí řádek pravidla pro hodnotu, kterou síť sama
napsala (16 buněk), síť z něj vybere buňku; u dvou kroků další čtení. Program `experiments/vetev/laws.py`, celý
návrh, rešerše, meze Z0 až Z4 (zapsané 03:24 UTC před prvním během) a vlastní slabá místa: deník 15, kap. 21.

Převzato: pravidlo podané v zadání velký model použít umí ([2310.07064](https://arxiv.org/abs/2310.07064),
[2210.05675](https://arxiv.org/abs/2210.05675)). Nové: síť učená od nuly s hrubými vahami, megabajty proti síti se
zákony ve vahách, zákon zapsaný a přepsaný po učení, čtení adresované vlastním výstupem.

První výsledky (03:46 UTC; 4 miliony otázek, jedno losování, procesor; meze Z0 až Z4 se čtou až po doběhnutí sítí
šířky 64 a kontroly bez zákonů v paměti):

| síť | megabajty | odvodí | zákon, který v učení nebyl | přepsaný zákon (podle starého) | dva kroky | dva kroky, nové zákony |
|---|---|---|---|---|---|---|
| 1 bit, šířka 16 | 0,0064 | 100,0 % | 100,0 % | 100,0 % (0,0 %) | 99,7 % | 100,0 % |
| přesná, šířka 16 | 0,038 | 100,0 % | 100,0 % | 100,0 % (0,0 %) | 100,0 % | 60,2 % (předtím 99,8 %) |
| srovnání G12: přesná šířky 64, zákony ve vahách | 0,369 | 99,5 % | nejde | nejde bez učení | 48,7 % | nejde |

Výpočet na otázku se dvěma kroky: 0,97 milionu násobení (44 kousků, úzká síť) proti 2,24 milionu (12 kousků, síť
šířky 64), tedy 0,43×. Paměť zákonů 0,026 MB a faktů 0,005 MB leží na disku. Pád na 60,2 % u přesné sítě na konci
učení zapisujeme jako slabé místo (síť se začala opírat o jména naučených pravidel). Druhá vlna s mezemi Z5 až Z7
zapsanými před během: 2 000 zákonů se stejnou sítí; čtyři podobné řádky s klíčem, z nichž si síť správný najde
sama; nejmenší čtenář (deník 15, kap. 21).

**První vlna celá (04:24 UTC; 5 sítí, 4 miliony otázek, jedno losování, procesor). Kontrola bez zákonů v paměti
(04:43): táž síť na 1 bit šířky 64 odvodí 12,9 %, nový zákon 6,4 % (hádání 6,25 %).** Sloupce: megabajty / odvodí / nový zákon / přepsaný zákon (podle starého) / dva kroky / dva kroky na
nových zákonech.

| síť | MB | odvodí | nový | přepsaný | dva kroky | dva kroky, nové |
|---|---|---|---|---|---|---|
| 1 bit, šířka 16 | 0,0064 | 100,0 % | 100,0 % | 100,0 % (0,0 %) | 99,7 % | 100,0 % |
| 1 bit, šířka 32 | 0,0141 | 100,0 % | 100,0 % | 100,0 % (0,0 %) | 100,0 % | 100,0 % |
| 1 bit, šířka 64 | 0,0363 | 100,0 % | 100,0 % | 100,0 % (0,0 %) | 100,0 % | 100,0 % |
| přesná, šířka 16 | 0,038 | 100,0 % | 100,0 % | 100,0 % (0,0 %) | 100,0 % | 60,2 % |
| přesná, šířka 64 | 0,373 | 100,0 % | 100,0 % | 100,0 % (0,0 %) | 100,0 % | 84,4 % |

Verdikty: Z0, Z1, Z2, Z3 vychází. Z4 vychází u sítě na 1 bit; u přesné sítě těsně ne (84,4 %, mez 85 %).

**Pozorování (bez meze) a nová mez Z12.** Přesným sítím čtení zákonů, které v učení nebyly, ke konci učení
slábne (šířka 64 po 2 milionech otázek: nový zákon 100 → 91,9 %, dva kroky 100 → 88,0 %; na naučených zákonech
stále 100 %). Je to známý jev (výše). U sítí na 1 bit jsme ho neviděli. Domněnka: síť na 1 bit nemá kam zákony
uložit, takže u čtení zůstane; zkouší ji 4× delší učení (mez Z12, zapsaná 03:55 UTC před během).

**Třetí vlna (meze Z8 až Z11, zapsané 03:52 UTC před během): zákon jako postup.** Svět má 16 základních úkonů
(pevná přeházení hodnot) a zákon je recept ze tří úkonů: odvozená hodnota = h[(f[první] + g[druhá]) mod 16]. Paměť
vrátí jen tři jména úkonů; úkony musí síť umět z vah a recept provést. Nový zákon je kombinace úkonů, kterou síť
nikdy neviděla. Převzato: malá síť učená na proudu různých úloh novou kombinaci známých prvků použít umí
([Nature 2023](https://www.nature.com/articles/s41586-023-06668-3)). Nové: hrubé váhy, zákony z paměti vedle
faktů, megabajty, přepsání zákona.

**Výsledek třetí vlny s přímou odpovědí (04:46 UTC; 4 mil. otázek, jedno losování): nevyšlo.** Přesná síť šířky 64
odvodí 6,7 %, síť na 1 bit 6,5 % (hádání 6,25 %; fakta 100 %); křivka je po celé učení rovná. Z8 a Z10 nesplněny,
Z9 a Z11 se nečtou. Data jsou v pořádku (odpověď jde u 4 000 vylosovaných otázek přepočítat z toho, co síť vidí).
Zavřeno v konfiguraci: odpověď jedním kouskem, 3 vrstvy, šířka 64, 4 mil. otázek. Převzatý výklad: složená úloha
bez mezikroků nedává při učení nápovědu ([2204.02892](https://arxiv.org/abs/2204.02892)). Podle pravidla
zapsaného předem u Z8 běží **dodatek: síť píše mezikroky** (f[první], g[druhá], součet, výsledek; 4 psané kousky
na jedno použití zákona; meze Z13 až Z16 se stejnými prahy, zapsané 04:42 UTC před během). Do předpisu učení
šel pokyn U39 (složený zákon učit s mezikroky).

**Výsledek dodatku s psanými mezikroky (05:22 UTC; 4 mil. otázek, 2 000 zákonů, jedno losování): vyšlo, Z13 až
Z16 splněny.** Čísla v procentech, hádání 6,25 %:

| síť | MB | odvodí | nový zákon | přepsaný (podle starého) | dva kroky | dva kroky, nové | bez receptu v paměti |
|---|---|---|---|---|---|---|---|
| přesná, šířka 64 (`w64x`) | 0,3725 | 100,0 | 100,0 | 100,0 (0,0) | 100,0 | 100,0 | 6,3 |
| 1 bit, šířka 64 (`w64b`) | 0,0339 | 100,0 | 100,0 | 100,0 (0,0) | 100,0 | 100,0 | 6,1 |

Křivka sítě na 1 bit (nový zákon / dva kroky na nových): 13,5 / 7,5 po 0,25 mil. otázek; 73,6 / 51,2 po 0,5 mil.;
97,9 / 95,7 po 1 mil.; 100,0 / 99,3 po 2 mil.; 100 / 100 po 3 a 4 mil. Přesná síť má 100 % po 0,5 mil. otázek.
Zákony v paměti: 0,003 MB (2 000 receptů po třech jménech; jako tabulky 0,256 MB). Otázka na dva kroky: 24
kousků (tabulky 44). Převzaté: psané mezikroky dělají složenou úlohu naučitelnou. Naše: vykonavatel na 1 bit,
recept z paměti, nový a přepsaný zákon po učení, megabajty.
**Otázky pro oponenta:** (1) Je „400 receptů ze 4 096, které síť nikdy neviděla“ dostatečná zkouška nového zákona,
když všech 16 základních úkonů síť zná z ostatních receptů? (2) Paměť vrací přesně ten recept, který je třeba:
jak moc to výsledek nadsazuje proti hledání mezi podobnými? (3) Plyne z toho něco pro skutečný model, nebo je to
jen ukázka, že malá síť umí tabulkový výpočet s nápovědou?

**Kontrola první vlny (04:43 UTC):** síť na 1 bit šířky 64 bez zákonů v paměti odvodí 12,9 %, nový zákon 6,4 %.

Otázky pro oponenta: (1) Je výklad G12 jako kapacity správný, nebo něco přehlížíme? (2) Není G18 v tomto světě
samozřejmost (čtení tabulky), která o jazykovém modelu nic neřekne? Jaký nejmenší další stupeň by to řekl?
(3) Je poctivé srovnávat megabajty sítě, když paměť zákonů leží na disku a zadání je 3,7× delší?
(4) Je domněnka „hrubé váhy drží síť u čtení“ správně postavená, nebo ji mez Z12 (jedna šířka, jedno losování)
nemůže rozhodnout? (5) Stačí recept ze tří úkonů jako odpověď na výhradu „síť jen čte tabulku“?

**Čtvrtá vlna (návrh k posouzení; meze J0 až J5 zapsané 05:32 UTC před prvním během; běhy `j64x`, `j64b` od 05:45).**
Jistota záznamu v procentech a počty s ní přes dva kroky (nápad majitele; pokyny U26 a U27). Každý ze tří záznamů,
na kterých stojí odpověď (fakt, první zákon, druhý zákon), nese jednu ze šesti značek (100, 95, 85, 70, 50, 30 %)
a je podle ní opravdu špatně. Síť píše odpověď podle ukázaných záznamů a potom jeden kousek „správně / špatně“;
při učení dostane, jak to dopadlo. Jistota sítě = pravděpodobnost kousku „správně“. 43 z 216 kombinací značek
se v učení na dva kroky neobjeví. Meze: jistota sítě se od skutečné správnosti liší v průměru přes kombinace
nejvýš o 5 bodů (přesná síť), 7 bodů (1 bit), 8 bodů na kombinacích mimo učení; na těch je aspoň 2× blíž než
počty „nejmenší značka“ a „průměr značek“; odvozování zůstává (99 a 98 %). Kontrola bez sítě: čistý součin
značek se od skutečnosti liší o 4,0 až 4,4 bodu (chybný záznam občas dá správnou odpověď náhodou), nejmenší
značka o 9,5 až 9,9, průměr o 30 až 31; šum měření asi 2 body.
**Otázky pro oponenta:** (1) Je mez proti „nejmenší značce“ (rozdíl jen 2×) dost ostrá na tvrzení „síť násobí“?
(2) Chyby záznamů jsou nezávislé; jak moc to výsledek nadsazuje proti zdrojům, které se opisují? (3) Síť si
může pravdivé záznamy zapamatovat a chybu poznat sama; měříme to vedle (jistota uvnitř jedné kombinace značek).
Stačí to k oddělení „počítá se značkami“ od „zná pravdu“?

## 8. Série G19: vrátí paměť řešených postupů hrubému modelu úvahu? (CELÁ, 06:39 UTC; verdikty V0 až V3 níže)

Předzkouška bez učení na veřejných modelech (nic naše): přesný Qwen3 (1,7 a 4 mld. vah) a jeho hrubé dvojče se
třemi hodnotami váhy (Ternary-Bonsai), stejných 500 slovních úloh a stejné zadání jako v G2. Paměť: 7 473
řešených úloh učicí části téže sady, adresa vyhledávačem e5-base-v2. Tři podání: úloha sama; čtyři náhodné řešené
úlohy; čtyři nejpodobnější. Meze V0 až V3 zapsané 04:36 UTC před prvním během (deník 15, kap. 22): V1 hrubý
s pamětí nejvýš 1 bod pod přesným bez paměti; V2 ztráta hrubého proti přesnému se s pamětí zmenší aspoň na
polovinu; V3 podobné aspoň o 2 body nad náhodnými.

| Model | MB | úloha sama | čtyři náhodné | čtyři nejpodobnější |
|---|---:|---:|---:|---:|
| přesný, 1,7 mld. vah (`q17`) | 3 441 | 79,6 (G2: 79,6) | 79,6 | 78,4 |
| hrubý, tři hodnoty váhy, 1,7 mld. vah (`t17`) | 457 | 73,0 (G2: 73,0) | 72,4 | **68,2** |
| přesný, 4 mld. vah (`q4`) | 8 045 | 91,2 (G2: 91,2) | 90,4 | 90,0 |
| hrubý, tři hodnoty váhy, 4 mld. vah (`t4`) | 1 068 | 84,2 (G2: 84,2) | **86,8** | 85,6 |

Přesnému modelu paměť postupů nepomáhá (−1,2 bodu; šum asi ±1,8): 48 úloh, které sám vyřešil, s pamětí pokazil,
42 přidal. Opsaná ukázaná odpověď: 14 a 27 odpovědí z 500 (správné číslo je mezi ukázanými u 2,2 a 6,0 % úloh).
**Hrubý model (05:56): paměť řešených úloh mu uškodila** (73,0 → 68,2 %; 67 úloh pokazil, 43 přidal; náhodné
ukázky neškodí: 72,4 %; opsaných odpovědí mezi 159 špatnými je 7). Pro velikost 1,7 mld. vah V1, V2 i V3
nevycházejí (ztráta hrubého proti přesnému se s pamětí zvětšila z 6,6 na 10,2 bodu; podobné ukázky jsou 4,2 bodu
pod náhodnými). Série jako celek už vyjít nemůže; větší dvojice se doměřuje kvůli zápisu s konfigurací.
Náš výklad: podoba „jen přiložit paměť postupů k hotovému hrubému modelu“ nefunguje; čtení postupů se hrubý
model musí učit (v G18 se to síť na 1 bit naučila, ale za 4× delší učení).
Přesný model se 4 mld. vah (06:27): paměť unese a nepomáhá mu (91,2 → 90,0 %; 27 úloh pokazil, 21 přidal; 28 opsaných odpovědí).
**Konečné verdikty (06:39; `g19.py limits`, meze zapsané před během):** V0 splněna u všech čtyř modelů.
V1 nesplněna (hrubý s pamětí 11,4 a 5,6 bodu pod přesným bez paměti; mez 1 bod). V2 nesplněna (ztráta hrubého
proti přesnému: 6,6 → 10,2 bodu u 1,7 mld. vah; 7,0 → 4,4 u 4 mld. vah, zbývá 63 %, mez polovina). V3 nesplněna
(podobné ukázky minus náhodné: −4,2 bodu [−8,2; −0,4] a −1,2 [−4,0; 1,4] u hrubých modelů).
Hrubý model se 4 mld. vah: s nejpodobnějšími ukázkami 22 úloh pokazil a 29 přidal; s náhodnými 13 pokazil
a 26 přidal. **Zapsáno jako slepá cesta s konfigurací** (plán, kap. 7): „paměť řešených úloh jen přiložená
k hotovému hrubému modelu, bez učení“. Zavřené není: učená podoba (G19t, část 10), větší hrubé modely, jiné
úlohy, jiný výběr ukázek. Nový pokyn U41 (předběžně).
Další dvě otázky: (4) Podobné ukázky jsou u hrubých modelů horší než náhodné; je to dost na pokyn „nespoléhat
na podobnost“, nebo jen šum jednoho losování náhodných ukázek? (5) Smíme z rozdílu velikostí (1,7 mld. škodí,
4 mld. neškodí) něco vyvozovat, nebo je to jen jedna dvojice bodů?
**Otázky pro oponenta:** (1) Je pokles 4,8 bodu (67 proti 43 úlohám) dost na tvrzení „škodí“, nebo jen „nepomáhá“?
(2) Může za pokles délka zadání (738 kousků místo 97), ne obsah? Náhodné ukázky jsou stejně dlouhé a neškodí.
(3) Jaká nejmenší učená podoba by otázku rozhodla poctivě (stejné doučení pro přesný i hrubý model, s pamětí
i bez ní)?

## Doplněk k částem 3 a 4 (05:45 UTC; průběžné)

- **G1d, losování 1:** síť bez paměti se všemi fakty náhodnými (`r_c_w1`) má po čtvrtém, posledním bloku 27,3 %
  (5,9 → 7,0 → 13,1 → 27,3); losování 0 mělo 90,4 %. Rozptyl 63 bodů mezi losováními: dvě losování na velikost
  rozdílu nestačí, směr je v obou stejný (s pamětí 99,8 až 99,9 %). Polovina náhodných ustálena na 93,6 %
  (losování 0: 98,5 %).
- **G17, losování 0:** výběr ze 4 sad z první vrstvy ustálen na 75,0 % (běžná síť stejné velikosti 75,3 %);
  výběr ze 4 sad po vrstvách po třetím bloku 75,9 % (běžná 75,5 %), neustáleno; 64 sad: 73,2 až 73,9 % při
  0,176 až 0,184 MB (běžná síť té velikosti 96 až 97 %).
- **G12:** síť na 1 bit s pamětí při 2 000 věcech ustálena na 21,8 % (méně věcí nepomohlo; brzdou jsou pravidla
  ve vahách, ne fakta).

## 9. G1d celá: verdikty D0 až D5 (05:56 UTC; dvě losování, 30 běhů z 30; třetí losování neběželo)

Hlavní číslo: odvozování na neviděných dvojicích (hádání 6,25 %); síť šířky 64 (0,3689 MB); blok 48 mil. otázek,
strop 4 bloky.

| Běh | Co drží síť ve vahách | losování 0 | losování 1 |
|---|---|---|---|
| d | nic (fakta v paměti) | 99,9 (ustáleno po 2 blocích) | 99,8 (ustáleno po 2) |
| a | nic (fakta plynou z jména) | 99,7 (ustáleno po 2) | 99,8 (ustáleno po 2) |
| n 2 000 | 2 000 náhodných faktů | 98,9 (ustáleno po 3) | 98,5 (ustáleno po 3) |
| b | polovina z 10 000 náhodně | 98,5 (ustáleno po 4) | 93,6 (ustáleno po 4) |
| n 5 000 | 5 000 náhodných faktů | 93,9 (neustáleno) | 94,9 (neustáleno) |
| c | 10 000 náhodných faktů | 90,4 (neustáleno; 24,4 → 72,1 → 85,2 → 90,4) | 27,3 (neustáleno; 5,9 → 7,0 → 13,1 → 27,3) |
| x | síť, která odvozuje, si uloží fakta do vah | 6,0 | 5,8 |
| y | potom společné učení | 94,0 (neustáleno) | 87,4 (neustáleno) |

Verdikty: **D0 splněna** (fakta 99,9 až 100 %). **D1 (hlavní) nesplněna** („a“ − „c“: 9,3 a 72,5 bodu; chtělo
se aspoň 30 ve všech losováních). **D2 nesplněna** (1,2 a 8,1; 6,2 a 66,3). **D3 a D5 nesplněny jako obecné
tvrzení** (9,5 a 72,5; 8,5 a 71,2 bodu). **D4:** pokles po uložení faktů 93 až 94 bodů (čteme jako známé
zapomínání, ne jako důkaz vytlačení); návrat při společném učení 94,0 a 87,4 %, neustáleno a roste.

**Náš závěr:** trvalé vytlačení odvozování fakty ve vahách se při této velikosti nepotvrdilo; jde o pomalejší
a mezi losováními nespolehlivé učení. Větu z části 3 „čím víc faktů síť drží ve vahách, tím hůř odvozuje“
opravujeme na „při stejném rozpočtu učení“. Megabajty sázky „malé jádro s pamětí“ se dál opírají o G12 (hrubé
váhy jdou jen s pamětí) a G18 (zákony v paměti), ne o G1c.
**Otázky pro oponenta:** (1) Souhlasíte, že po G1d už G1c megabajtovou sázku nepodpírá? (2) Rozptyl 63 bodů mezi
losováními u běhu „c“: stojí třetí losování za 3 až 4 USD, nebo je závěr „ne trvalá mez“ dost pevný i tak?
(3) V losování 1 si síť bez paměti za daný strop fakta neuložila (67,4 %) a doučila je až při učení pravidel:
kazí to srovnání losování?

## 10. Série G19t: hrubý veřejný model doučený číst paměť postupů (návrh k posouzení; předáno ke spuštění 06:27 UTC)

Učená podoba G19 (naše pravidlo 12: nápad se zkouší naučený). Úplný návrh, rešerše a meze: deník 15, kap. 23
(zapsáno 05:59 UTC, před jakýmkoli během; doplněk o čase a penězích 06:24).

- **Modely:** veřejný model se třemi hodnotami váhy (Ternary-Bonsai, 1,7 mld. vah, 457 MB) a jeho přesné dvojče
  (Qwen3, 3 441 MB). Váhy se nemění; učí se jen nízkohodnostní přídavek (hodnost 16 na všech lineárních
  vrstvách bloků, 17,4 mil. čísel, asi 35 MB; počítá se do megabajtů).
- **Data:** učení na 7 473 řešených úlohách učicí části GSM8K; zkouška na stejných 500 úlohách jako G2 a G19.
  Rameno „čtenář“ má při učení i zkoušce v zadání čtyři nejpodobnější řešené úlohy (při učení nikdy úlohu samu).
- **Ramena:** hrubý čtenář, hrubý jen doučený (úloha sama), přesný čtenář, přesný jen doučený. Dvě kola, měření
  po každém kole. Nedoučená čísla se berou z G19 a znovu se neměří.
- **Meze:** T1 (hlavní) hrubý čtenář aspoň 78,6 % (nedoučený přesný model sám má 79,6 % při 7× větším souboru);
  T2 čtenář aspoň o 2 body nad hrubým jen doučeným; T3 po stejném doučení s pamětí je hrubý nejvýš 3,3 bodu
  pod přesným (nedoučená ztráta je 6,6 bodu).
- **Převzato:** cílené doučení vrací zhrubenému modelu počty (ověřeno u 4 bitů), nízkohodnostní přídavky, doučení
  s dohledanými ukázkami. **Nové:** tři hodnoty váhy × paměť postupů × doučení, proti přesnému dvojčeti.
- **Vlastní slabá místa:** jedna sada úloh a doučení na její učicí části (o celém spektru nic neříká); neměří se,
  jestli doučení neubralo jinde (přídavek jde vypnout); jedno losování, 500 úloh (šum asi ±1,8 bodu); veřejné
  modely mohly sadu vidět.

**Otázky pro oponenta:** (1) Je T1 poctivě postavená, když se srovnává doučený hrubý model s nedoučeným přesným?
(Proto je vedle T3 se stejným doučením pro oba.) (2) Stačí jako kontrola „paměť, nebo jen doučení“ rameno
doučené na úloze samotné, nebo je třeba i rameno doučené s náhodnými ukázkami stejné délky? (3) Jakou zkoušku
na jiných úlohách chcete vidět, aby se dalo říct, že doučení neubralo jinde?

**Stav 07:01:** série běží na kartě od 06:37 s pojistkou 2,5 h (kvůli rezervě na účtu); čekáme ramena
`t17m` a `t17p` (T1, T2), rameno `q17m` (T3) nejspíš až po dobití. První start spadl na omezení stahování
z Hugging Face; skript opraven tak, aby knihovna při načtení modelu nestahovala zrychlovací balíček
(`USE_HUB_KERNELS=NO`). Neučená čísla z G19 byla měřena s balíčkem, učená ramena bez něj: výpočet je tentýž,
rozdíl může být v zaokrouhlení (jedna až dvě úlohy z 500). Otázka: stačí to takhle přiznat, nebo chcete neučený
model změřit znovu bez balíčku?

## 11. G18 doplněno (06:27 UTC; procesor, jedno losování)

- **Dlouhé učení (pohled bez meze k Z12; mez sama je nesplněná mou chybou v zápisu):** síť na 1 bit i přesná
  síť šířky 16 drží po 16 milionech otázek 100 % na nových zákonech i na dvou krocích. Domněnka „hrubé váhy drží
  síť u čtení“ se nepotvrdila: přesná síť nespadla. Žádné nové tvrzení z toho neděláme.
- **Nejmenší čtenář s 2 000 zákony (`k16`, vedle Z5, bez meze):** 1 bit, 0,0064 MB; nový zákon 98,7 %, dva kroky
  na nových zákonech 95,9 %, křivka ještě roste. Podle počítání zapsaného předem je to 32× pod nejmenším možným
  souborem sítě, která by 1 600 zákonů držela ve vahách (0,205 MB). Mez Z5 (šířka 64) ještě běží.
- **Jistota v procentech (čtvrtá vlna), polovina učení:** rozdíl hlášené jistoty od skutečnosti na kombinacích
  značek mimo učení 2,3 bodu (přesná síť) a 2,6 bodu (1 bit); součin značek bez sítě 4,4 bodu, šum asi 2 body.
  Verdikty J0 až J5 až z konce učení.
- **Jistota v procentech (čtvrtá vlna) CELÁ (06:50): meze J0 až J5 všechny splněny.** Rozdíl hlášené jistoty od
  skutečného podílu správných odpovědí: jeden krok 2,0 / 2,0 bodu (přesná síť / 1 bit), dva kroky na kombinacích
  z učení 1,8 / 2,1, **dva kroky na kombinacích mimo učení 1,9 / 2,2** (mez 8); bez sítě: součin značek 4,4,
  nejmenší značka 9,5, průměr 30,9. Obě sítě jdou podle ukázaných záznamů ve 100 %. Soubory 0,374 a 0,0344 MB.
  **Oprava novosti (naše chyba v rešerši před během):** učení jistoty ze zpětné vazby „vyšlo / nevyšlo“ je známé
  ([2601.11004](https://arxiv.org/abs/2601.11004)); za naše držíme jen daná procenta u záznamů, řetěz dvou kroků,
  kombinace mimo učení a čtenář na 1 bit.
  Otázky: (1) Je rozdíl 2 body při šumu asi 2 body vůbec rozlišitelný od „síť se naučila tabulku 216 kombinací“?
  Kombinace mimo učení (43) jsou proti tomu jediná pojistka; stačí? (2) Síť je blíž než součin značek (1,9 proti
  4,4), protože chybný záznam někdy náhodou dá správný výsledek. Není to vlastnost jen tohoto malého světa
  (16 hodnot)?
- **Pátá vlna (dva svědci pro jeden záznam; meze K0 až K5 zapsané 06:35 před během; běží):** fakt ukazuje paměť
  dvakrát, každý záznam se svou značkou a nezávisle špatně; síť jde podle vyšší značky a hlásí jistotu. Kontrola
  bez sítě: „značka svědka, podle kterého se jde“ je 9,2 bodu od skutečnosti, přesný počet 2,4, šum 1,8; kde dva
  slabí svědci souhlasí, je skutečnost o 27 až 31 bodů nad značkou. Přiznaná chyba: mez K3 (9 bodů) je slabá,
  prostý počet má 9,2; rozhodují K4 (pod 4,6 bodu) a K5 (směr).

