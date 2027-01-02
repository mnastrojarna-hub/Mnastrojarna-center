# Balíček pro oponenta, část 5: souhrn za celou noc a nové výsledky (2. 1. 2027, 08:03 UTC)

> **Kompletní podklad k oponentuře všeho, co vzniklo od posudku části 2.** Tento soubor stačí číst jako první:
> nahoře je souhrn celé noci v jedné tabulce, pod ním nové výsledky podrobně. Starší podrobnosti jsou
> v [části 3](2027-01-02-balicek-cast-3.md) a [části 4](2027-01-02-balicek-cast-4.md), úplné tabulky a meze
> v [deníku 15](../docs/15-adn-r-vyzkumna-vetev.md), plán v [README](../README.md) (kap. 6, oddíl „Konsolidace“).

## Zadání pro oponenta

Jsi nezávislý oponent výzkumu ADN-R. Cíl výzkumu: řádově snížit náročnost nejvýkonnějších jazykových modelů při
stejné kvalitě; první meta je „náš Qwen 2× až 3× lepší než standardní“. Pravidla výzkumu: co je ověřené jinde, se
přebírá a neměří znovu; zkoumá se jen nové; každá myšlenka se zkouší v naučené podobě; meze se píší před prvním
během; slepá cesta se zavírá jen pro konfiguraci, ve které padla.

Prosíme o posudek, který u každé části řekne: (1) jestli závěr plyne z čísel, (2) jestli mez byla poctivě
postavená a nebyla po výsledku změněná, (3) co je ve skutečnosti známé a my to vydáváme za nové, (4) která slepá
cesta je zavřená moc široce nebo moc úzce, (5) co by měl být další pokus a proč. Pořadí čtení: souhrn níže, potom
oddíly 4 a 5 (návrhy **před výsledkem**, tam má posudek největší cenu), potom 1, 7, 8, 3, 2.

## Souhrn celé noci (od posudku části 2)

„Převzato“ = ověřil to někdo jiný. „Naše“ = nové, změřené tady. Vše je předběžné do posudku.

