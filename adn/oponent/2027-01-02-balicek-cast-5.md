# Balíček pro oponenta, část 5: rozpracováno (stav 2. 1. 2027, 07:43 UTC)

> **Ještě se nepředává.** Sbírá se, co přibylo po předání [části 4](2027-01-02-balicek-cast-4.md) (07:02 UTC).
> Předá se, až budou verdikty G17 (po 08:27), páté vlny G18 (asi 08:10) a obou vln G19t (asi 10:30).

Pravidla čtení: každé číslo říká, co měří. „Převzato“ = ověřil to někdo jiný a neměříme to znovu. „Nové“ = rešerše
nenašla, že by to někdo změřil. Závěry platí až po kontrole. Úplné tabulky, meze a výklad:
[deník 15](../docs/15-adn-r-vyzkumna-vetev.md).

| Část | Co | Stav | Deník 15 |
|---|---|---|---|
| 1 | G12: paměť × hrubé váhy ve světě pravidel | **první losování celé, verdikty Q0 až Q4** | kap. 20 |
| 2 | G18: desetkrát víc zákonů, stejná síť (mez Z5) | **hotovo, splněno** | kap. 21 |
| 3 | G19t první vlna: hrubý veřejný model doučený na vzorových řešeních sady | rameno bez paměti celé; rameno s pamětí běží | kap. 23 |
| 4 | G19t druhá vlna: paměť a cíle z vlastních ověřených řešení | **návrh a meze W0 až W4 k posouzení před výsledkem** | kap. 23 |
| 5 | G20: první hromada dílů na skutečném modelu | **návrh a meze H0 až H4 k posouzení před prvním během** | kap. 24 |
| 6 | Nově převzaté cizí výsledky (B21, B22) | zapsáno | dok. 16 |
| 7 | G17: váha s koeficientem směru | verdikty S1 až S7 po 08:27 | kap. 18 |
| 8 | G18 pátá vlna: dva svědci pro jeden záznam | verdikty K0 až K5 asi v 08:10 | kap. 21 |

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

## 7. a 8. (doplní se po doběhnutí)

G17 (váha s koeficientem směru; verdikty S1 až S7) a pátá vlna G18 (dva svědci; verdikty K0 až K5).
