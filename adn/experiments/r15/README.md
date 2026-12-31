# R15 · Zapomínání, opakování a kapacita

Tři různé experimenty. Původní strom R14 pracuje se zprávami. Nový prototyp zkouší rušení různých úloh ve společné paměti. Psaní a vyhledávání odpovědí jsou samostatné kontroly. Výsledky nelze sčítat do výkonu jednoho modelu.

## 1. Původní strom

[GitHub Actions](https://github.com/mnastrojarna-hub/Mnastrojarna-center/actions/runs/52964340134) zopakoval tuto část. Všechny tabulky v adresáři pocházejí z lokálního CPU. Stejná centra i základ. Přepočet pravidel na 110 000 dokumentech AG News. Test na 7 000 jiných oknech, prefix 32 a pokračování 64 bajtů. Nižší počet bitů na bajt (BPB) je lepší.

|Listy|Původních 7,15 mil. pozic|Stejná okna dvakrát|22,49 mil. pozic z delších textů|
|---|---:|---:|---:|
|1 024|1,72156|1,71870|1,71366|
|65 536|1,72443|1,72172|1,71931|

Větší strom má postupně 1 921, 18 267 a 11 453 listů s pravidlem. Počet překročených prahů podpory nevypovídá o počtu uložených znalostí. Režimy mají různý počet pozic. Pro plný text je rozdíl velký minus malý +0,00565 BPB (95% párový bootstrap oken +0,00490 až +0,00640, 5 000 výběrů). Interval neobsahuje variabilitu trénování. Viz scale.csv a paired.csv.

Latence v latency.csv platí pro zahřátý proces, generování po jednom požadavku, bloky po 64 bajtech s přenosem 32 bajtů. Například 1 024 bajtů u většího stromu má medián 1,599 ms a p95 2,836 ms. Bez sítě, fronty, běžného LLM a měření energie.

## 2. Omezená sdílená paměť

Samostatné vstupní modely znají typ vstupu. Čtyři sítě po 12 epochách pro MNIST, Fashion-MNIST, aktivitu UCI a atributy písmen UCI. Tři textové klasifikátory pro AG News, české slovní druhy z tvaru slova (UD Czech-CAC, každý třetí trénovací token) a 32 témat SQuAD. Český klasifikátor dosáhl limitu iterací. Výchozí výsledky v encoders.csv. Kódy vstupů jsou po tréninku pevné, u textů zahrnují skóre tříd. Tím je část znalostí chráněná mimo společnou paměť.

Každý vstup volí čtyři adresy náhodnými projekcemi. Horních 9 bitů vybírá rodiče, dolních 7 list. Všech 512 rodičů a 65 536 listů má jeden nebo čtyři páry třída a síla, dohromady 264 192 nebo 1 056 768 bajtů bez vstupních modelů. Shoda sílí do 7, konkurence oslabuje nejslabší pár, při nule jej nahradí. Rodič hlasuje jen při prázdném listu. Jde o jiný mechanismus než naučená centra R14.

481 331 příkladů za průchod včetně 50 000 sloupcových sčítání. Algoritmus zprava doleva je naprogramovaný, paměť se učí 200 možností číslic a přenosu. Test 5 000 nových dvojic na šířku 2, 6 a 12 číslic včetně možných úvodních nul. Smíšený režim se čtyřmi páry ve třetím kole zvládl všechny. Sčítání není v průměru sedmi klasifikací.

|Čtyři páry, průměr sedmi testů v %|1. kolo|3. kolo|
|---|---:|---:|
|Pevné bloky|76,24|75,81|
|Promíchané příklady|82,83|83,15|
|Bloky s přídavkem starých příkladů|79,36|79,46|
|Bloky s přídavkem aktuálních příkladů|79,19|77,94|

Poslední dvě varianty po prvním bloku přidávají čtvrtinu délky každého bloku a promíchávají uvnitř něj. Tři náhodná nastavení projekcí a pořadí při stejných enkodérech. revised.csv měří po každé fázi, means.csv shrnuje vybrané fáze. Uspořádaný režim dále postupně přidává náhodné dvojice. S jediným párem klesl průměr z 78,84 % na 75,14 % po 65 536 a na 39,76 % po 131 072. Při střídání celého milionu a starých bloků se potřetí vrátil na 78,38 % a znovu spadl na nulu.

### Samostatný test po třech promíchaných průchodech

Každá zátěž začíná znovu. K původním úlohám přibudou náhodné 64bitové klíče s jednou z 64 hodnot. Test vybavení používá tytéž klíče. Staré úlohy používají oddělená testovací data. Pak se opakuje celá sjednocená sada v novém pořadí. pressure.csv a stress.csv uvádějí podrobnosti. Hodnota new_recall u base je zástupná nula před uložením.

|Čtyři páry|Staré ihned|Staré po 3 kolech|Nové ihned|Nové po 1 / 2 / 3 kolech v %|
|---|---:|---:|---:|---:|
|65 536|66,29|82,95|10,52|25,91 / 48,85 / 66,70|
|131 072|65,45|83,22|5,38|13,45 / 24,50 / 34,95|
|1 048 576|65,21|81,64|2,05|5,16 / 5,97 / 5,95|

Výchozí průměr 83,15 %. U milionu klesla čeština z 87,16 na 81,63 %. Jde o rušení při omezeném počtu položek. Náhodné hodnoty mají jen malou sdílenou strukturu. Přesná seřazená pole v exact.csv uchovala všechny klíče při 9 bajtech na dvojici bez pracovního prostoru. Rozpočet paměti je odlišný. Chybí převod přirozené otázky na přesný klíč.

## 3. Zkoušky jazyka

qa.csv používá nejbližší otázku podle TF-IDF bez zdrojového odstavce. Po deduplikaci 70 013 trénovacích otázek a 17 294 odložených ze stejných 442 článků SQuAD. Přesná normalizovaná odpověď 430 případů, z toho 13 z 1 163 v přibližném historickém výběru podle názvu. Není to standardní skóre SQuAD.

Samostatný bajtový model s kontextem do pěti bajtů postupně čte češtinu, anglické drama a odstavce ze SQuAD rozdělené podle názvu. Na každé sadě hodnotí prvních 50 000 testovacích bajtů. Všechny čtyři výsledky BPB se po třetím průchodu proti konci prvního zhoršily. Opakování mění poměr pozorování a vyhlazování. Generování uvízlo ve smyčkách, viz write.csv a samples.txt.

## Reprodukce z adresáře r15

Linux x86-64, g++, Python 3.12, NumPy 2.3.5, scikit-learn 1.8.0, PyTorch 2.8 CPU. Použít čistou pracovní kopii, skripty přepisují výsledky. Zdrojové adresy v ../r04/fetch.sh a fetch.sh.

1. Připravit train.csv a test.csv z AG News jako ve workflow adn-r15.yml. Spustit bash run.sh . a bash latency.sh.
2. Spustit bash broad.sh pro lokální rozšíření. encoders.csv je ruční přepis výstupů. Data a váhy se nepublikují.
3. Porovnat přednostně stress.csv, means.csv a paired.csv. Opakovaný lokální běh obou režimů multi.py se stejnými uloženými vstupy vytvořil totožné tabulky. Při jiných verzích knihoven se mohou vstupní modely lišit.