| Série | Otázka | Výsledek | Verdikt | Podrobně |
|---|---|---|---|---|
| G1c | Berou fakta ve vahách síti místo na odvozování? | síť s pamětí odvodí 99 až 100 %; síť bez paměti od 20 000 věcí 7 až 22 % (tři losování, 114 běhů); sítě bez paměti nebyly ustálené | číselně ano, příčinu rozhodla G1d | část 3 |
| G1d | Je to množství k zapamatování, nebo jen pomalé učení? | síť bez paměti se odvozovat naučí také, jen aspoň 2× pomaleji a nespolehlivě (po 192 mil. otázek 90 % v jednom losování, 27 % ve druhém; s pamětí 99,8 až 99,9 % po 96 mil.) | hlavní mez D1 nesplněna: trvalé vytlačení se nepotvrdilo | část 4, oddíl 9 |
| G12 | Dovolí paměť faktů hrubší váhy beze ztráty? | s pamětí: přesné 99,5 %, 4 bity 87,3 %, 2 bity 40,0 %, 1 bit 23,0 %; při stejných megabajtech 87,3 proti 55,8 % | hlavní mez Q1 **nesplněna**; zavřeno s konfigurací (pravidla ve vahách) | tady, oddíl 1 |
| G18, vlny 1 až 3 | Mohou z vah do paměti odejít i zákony? | síť na 1 bit, 0,0064 MB: 100 %, nový zákon 100 %, přepsaný 100 %; zákon jako postup jen s psanými mezikroky | meze Z0 až Z4 splněny; postup bez mezikroků zavřen | část 4, oddíly 7 a 11 |
| G18, mez Z5 | Desetkrát víc zákonů, stejná síť? | 2 000 zákonů, 0,036 MB, nové zákony 100 % | **splněno** | tady, oddíl 2 |
| G18, vlna 4 | Umí síť hlásit jistotu v procentech? | rozdíl od skutečnosti mimo učení 1,9 bodu (přesná) a 2,2 bodu (1 bit) | J0 až J5 splněny | část 4, oddíl 11 |
| G18, vlna 5 | Jistota ze dvou svědků (souhlas, odpor)? | přesná síť: jistota 1,7 bodu od skutečnosti na kombinacích mimo učení (mez 9), souhlas svědků ji zvedne o 27,8 bodu (skutečně 27,2), odpor sníží o 5,4; síť na 1 bit: odpovídá správně (99,7 %), jistota 9,7 bodu, souhlas jen +5,8 | přesná síť K0 až K5 splněny; 1 bit K2 až K5 **nesplněny**, jedno prodloužení učení běží | tady, oddíl 8 |
| G17 | Váha s více hodnotami podle dotazu (koeficient směru)? | <!--G17a-->hlavní meze rozhodnuty ze souborů: koeficient vybíraný dotazem megabajty nešetří (nejlepší podoba 0,2 bodu pod běžnou sítí stejně velkého souboru); nastavení podle buňky paměti +3,2 a +2,8 bodu (mez +10); sady adres do jedné tabulky se neměřily<!--/G17a--> | <!--G17b-->S1, S2, S4 **nesplněny**, S3 splněna; S5 až S7 po 10:38; zavřeno v měřené konfiguraci (jedno losování)<!--/G17b--> | tady, oddíl 7 |
| G3a, G3b | Šachovnice učená se sítí (jedna položka; součet políček)? | +2,3 bodu při stejných megabajtech (mez 15); součet 2 / 4 / 6 / 8 políček odvodí 22,0 / 34,9 / 32,1 / 11,3 % | nevyšlo, zavřeno s konfigurací | části 3 a 4 |
| G13 | Pyramida z hotových modelů s doučeným „vím / nevím“? | úspora 1,40× proti 1,35× (strop 7,3 až 8,0×) | jen pojistka V7; zavřeno v této podobě | část 3 |
| G4t | Provoz do paměti, nebo do vah? | čtenář s pamětí 15,0 a 30,7 %, nenaučený 13,2 a 25,7 % | žádná z mezí T1 až T5 na obou proudech | část 3 |
| G19 | Vrátí přiložená paměť řešených úloh hrubému modelu počty? | hrubý model 73,0 → 68,2 %; přesný 79,6 → 78,4 % | V1 až V3 nesplněny; zavřeno v podobě bez učení | část 4, oddíl 8 |
| G19t, 1. vlna | Totéž s doučením? | doučení na krátkých vzorech sady: 73,0 → 61,2 % (známý jev); rameno s pamětí: <!--Ta-->po dvou kolech 59,2 % (mez T1 78,6 %); o 2,0 bodu pod ramenem bez paměti<!--/Ta--> | <!--Tb-->T1 a T2 **nesplněny**, T3 neměřeno; zavřeno s konfigurací (známý jev, B21)<!--/Tb--> | tady, oddíl 3 |
| G19t, 2. vlna | Paměť a cíle z vlastních ověřených řešení | běží, výsledek asi v 11:00 | **návrh a meze W0 až W4 k posouzení před výsledkem** | tady, oddíl 4 |
| G20 | První hromada dílů na skutečném modelu | připraveno, čeká na kredit | **návrh a meze H0 až H4 k posouzení před prvním během** | tady, oddíl 5 |
| G12b | Paměť × hrubé váhy u jazykového modelu na skutečném textu | připraveno, čeká na kredit | návrh a meze L0 až L6 | část 4, oddíl 1 |

**Zužující se seznam.** Na žádost majitele je od 2. 1. 2027 každý směr výzkumu právě v jednom koši:
20 rozhodnuto (jde do modelu; 10 převzatých, 10 s naším měřením), 24 zavřeno, 3 se rozhodují, 13 nehotovo. Úplné
znění s konfiguracemi: [dokument 18](../docs/18-soupis-pokusu-a-rozhodnuti.md). Prosíme o kontrolu hlavně toho,
jestli něco není v koši „rozhodnuto“ předčasně a jestli je každá slepá cesta zavřená se správnou konfigurací.

**Co už oponentem prošlo a co ne** (výsledek po oponentuře u nás váží víc):

