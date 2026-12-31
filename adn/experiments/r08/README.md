# ADN R08 | Které kombinace stojí za další měření?

[Stav celého výzkumu](../RESEARCH.md) · [Plán](PLAN.md) · [Postup, limity a reprodukce](METHODS.md) · [Přehled 18 variant](test_summary.csv) · [Rozdíly a intervaly](paired.csv)

**Největší přínos v této sérii má větší paměť dostupná při odpovědi.** V následném experimentu získala pevná síť 84,81 %, varianta s potvrzovanými synapsemi 84,76 %. Rozdíl +0,05 bodu [−0,10 až +0,20] je uvnitř pásma praktické shody ±1 bod. Výhodu samotného přepojování na stabilních úlohách jsme nepotvrdili. Vyšší skóre stojí další paměť a využívá známý typ úlohy.

![Vliv architektury a paměti](results.svg)

## Co bylo vyzkoušeno

Osm klasifikačních úloh, dvě šířky, 18 konfigurací. Na šířce 96 čtyři semena pro průzkum, na 256 osm pro test. Celkem 216 kombinací sítě, šířky a semene. Všechny dostaly po základním tréninku dvě varianty opakování a pět způsobů odpovědi. Přidali jsme výběr podle úlohy, mřížku velikostí paměti, větší banky a kontrolu rychlosti. Opakování týchž počátečních tréninků v doplňkových skriptech nejsou nezávislé důkazy. Přesnosti různých kol nejsou přímo srovnatelné.

### 1. Kde se vzal rozdíl

| Postup | Průměrná přesnost |
|---|---:|
| Pevná D16, střídání celých dávek, 128 na úlohu pro opakování, bez čtení | 79,84 % |
| Pevná D16, osm úloh v každé dávce, stejné příklady, bez čtení | 80,39 % |
| Stejné míšení, 512 pro opakování, bez čtení | 81,28 % |
| Navíc 512 příkladů pro rychlé váhy a vyhledávání | 82,72 % |
| Totéž s 2 048 příklady pro čtení | 84,12 % |
| Výběr způsobu odpovědi na validaci pro každou úlohu a kapacitu | **84,81 %** |

Každý řádek představuje postupnou změnu. Součet změn neizoluje samostatné příčiny. Poslední dva kroky byly přidány po pozorování předchozích výsledků. Zlepšení nelze připsat pouze směrování, hustotě nebo paměti. [Srovnání finálních konfigurací](final_pairs.csv)

### 2. Paměť pro učení proti paměti pro odpověď

Průměr čtyř modelů fixed16, confirm16, early16 a gelu0. Všechny mají 48 kroků opakování v promíchaných dávkách. V tabulce je výstup s kombinovanou korekcí (both).

| Počet vzorků pro opakování na úlohu | Čtení 32 | Čtení 128 | Čtení 512 |
|---|---:|---:|---:|
|32|76,29 %|79,19 %|81,06 %|
|128|79,38 %|80,49 %|82,32 %|
|512|80,14 %|81,56 %|82,69 %|

Od výchozích 128/128 přidalo zvětšení samotného opakování na 512 vzorků +1,07 bodu [0,77 až 1,38], zvětšení samotného čtení +1,83 [1,58 až 2,08] a obojí +2,20 [1,74 až 2,67]. Přínosy se částečně překrývají. Při 32/32 vyšla kombinace o 0,95 bodu hůř než samotný výstup stejné sítě. [Všechna nastavení](sizes_summary.csv) · [Úlohy](sizes_tasks.csv) · [Kontrasty](sizes_contrasts.csv)

### 3. Větší paměť a specializace

Dvě sítě fixed16 a confirm16, opakování 512 na úlohu. Zobrazen je průměr přes obě sítě a osm semen.

| Příklady na úlohu při čtení | Síť | Samotní sousedé | Rychlé váhy se sítí | Obě korekce se sítí | Výběr na validaci dle kapacity |
|---:|---:|---:|---:|---:|---:|
|512|81,26 %|81,32 %|81,94 %|82,74 %|82,68 %|
|1 024|81,26 %|82,66 %|82,21 %|83,46 %|83,72 %|
|2 048|81,26 %|83,93 %|82,48 %|84,14 %|84,79 %|

Samotní sousedé stále vyžadují neuronovou síť pro výpočet reprezentace. Při 2 048 vzorcích přidala kombinace proti vlastní síti +2,87 bodu [2,71 až 3,04]. Volba dle konkrétní kapacity přidala dalších +0,65 [0,54 až 0,77]. Naproti tomu pevná volba přenesená z malé validační sítě a 128 vzorků dosáhla při 2 048 jen 82,92 %. Nejlepší způsob čtení závisí i na velikosti banky.

Na písmenech získala samostatná klasifikace podle sousedů 86,59 % oproti 71,40 % síťového výstupu. U zpráv sousedé získali 48,83 %, síť 50,04 % a obě korekce 52,02 %. Při velké paměti validační výběr dal u písmen i číslic ve všech 16 případech přednost sousedům. U zpráv se rozhodoval mezi kombinací, rychlými vahami a přimícháním sousedů. Výsledek zpráv zůstává nejslabší. [Výsledky po úlohách](large_tasks.csv) · [Četnosti výběru](choices.csv) · [Validovaný výběr](choice_tasks.csv) · [Intervaly](choice_contrasts.csv)

