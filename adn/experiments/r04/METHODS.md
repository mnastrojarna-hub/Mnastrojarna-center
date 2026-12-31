# ADN R04 – data a metoda

## Úlohy a rozdělení dat

Každá úloha má vlastní vstup a klasifikační hlavu. Prostřední tři reziduální bloky jsou společné a dostávají ve stejném kroku všech pět druhů dat. Identita úlohy je známá. Výpočet pracuje s připravenými vstupy. Neučí se sám poznat typ souboru, číst věty v pořadí ani generovat text.

| Zdroj | Trénink | Test | Úkol a zpracování |
|---|---:|---:|---|
| [MNIST](https://keras.io/api/datasets/mnist/) | 60 000 | 10 000 | 10 číslic, 28 × 28 pixelů |
| [Fashion-MNIST](https://github.com/zalandoresearch/fashion-mnist) | 60 000 | 10 000 | 10 kategorií oblečení, 28 × 28 |
| [UCI Letter Recognition](https://archive.ics.uci.edu/dataset/59/letter+recognition) | 16 000 | 4 000 | 26 písmen z 16 vlastností, prvních 16 000 pro trénink |
| [UCI HAR](https://archive.ics.uci.edu/dataset/240/human+activity+recognition+using+smartphones) | 7 352 | 2 947 | 6 činností z 561 atributů telefonu, původní rozdělení podle osob |
| [AG News](https://github.com/mhjabreel/CharCnn_Keras/tree/master/data/ag_news_csv) | 120 000 | 7 600 | 4 témata zpráv, titulek a text, nejvýše 48 slov podle TF-IDF ze slovníku 8 192 položek |
| [USPS](https://www.csie.ntu.edu.tw/~cjlin/libsvmtools/datasets/multiclass.html#usps) | pouze banka vzorů | 2 007 | další sada rukopisu, číslice 0–9, test přenosu bez úpravy vah |

Používáme veřejné zdroje, jejich snímky ověřujeme podle [SHA-256](hashes.txt). Repozitář neobsahuje jejich kopie. Standardizace a slovník vznikají jen z trénovacích částí. U textu rozhoduje výběr slov, síť průměruje jejich vektory, takže nevidí slovosled.

[audit.csv](audit.csv) počítá shody zpracovaných vstupů bez ohledu na štítek. Písmena mají 380 shod s tréninkem a zprávy 24. Stejné atributy mohou pocházet i z různých původních příkladů. V [robust.py](robust.py) vylučujeme shody i opakované testovací vstupy. Ostatní CSV ponechávají původní rozdělení. Druhou sérii jsme přidali po zahájení první, žádné testovací štítky nepoužíváme k optimalizaci vah. Opakované hodnocení stejných testovacích dat nepředstavuje nezávislou replikaci.

## Porovnávané sítě

Každý sdílený blok obsahuje LayerNorm, dvě matice s aktivací GELU, reziduální součet a volitelný adaptér. Router zvolí dva směry, jejich koeficienty smíchá pomocí softmax a upraví 32 kanálů společné projekce. Top-2 neznamená, že se počítá jen část všech skóre. Trvalé spoje se mění v obou hlavních maticích všech tří bloků. Ostatní váhy zůstávají husté.

| Režim | Rozdíl |
|---|---|
| dense, 0 | hustá kontrola bez routeru |
| dense, 8 | hustá kontrola s adaptérem |
| small, 8 | užší vnitřní vrstva se stejným počtem vah, kolik mají řídké varianty živých |
| fixed, 8 | pevná náhodná maska s 25 % původních spojů ve dvou maticích každého bloku |
| random, 8 | odstranění slabých vah, náhodné doplnění |
| grow, 8 | odstranění slabých vah, doplnění podle velikosti klouzavého průměru gradientu |
| local, 8 | obdobně jako grow, dva řádky z každých 16 vyberou polovinu kandidátních bloků |

Maska je při učení vynucená nulováním gradientu a resetem stavů AdamW pro změněné pozice. Každých 80 kroků do 75 % tréninku se v jednom řádku vymění podíl přibližně 0,12 × (1 − krok / délka) živých spojů. Pole new počítá počet živých pozic mimo výchozí masku na konci učení. Local ověřuje omezený výběr uvnitř standardního zpětného průchodu, který pořád počítá plný gradient. Live proto měří počet nezamaskovaných vah. Implementace je ukládá hustě a sama nezaručuje zrychlení. V R04 neprobíhá biologická simulace ani konsolidace z R02. RAM zde slouží jako samostatná paměť příkladů.

## Protokol

1. [multitask.csv](multitask.csv) obsahuje 7 variant × 3 semena 41–43, 2 000 optimalizačních kroků po 64 příkladech každé úlohy s vracením. Celkem 640 000 předložení na běh. Každá úloha má stejnou váhu v průměru pěti křížových entropií. AdamW, špička 0,002 po 80 krocích, lineární pokles v posledních 30 %, weight decay 0,01.
2. [joint.csv](joint.csv) obsahuje dalších 12 tréninků se semeny 71–73 po 1 400 krocích, 448 000 předložení na běh. Režimy dense bez routeru, fixed a grow s osmi směry při šířce 256 a grow se 16 směry při šířce 384. Poslední varianta mění šířku i počet směrů, nelze oddělit jejich vliv. Dva řádky na trénink jsou měření stejných vah. Cache přidává 64 trénovacích vektorů na třídu. Příspěvek dvanácti nejbližších sousedů tvoří 25 % předpovědi. Měříme uložené vektory a indexy bez režie.
3. Pro kombinaci úloh vybíráme 20 000 pětic s vracením, náhodné pořadí úloh a počáteční stav 0 až 6. All5 vyžaduje všech pět štítků současně správně. Rule prochází nejpravděpodobnější štítky a počítá nový stav (3 × stav + štítek) modulo 7. Learned vede rozdělení přes sedm stavů a využívá samostatnou malou síť učenou na všech 182 jednotlivých dvojicích stav–symbol. Kontrolujeme zvládnutí jednotlivých přechodů. Pětikrokové kombinace při učení neviděla. Výsledný stav se může shodovat i při chybě jednoho štítku. Jde o umělé pravidlo nad reálnými daty, které neurčuje přirozený význam mezi článkem a číslicí. Model přechodu není započítán v parametrech klasifikátoru, je stejný pro všechny varianty v daném semeni.
4. [robust.csv](robust.csv) opakuje kombinované hodnocení po odstranění duplicit. Missing nahradí náhodných 25 % souřadnic nulou, u textu výplňovým tokenem. Without_new vyřadí nové trvalé váhy bez opravy modelu. Random_cut vyřadí v každé matici stejně mnoho náhodně vybraných živých vah. Without_router vypne celý adaptér včetně projekce. Tato ablace neměří čistý efekt routeru.
5. [routing.csv](routing.csv) měří efektivní počet směrů podle entropie výběru a vzájemnou informaci mezi identitou úlohy a náhodně zvoleným členem dvojice směrů při rovné váze úloh. Rozdílná aktivita sama nedokazuje užitečnost.
6. [transfer.csv](transfer.csv) hodnotí USPS s původní hlavou MNIST. Obrázky 16 × 16 převádíme na 20 × 20 a doplníme okraj 4 pixely. Z trénovací části USPS vezmeme 1, 8 nebo 32 příkladů na číslici, pro každé semeno stejné mezi modely. Porovnáváme původní model, hlasování sedmi sousedů podle kosinové podobnosti pixelů, totéž v naučené reprezentaci a jejich variantu s průměrem pravděpodobností klasifikátoru a hlasování ve vektorech. Paměť využívá dodatečné označené příklady. Přenos bez nich udává pouze sloupec raw.

Časy trénování vznikaly při souběhu několika procesů, nelze je vykládat jako přesný výkon hardwaru. Neměřili jsme energii, GPU ani náklady na externí provoz.