| Stav | Co |
|---|---|
| prošlo a je opraveno podle posudků z 1. 1. 2027 | měření na hotových modelech (deník 14); svět faktů: rušená paměť, jistota z oprav a strop 97 %; G1 (vrstvy jistoty na skutečných otázkách); G4; dvojčata; pyramida G7 a pyramida na cizích záznamech; svět pravidel a G1c (námitka vedla ke G1d) |
| prošel jen návrh nebo průběžný stav | G3a, G3b, G13, G4t, G2, návrhy G14 až G16 |
| čeká na posudek (části 3 a 4, předané 2. 1. 2027) | konečné výsledky G13, G1c, G4t, G3a, G3b, G1d, G19, G18 vlny 1 až 4 |
| čeká na posudek (tato část) | G12, G18 mez Z5 a pátá vlna, G17, G19t, návrh G20, nově převzaté díly |

**Oprava po kontrole surových souborů (2. 1. 2027, 08:40 UTC; deník 15, kap. 11, poslední oddíl).** Šachovnice
(váha = adresa do jedné tabulky čísel) má v našich souborech tři různé výsledky: zapnutá od prvního kroku je u malé
sítě stejná jako běžná síť stejně velkého souboru a u větší horší; součet políček od prvního kroku nevychází;
**zapnutá až po naučení sítě a učená dál vychází** (16 čísel: 90,6 % při 0,205 MB a roste, běžná síť stejně velkého
souboru 71,0 až 84,8 %; 4 čísla: 53,3 % při 0,11 MB a roste, běžná síť 44,0 až 48,7 %). Kladné běhy jsou
nedokončené, měly o polovinu delší učení než srovnávací sítě a jsou z jednoho losování. V dřívějších zápisech
byly vedené jako „soupeř, známý postup“. **Otázka na oponenta:** je srovnání použitelné, nebo je celý rozdíl
v délce učení? Jak má vypadat poctivé dotažení (série G3c: do ustálení, stejné megabajty, stejná délka učení)?

**Hlavní poučení, které z noci vyvozujeme (prosíme o kritiku):** hrubé váhy stačí tam, kde síť jen čte z paměti
(G18: 1 bit, 100 %); stojí body tam, kde musí něco držet sama (G12: pravidla ve vahách, ztráta 12 až 77 bodů).
Do paměti proto patří fakta, pravidla i postupy a ve vahách má zůstat dovednost číst a skládat. Na skutečném
modelu to zatím doložené není; rozhoduje druhá vlna G19t a G20.

**Sedm hlavních otázek na oponenta:**

1. Je hlavní poučení oprávněné, když stojí na dvou různých sériích (G12 a G18) a ne na jednom pokusu s jedinou změnou?
2. G18: zákon je tabulka nebo krátký postup a adresu dává paměť. Jak daleko je to od hledání pravidla ve skutečném textu a jaký pokus by tu mezeru změřil nejlevněji?
3. Druhá vlna G19t: je mez W2 (hrubý model 492 MB aspoň 78,6 % proti 79,6 % přesného při 3 441 MB) správná hlavní mez pro první metu? Čím lépe oddělit přínos paměti od přínosu doučení?
4. G20: stačí tři druhy úloh a jedna velikost modelu na tvrzení „stejná kvalita při 7× menším souboru“? Co by muselo přibýt?
5. Co z toho, co vedeme jako nové, je podle tebe známé? (Sami jsme po rešerši přeřadili do převzatého: doučení na krátkých vzorech škodí; hrubý model se ladí na vlastních úvahách přesné podoby.)
6. Jsou slepé cesty zavřené se správnou konfigurací (G12, G19, G3a, G3b, G13, G17)? Která jiná konfigurace by mohla mít velký vliv?
7. Většina nových výsledků je z umělého světa. Je pořadí dalších kroků (G19t druhá vlna → G20 → G12b) správné, nebo něco důležitějšího vynecháváme?

## Obsah této části

