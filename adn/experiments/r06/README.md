# ADN R06 • Kdy se vyplatí směrování a jak malý může být specialista?

**342 tréninků od začátku** na CPU. V sekvenčním učení 132 hlavních a 12 kontrolních běhů. Dále 150 specialistů a 48 dodatečných běhů na písmenech. Dalších 48 pokračování ze společných stavů pro test paměti počítáme zvlášť. Žádný model zde negeneruje jazyk. Největší konfigurace má přibližně dva miliony uložených parametrů.

[Souhrn konfigurací](summary.csv) · [Párové rozdíly včetně jednotlivých úloh](contrasts.csv) · [Poměry velikostí](compression.csv) · [Efekt adaptéru](adapter.csv) · [Kontroly na písmenech](letter_summary.csv)

![Porovnání intervalů](results.svg)

## Vývojové rozhodnutí

Ponechat pevnou masku a rovnoměrné opakování. Pro kontinuitu měřit D16 a vedle něj vždy levnější D0. Druhou výzkumnou větev zaměřit na malé specialisty. Od směrování požadovat zisk proti běžné skryté vrstvě podobné velikosti. Větve s malými rozdíly archivujeme jako otevřené. V tomto kole by výběr podle nejlepší setiny vedl k nepodloženému závěru.

## 1. Osm úloh v jedné síti

Čísla jsou průměry testovací přesnosti v procentech po rovnoměrném opakování. D je počet dostupných směrů, k počet vybraných pro jeden příklad v bloku. Výchozí k je 2. U D0 adaptér chybí.

| Maska a směry | šířka 96 | šířka 256 |
|---|---:|---:|
| pevná D0 |80,54|81,56|
| pevná D4 |80,77|81,52|
| pevná D16 |80,92|81,53|
| pevná D64 |80,91|81,47|
| pevná D16 k4 |81,07|81,58|
| růst D4 |80,58|80,96|
| růst D16 |80,76|81,15|
| růst D64 |80,80|81,04|
| menší výměna D16 |80,82|81,19|
| náhodný růst D16 |80,64|81,28|
| adaptivní D16 |80,63|81,06|
| přeházené dávky změn D16 |80,58|81,00|

Párové odhady v procentních bodech, v závorkách 95% t-intervaly přes šest společných semen.

- D64 proti D4 při pevné masce přidalo u šířky 96 +0,14 (−0,18 až +0,47), u 256 −0,05 (−0,39 až +0,30). Rozdíl těchto efektů činí −0,19 (−0,73 až +0,35). Při růstu činí interakce −0,14 (−0,70 až +0,42). Pro automatickou výhodu větší sítě není opora. Skutečné využití jednotlivých směrů jsme v R06 nelogovali.
- U šířky 256 a D16 má běžný růst proti pevné masce −0,38 (−0,60 až −0,17), adaptivní −0,46 (−0,80 až −0,13). U adaptivní výměny činí rozdíl na písmenech −1,97 (−3,24 až −0,69), na nelineárních interakcích +0,60. Proti rotaci stejných dávek je průměr +0,07 (−0,08 až +0,21).
- Vyvážené opakování posunulo pevnou D16 při šířce 256 ze 74,34 na 81,53 %. Rozdělení paměti podle chyby dalo 80,99 %, po přeházení kvót 80,67 %. Rozdíl cílené proti rovnoměrné alokaci −0,54 (−1,14 až +0,07) zůstává otevřený. S adaptivní výměnou dosáhla rovná paměť 81,06 %, cílená 80,69 % a přeházená 80,30 %. Přínos dalších kroků nelze z měření před a po oddělit. Kontrolu pokračováním na poslední úloze obsahuje [R05](../r05/README.md).

## 2. Samostatně trénovaní specialisté

Šířky 32 a 256, D16. Poměr je velký děleno malý. Pásmo praktické shody ±1 bod přebíráme z R05. Shodu uvádíme při celém intervalu uvnitř pásma. Nepatrný bodový rozdíl s širokým intervalem nestačí.

| Úloha | Uloženo | Po masce | Malý % | Velký % | Rozdíl a interval v bodech |
|---|---:|---:|---:|---:|---:|
| Složené pravidlo |38,37×|20,31×|96,91|97,17|−0,26 [−0,93 až +0,41]|
| Pohyb |24,93×|13,23×|93,29|93,36|−0,07 [−1,33 až +1,20]|
| Oděvy |22,32×|12,23×|82,67|81,98|+0,68 [−0,40 až +1,77]|
| Interakce |38,37×|20,31×|91,78|92,66|−0,88 [−2,35 až +0,59]|
| Písmena |37,16×|19,49×|85,61|91,40|−5,79 [−7,32 až −4,25]|

Při D0 vyhověly i pohyb (30 726 proti 933 894 parametrům, +0,43 bodu, interval −0,06 až +0,92), složené pravidlo a interakce. Velká síť může být zbytečně široká. Jde o nezávislé tréninky a poměr dvou zvolených velikostí. Neměříme minimální velikost potřebnou k dané kvalitě, komprimování konkrétního checkpointu ani zrychlení. U šířky 64 s D16 činí ztráta na písmenech 2,16 bodu při 12,43× méně uložených vah.

## 3. Písmena jako zkouška možného mechanismu