Tato fáze je průzkumná. Impuls k volbě podle konkrétní kapacity vznikl po předchozím vyhodnocení téhož testu. Volba samotná používá validační štítky. Potvrzení potřebuje nové zdroje, samostatné rozdělení dat a variantu bez známé identity úlohy.

### 4. Přepojování a směry při 128 vzorcích

Při míšení úloh v jedné dávce měla varianta fixed64 bez čtení banky 80,59 %, fixed16 80,39 %, early16 80,39 %, confirm16 80,34 % a adaptive16 80,26 %. D64 proti D16 získala +0,19 bodu [−0,01 až +0,40]. Vynechání adaptéru u pevné sítě změnilo skóre vůči D16 o −0,09 [−0,26 až +0,08]. Nejvyšší skóre při přenesené volbě paměti mělo fixed64 s 80,90 %. [Průzkum](validation_summary.csv) · [Test všech variant včetně dílčích propadů](test_comparisons.csv)

Přepojení s dvojím potvrzením proti fixed16 změnilo výsledek o −0,06 [−0,26 až +0,15]. Při kombinaci s míšením uvnitř dávek se jeho relativní přínos změnil o +0,03 [−0,11 až +0,17]. Nová součinnost těchto zásahů se neprokázala. U fixed16 samotné míšení v dávkách přidalo +0,55 bodu [0,07 až 1,03]. Mění i počet aktualizací jednotlivých hlav.

| D16 | Výměny na trénink | Zapomenutí před opakováním v bodech | Po opakování v bodech |
|---|---:|---:|---:|
| Pevná |0|8,96|0,32|
| Dle chyby |297 408|10,73|0,15|
| Dvakrát potvrzená |39 586|9,74|0,27|
| Potvrzení jen během prvních dvou úloh |10 881|8,79|0,23|

Při tomto rozpočtu bychom mohli vůči řízení podle chyby snížit počet výměn zhruba o 96 % a udržet podobnou kvalitu. Počet výměn není měřítkem úspory času. Pro stabilní úlohy má zatím nejsilnější praktický argument pevná maska. Test při změně relevantních vstupů z R07 zůstává důvodem pokračovat ve vývoji plasticity.

### 5. Cena odpovědi

[Orientační měření CPU](speed.csv) na jedné opakované síti fixed16. Medián pro jeden příklad byl 0,455 ms bez čtení, 0,545 ms s rychlou korekcí, 0,611 ms s oběma korekcemi u 512 záznamů a 0,772 ms u 2 048. Poslední varianta trvala asi 1,69× tak dlouho jako samotná síť. Proměnlivá volba metod podle úlohy se samostatně nečasovala.

Samotná síť fixed16 má 1 965 486 parametrů, v FP32 přibližně 7,50 MiB. Vektory pro 2 048 příkladů u všech osmi úloh mají dalších 16 MiB před štítky a další režií. Oproti tomu již odvozená rychlá korekce zabere 62 KiB a bez sousedů dosáhla při velké bance v průměru 82,48 %. Využití externí paměti tedy musí vstoupit do porovnání komprese.

### 6. První zúžení a ověření pořadí při větší paměti

K původní dvojici přibyly tři kontrolní konfigurace. Výběr způsobu odpovědi je na validaci každého modelu a úlohy, 512 příkladů pro konsolidaci a 2 048 pro čtení.

| Model | Průměr % | Rozdíl proti fixed16 v bodech s 95% intervalem |
|---|---:|---:|
| pevná bez směrového adaptéru |84,86|+0,04 [−0,13 až +0,22]|
| přepojení na začátku D16 |84,81|+0,001 [−0,11 až +0,12]|
| pevná D16 |84,81|reference|
| pevná D64 |84,78|−0,04 [−0,20 až +0,12]|
| průběžné potvrzování D16 |84,76|−0,05 [−0,20 až +0,10]|

Rozpětí před zaokrouhlením je 0,094 bodu. Všechny intervaly vůči fixed16 leží uvnitř ±1 bodu. Náskok 64 směrů z menší banky se nepřenesl. Tato série neumí rozlišit, jestli změnu pořadí způsobil objem paměti, změna výběru odpovědi či náhodné kolísání. Všechny běhy mají známý typ úlohy a již používané datové zdroje.

**Priority další práce.** Pro stabilní úlohy vést jako nejjednodušší základ pevnou masku bez směrového adaptéru s volbou paměti. D16 držet jako srovnávací řadu. Pro proměnlivé vztahy s omezeným připojením zachovat souboj počátečního a průběžného potvrzování. D64, náhodný růst a čtyři aktivní směry ponechat jako doplňkové kontroly. Rychlou korekci bez vyhledávání testovat samostatně při přísném limitu paměti. Další nezávislý experiment má porovnat stejně nákladné modely na nových zdrojích, včetně neznámé identity úlohy a náhlých změn.

[Porovnání pěti konfigurací](selection_pairs.csv) · [Jednotlivé úlohy](selection_tasks.csv) · [Tři velikosti paměti](selection_summary.csv)