| Část | Co | Stav | Deník 15 |
|---|---|---|---|
| 1 | G12: paměť × hrubé váhy ve světě pravidel | **první losování celé, verdikty Q0 až Q4** | kap. 20 |
| 2 | G18: desetkrát víc zákonů, stejná síť (mez Z5) | **hotovo, splněno** | kap. 21 |
| 3 | G19t první vlna: hrubý veřejný model doučený na vzorových řešeních sady | rameno bez paměti celé; rameno s pamětí běží | kap. 23 |
| 4 | G19t druhá vlna: paměť a cíle z vlastních ověřených řešení | **návrh a meze W0 až W4 k posouzení před výsledkem** | kap. 23 |
| 5 | G20: první hromada dílů na skutečném modelu | **návrh a meze H0 až H4 k posouzení před prvním během** | kap. 24 |
| 6 | Nově převzaté cizí výsledky (B21, B22) | zapsáno | dok. 16 |
| 7 | G17: váha s koeficientem směru | <!--G17c-->hlavní meze rozhodnuty; S5 až S7 se doplní<!--/G17c--> | kap. 18 |
| 8 | G18 pátá vlna: dva svědci pro jeden záznam | hotovo: přesná síť splnila, 1 bit ne | kap. 21 |

## 1. G12: paměť × hrubé váhy ve světě pravidel (první losování celé)

**Otázka (nové):** snese síť, která má fakta v paměti, hrubší váhy než stejná síť bez paměti?

Svět: 5 000 věcí, 200 pravidel. Fakta o věcech má jedna síť v paměti, druhá si je musí držet ve vahách.
**Pravidla leží u obou ve vahách.** „Odvodí“ = správná odpověď u věcí, kde síť pravidlo při učení nikdy
neviděla (hádání je 6,25 %). Soubor = váhy sítě.

| Váhy | soubor | s pamětí: fakta / odvodí / dva kroky | bez paměti: fakta / odvodí / dva kroky |
|---|---:|---|---|
| přesné | 0,3689 MB | 100 / **99,5** / 48,7 (ustáleno) | 100 / **90,9** / 6,2 (ještě roste) |
| 4 bity | 0,1004 MB | 100 / **87,3** / 71,2 (ustáleno) | 99,1 / **55,8** / 7,6 (ještě roste) |
| 2 bity | 0,0549 MB | 100 / **40,0** / 18,0 (ustáleno) | 97,9 / 13,4 / 7,6 |
| 1 bit | 0,0322 MB | 100 / **23,0** / 8,5 (ustáleno) | 58,7 / 6,4 / 6,3 |

Verdikty podle mezí zapsaných předem: **Q0 splněno** (zkouška platí). **Q1 (hlavní) NESPLNĚNO:** síť s pamětí
ztrácí proti své přesné podobě 12,2 bodu při 4 bitech, 59,5 při 2 bitech a 76,5 při 1 bitu (mez: do 5 bodů).
**Q2 NESPLNĚNO** (poměr megabajtů 1×, mez 2×). **Q3 nerozhodnuto** (9,1 bodu, mez 10). **Q4 NESPLNĚNO.**
Druhé losování je neúplné a ukazuje stejným směrem.

Zavřeno **v této konfiguraci**: síť tří vrstev šířky 64, 200 pravidel ve vahách, paměť jen na fakta, jedna
společná tabulka hodnot s měřítkem řádku, učeno od prvního kroku, jedno celé losování.

Vedle, bez meze: při stejném souboru 0,10 MB odvodí síť s pamětí 87,3 % a bez paměti 55,8 %; dva kroky za sebou
71,2 proti 7,6 %. Fakta drží paměť při každé hrubosti na 100 %.

**Otázky na oponenta:** (a) Je čtení „hrubé váhy stačí tam, kde síť jen čte; berou body tam, kde pravidla leží
ve vahách“ oprávněné, když se opírá o dvě různé série (G12 a G18) a ne o jeden pokus s jedinou změnou?
(b) Sítě bez paměti při 4 bitech nebyly ustálené: mění to verdikt Q1? (Podle nás ne, mez padá už na první
půlce.) (c) Stačí jedno celé losování pro zápis slepé cesty s konfigurací?

## 2. G18: desetkrát víc zákonů, stejná síť (mez Z5, splněno)

2 000 zákonů jako tabulky v paměti (0,256 MB na disku; 1 600 v učení, 400 zapsaných až po něm), síť na 1 bit
šířky 64 se souborem **0,0363 MB** (stejným jako pro 200 zákonů), 4 miliony otázek. Nevyptané dvojice 100,0 %
(mez 95), zákony, které v učení nebyly, 100,0 % (mez 90), přepsaný zákon 100,0 %, dva kroky 100,0 %, bez zákona
v paměti 5,9 % (hádání). Nejmenší čtenář šířky 16 (0,0064 MB, bez meze): nové zákony 98,7 %, dva kroky 95,9 %.