V první sérii přidalo D16 proti D0 u šířky 32 celkem 4,80 bodu, u šířky 256 jen 0,19. Následný průzkum na stejném testu s osmi novými semeny rozlišil šest možností.

| Varianta šířky 32 | Parametry | Přesnost % |
|---|---:|---:|
| Bez adaptéru |13 946|80,45|
| Stejný vstup do routeru pro všechny příklady |23 210|81,75|
| D4 |20 870|84,58|
| D16 |23 210|86,01|
| D64 |32 570|86,29|
| Přidaná větev 32 → 48 → 32 s GELU |23 162|86,74|

D16 překonala konstantní bránu o 4,26 bodu [3,71 až 4,81]. Konstantní brána má méně funkčních stupňů volnosti. Proti přidané běžné větvi vyšlo −0,73 [−1,86 až +0,40]. Převaha ani praktická shoda zde není rozhodnuta. D64 proti D4 přineslo +1,71 [1,19 až 2,23], proti D16 jen +0,28 [−0,23 až +0,79]. D zároveň mění počet vah.

## Jak číst data a zopakovat běh

- Python 3.12, Linux CPU, torch 2.8.0, stejné závislosti a příprava jako [R04](../r04/README.md), navíc scipy 1.17.0. Spouštět ze složky r06 vedle r04 a r05. Zdrojová data připravit podle R04 až po prepare.py včetně. Vstupy staví [R05](../r05/lifelong.py). K běhu stačí jeden proces, počty pracovníků lze měnit. Skripty přepisují svoje CSV.
- Tři reziduální bloky d → 2d → d s GELU a normalizací. Čtvrtina pozic v každém řádku obou matic je povolená. Adaptér přičítá U diag(g) V z, kde g je vážený průměr k naučených řádků délky 32 podle top-k logitů z normalizovaného stavu z. Každý blok má své parametry. Router skóruje všech D možností. Model zná typ úlohy a volí odpovídající vstup i výstup. Dvě verze pravidla mají společný vstup s příznakem a odlišné hlavy.
- MNIST, Fashion-MNIST, UCI Letter, UCI HAR, AG News s až 48 indexy slov podle TF-IDF, nelineární interakce včetně sinu a součinů, dvě znaménková pravidla se změnou znaménka geometrické složky. Pevné testy po 2 048 příkladech, validace po 1 024. Tréninkové dávky s vracením. Některé testy už byly pozorovány v R05. Intervaly zachycují variabilitu tréninku při daných datech. Bez korekce na mnoho porovnání, výsledky jsou průzkumné.
- Semena 401–406, prvních šest úloh v náhodném pořadí, poslední dvě vždy původní a změněné pravidlo. Stejná inicializace společných vah v rámci šířky, vnořené řádky routeru. AdamW 0,0016, 48 kroků po 80 na úlohu. Výměna po 24 krocích odstraní nejmenší absolutní váhy a přidá pozice s největší absolutní hodnotou exponenciálně průměrovaného gradientu (koeficient 0,85), případně náhodné. Nové váhy a momenty začínají nulou. Parametr r je poměr výměn k ponechaným, podíl měněných je přibližně r/(1+r) se zaokrouhlením v řádku. Běžně r=0,30, nízké 0,10, adaptivně 0,05 + 0,45 × min(1, průměr ztráty posledních osmi dávek / ln počtu tříd). Rotace posouvá hodnoty o tři úlohy až po dokončení zdrojového běhu. Jde o kontrolu offline. Nové vazby smějí přežít další výměny. Chybí zvláštní dočasná vrstva a mechanismus záměrného trvalého uložení.
- Paměť pro opakování má 1 024 dříve trénovaných příkladů, buď 128 na úlohu, nebo minimum 32 a zbytek úměrně konečné normalizované ztrátě omezené na 0,05 až 1 a umocněné na 1,5. Kontrola rotuje kvóty o tři. Před přídělem uchováváme až 1 024 kandidátů na úlohu. Všechna ramena mají 64 kroků po 80, 8 na úlohu, lr 0,00045. Změna se týká rozmanitosti uložených vzorků. Každé rameno začíná stejnými váhami i stavem optimalizátoru.
- Specialisté mají jen vlastní vstup a výstup. Semena 501–506, 400 kroků po 96, AdamW 0,0016. Doplňkové testy 601–608 vznikly po pozorování výsledků, v letter.csv znamená −16 konstantní vstup jedniček do routeru, v capacity.csv znamená −1 běžnou paralelní větev. Nová semena neposkytují nezávislý test jiných dat.
- V surových CSV jsou přesnosti ve zlomcích, v souhrnech v procentech. early a forget měří pokles validační přesnosti od naučení po stav před a po opakování bez poslední úlohy. new počítá finální pozice mimo počáteční masku. live odčítá zakázané váhy, zahrnuje i nevybrané hlavy a tabulky. Zápis i násobení jsou husté. Časy seconds při společném využití CPU slouží pouze k diagnostice, v core bez opakování. FLOPs, příkon a latence inference nebyly měřeny.

~~~bash
export OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
python check.py
python core.py 7
python control.py 2
python specialist.py 6
python letter.py 3
python capacity.py 5
python analysis.py
python plot.py
~~~