Čtení megabajtů zapsané před během (počítání, ne měření): síť, která by 1 600 zákonů držela ve vahách, nemůže
mít soubor pod 0,205 MB (tolik bitů zákony mají). Čtenář šířky 64 je 5,6× pod touto hranicí, šířky 16 je 32×.
Zákony nezmizí, leží na disku; zmenší se to, co musí být na kartě a počítat se.

**Otázky na oponenta:** (a) Zákon je tu tabulka a adresu zákona dává paměť; jak daleko to je od skutečného
hledání pravidla v textu? (b) Je srovnání s dolní hranicí 0,205 MB poctivé, když zákony z disku nezmizí?

## 3. G19t první vlna: doučení na vzorových řešeních datové sady model zhoršilo

Hrubý veřejný model (`prism-ml/Ternary-Bonsai-1.7B-unpacked`, 1,7 mld. vah, tři hodnoty váhy, 457 MB) + jeden
přidaný malý díl (35 MB), učený na 7 473 řešených úlohách GSM8K; zkouška na 500 úlohách, které v učení nebyly.

| hrubý model | správně z 500 |
|---|---:|
| neučený, úloha sama (G19) | 73,0 % |
| doučený na vzorových řešeních sady, 1. kolo | 57,4 % |
| doučený, 2. kolo | **61,2 %** |
| doučený, 2. kolo, s pamětí čtyř řešených úloh (vedle) | 57,6 % |

Ztráta při učení klesala (0,53 → 0,43): model se vzory naučil, jen to nejsou řešení, kterými počítá správně
(vzor sady je krátký a kroky přeskakuje). **Rešerše potom ukázala, že je to známý jev** (viz část 6; u přesného
Qwen3-4B jinde změřeno 92,5 → 83,1 %). Nepočítáme to proto jako nové zjištění, jen jako potvrzení převzatého.

**Moje chyba (zapsaná v deníku):** rameno s pamětí poprvé spadlo na nedostatek paměti karty. Pojistka, která má
dávku rozpůlit, zkoušela půlky uvnitř ošetření chyby, kde ještě držela paměť nepovedeného pokusu. Zkouška
v malém to neodhalila (krátké příklady). Opraveno (commit d3c41057), rameno běží znovu od 07:16.

Verdikty T1 až T3 přijdou po doběhnutí ramene s pamětí (asi 08:25).

## 4. G19t druhá vlna (návrh a meze k posouzení před výsledkem)

**Myšlenka:** paměť postupů a cíle doučení nejsou vzorová řešení sady, ale **vlastní ověřená řešení modelu**.
Přesné dvojče (Qwen3-1.7B) vyřeší 7 473 učicích úloh stejným zadáním jako při zkoušce; nechají se jen řešení,
která končí správným číslem. Sedí to na samozdokonalování: systém si ukládá vlastní ověřenou práci.

**Převzato a neměří se znovu:** hrubý model se má ladit na vlastních úvahách přesného modelu (B21); paměť
vlastních vyřešených úloh čtená u otázky pomáhá přesným modelům (B22). **Nové:** takovou paměť čte model se
třemi hodnotami váhy (bez učení i s doučením čtení), proti přesnému dvojčeti, v megabajtech; a zdroj paměti
(větší bratr proti vlastním řešením hrubého modelu).

**Meze zapsané před prvním během:**

| Mez | Co musí vyjít |
|---|---|
| W0 platnost | učitel vyřeší 65 až 95 % učicích úloh; paměť má aspoň 4 000 řešení; hrubý neučený sám 73,0 ± 2 % |
| W1 | hrubý neučený se čtyřmi nejpodobnějšími ověřenými řešeními aspoň **75,0 %** (sám 73,0; s krátkými vzory sady 68,2) |
| W2 (hlavní) | hrubý čtenář doučený číst tuto paměť (492 MB) aspoň **78,6 %** (neučené přesné dvojče 79,6 % při 3 441 MB) |
| W3 | čtenář s pamětí je aspoň 2 body nad hrubým modelem doučeným na stejných řešeních bez paměti |
| W4 | hrubý model doučený na ověřených řešeních, zeptaný sám, aspoň 73,0 % (tedy doučení neškodí) |

**Slabá místa, která vidíme sami:** jedna sada úloh (počítání slovních úloh); jedno losování; učitel je jen
3,4× větší soubor téhož rodu; paměť je z učicích úloh téže sady, takže podobná úloha v ní může být skoro opis
(měříme a hlásíme, jak často je mezi ukázanými řešeními stejné výsledné číslo); jedno kolo učení.

**Otázky na oponenta:** (a) Je W2 (do 1 bodu pod přesným dvojčetem při sedmkrát menším souboru) správně
postavená hlavní mez pro první cíl „náš Qwen 2× až 3× lepší než standardní“? (b) Čím oddělit přínos paměti od
přínosu samotného doučení lépe než W3? (c) Jak ověřit, že doučený model neztratil jiné schopnosti?

## 5. G20: první hromada dílů na skutečném modelu (návrh a meze před prvním během)

Hrubý model (457 MB) + jeden přidaný díl (35 MB), učený jednou na směsi tří druhů úloh s pamětí (otázky
s dohledanými odstavci; otázky přes dva dokumenty; slovní úlohy s řešenými postupy), proti přesnému dvojčeti
(3 441 MB). Meze H0 až H4 jsou v deníku kap. 24; hlavní H1: hrubý model s hromadou aspoň 42,4 / 45,3 / 78,6 %
na třech hlavních zkouškách (do 1 bodu pod neučeným přesným dvojčetem na každé). Část s postupy se po výsledku
druhé vlny G19t přepíše na vlastní ověřená řešení. Čeká na dobití kreditu.

## 6. Nově převzaté cizí výsledky (ze shrnutí, práce nečteny celé)

- **B21:** hrubý model se ladí na vlastních úvahách přesného modelu, ne na krátkých vzorových řešeních sady
  ([Attend to Your Own Thoughts](https://www.alphaxiv.org/abs/2608.01078); [2603.06604](https://arxiv.org/pdf/2603.06604);
  [STaR](https://arxiv.org/abs/2203.14465); [2512.22255](https://arxiv.org/html/2512.22255v1); varování
  [2607.14552](https://www.alphaxiv.org/abs/2607.14552.md)).
- **B22:** paměť vlastních vyřešených úloh čtená u otázky ([Memory-of-Thought](https://arxiv.org/abs/2305.05181);
  [ARM-RAG](https://arxiv.org/pdf/2311.04177); [Auto-CoT](https://arxiv.org/abs/2210.03493)).

Rovně: obě převzetí stojí na shrnutích z vyhledávání. Plné texty dvou hlavních prací (2608.01078, 2603.06604)
přečteme před během G20 a stav B21 podle toho upravíme.

## 7. G17: váha s více hodnotami podle dotazu a koeficient směru

<!--G17s-->Návrh, rešerše a meze S1 až S7: deník 15, kap. 18. Původní myšlenka majitele: váha má jednu uloženou hodnotu a dotaz
k ní vybere koeficient (nebo jednu z několika sad). Vše učené od začátku, umělý svět, jedno losování, 44 běhů.
Stroj dobíhá (pojistka po dobití kreditu posunuta na 10:38 UTC, aby se rozběhnuté běhy ustálily); tabulka je průběžná, konečné verdikty S1 až S7 doplníme do tohoto balíčku.

| Síť | Megabajty | Odvodí (%) | Stav |
|---|---:|---:|---|
| běžná, šířka 32 | 0,1107 | 73,5 | ustáleno |
| koeficient podle první vrstvy, 4 sady | 0,1148 | 75,0 | ustáleno |
| koeficient podle každé vrstvy, 4 sady | 0,1153 | 75,3 | ustáleno |
| **nastavení podle buňky paměti**, šířka 32 | 0,1184 | 80,0 | ustáleno |
| koeficient podle první / každé vrstvy, 16 sad | 0,1271 / 0,1292 | 77,8 / 77,4 | ustáleno |
| sady koeficientů míchané měkce, 16 sad | 0,1292 | 79,9 | po 2. bloku |
| běžná, šířka 40 | 0,1614 | 95,4 | ustáleno |
| nastavení podle buňky paměti, šířka 40 | 0,1710 | 98,9 | ustáleno |
| koeficient podle první / každé vrstvy, 64 sad | 0,1763 / 0,1844 | 80,4 / 81,9 | po 3. bloku |
| koeficient podle každé vrstvy, šířka 40, 16 sad | 0,1845 | 95,3 | po 2. bloku |
| běžná, šířka 48 | 0,2214 | 99,6 | ustáleno |

Verdikty hlavních mezí (08:40 UTC, ze souborů; při šířce 32): **S1 nesplněno** (nejlepší ustálená podoba
vybíraná dotazem je 0,2 bodu pod křivkou běžných sítí), **S2 nesplněno**, S3 splněno, **S4 nesplněno** (nastavení
podle buňky paměti +3,2 bodu při šířce 32 a +2,8 při šířce 40; mez +10). S5 až S7 po 10:38. Vedlejší pohled bez
mezí: při stejné šířce sítě dává koeficient +1,5 až +4,3 bodu a nastavení podle buňky paměti +6,5 a +3,5 bodu;
u malé zkušební sítě stojí sada 0,7 % souboru, u velkého modelu setinu procenta.

**Oprava (2. 1. 2027):** sady adres do jedné společné tabulky se v G17 neměřily (v kódu jsou sady jen jako
koeficienty). V dřívější podobě tohoto balíčku byl běh s měkkým mícháním sad mylně označen jako „sady adres“.
Sady adres půjdou do série G3c.<!--/G17s-->

## 8. G18, pátá vlna: jistota ze dvou svědků

Návrh, rešerše a meze K0 až K5 (zapsané 06:35 UTC před prvním během): deník 15, kap. 21. Dva záznamy o téže věci
od dvou svědků, každý se značkou jistoty (100 až 30 %) a podle ní nezávisle špatně; síť jde podle svědka s vyšší
značkou a po odpovědi hlásí, jak moc si věří. 43 z 216 kombinací značek v učení nebylo. Síť šířky 64, 4 miliony
otázek, jedno losování, procesor.

| Mez | Přesná síť (0,3744 MB) | Síť na 1 bit (0,0348 MB) |
|---|---|---|
| K0 platnost (dva kroky ≥ 99 %, nový zákon ≥ 90 %) | 100,0 a 100,0 %: splněno | – |
| K1 jde podle určeného svědka (≥ 99 / 98 %) | 100,0 %: splněno | 99,7 %: splněno |
| K2 kombinace z učení (≤ 6 / 8 bodů) | 2,4: splněno | 10,0: **nesplněno** |
| K3 kombinace mimo učení (≤ 9 bodů) | 1,7: splněno | 9,7: **nesplněno** |
| K4 aspoň 2× blíž než opsaná značka (9,2) a součet značek (9,3) | 5,4× a 5,5×: splněno | 9,7 proti 9,2: **nesplněno** |
| K5 směr (souhlas ≥ +10 bodů, odpor pod) | +27,8 (skutečně +27,2) a −5,4 (skutečně −5,4): splněno | +5,8 (skutečně +27,1) a −1,6 (skutečně −5,4): **nesplněno** |

Síť na 1 bit tedy odpovídá správně, ale její jistota je stejně dobrá jako pouhé opsání značky svědka, podle
kterého jde. Její křivka na konci ještě klesala (13,8 → 9,7 bodu v poslední čtvrtině), proto podle pravidla
zapsaného před během jedno prodloužení na 16 milionů otázek (běží na procesoru).

**Vlastní slabá místa:** pravidlo „jdi podle vyšší značky“ dává vzor, síť ho neobjevuje; chyby svědků jsou
nezávislé (skuteční svědci opisují); umělý svět, jedno losování; u přesné sítě je rozdíl (1,7) pod šumem měření
(asi 1,8), takže „lepší než přesný počet“ (2,4) nic neznamená.

**Otázky:** (1) Je správné vyvodit „jistotu z více zdrojů má počítat část s jemnějšími vahami“, nebo je to jen
krátké učení sítě na 1 bit? (2) Jaký nejlevnější pokus by ukázal totéž se závislými svědky?
