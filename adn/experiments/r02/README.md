# ADN R02 – kdy si má síť ponechat nový spoj?

**Rozhodnutí pro R03.** Pokračovat s výběrem dočasných vazeb podle přínosu na druhé sadě pozorování. Trvalé místo přidělovat podle historie přínosu s postupným zapomínáním. U stabilních úloh ponechat jednoduchou kontrolu s jednorázovým výběrem vah.

![Přizpůsobení sítě a adaptivní výběr](results.svg)

Celkem 430 krátkých běhů na CPU ve třech samostatných syntetických úlohách. Žádné měření jazyka, spotřeby energie nebo GPU. Výsledky mezi úlohami nelze násobit. Jde o výzkumný prototyp. Biologickou inspirací je [studie motorického učení u myší](https://www.nature.com/articles/nature08389). Algoritmus níže je inženýrský návrh.

## 1. Přechod z dočasné do trvalé paměti

[consolidate.py](consolidate.py) generuje 60 epizod. Každý výstup má osm neznámých stabilních vstupů a několik proměnlivých. Na začátku epizody 30 se čtyři stabilní vstupy vymění. Vstupy mají různou četnost aktivity. Síť dostává pro učení spojité lineární výstupy, přesnost hodnotí shodu znaménka na oddělených datech. To je snazší než učení pouze z binárních štítků.

- Každá epizoda obsahuje 128 příkladů pro návrh, 128 pro ověření a 128 pouze pro test. Test se do rozhodování nevrací.
- Trvalá banka má nejvýše 10 míst na výstup. Váhy se aktualizují podle chyby. Nejvyšší absolutní korelace vstupu se zbývající chybou navrhnou dočasné spoje.
- V režimu count se počítá opakované zařazení kandidáta mezi 11 nejsilnějších vazeb na druhé sadě při korekci vlastního příspěvku. Číslo 11 je předem daný parametr. Fire počítá aktivitu vstupu, benefit odhad zhoršení čtvercové chyby po odebrání spoje.
- Z dosavadního skóre zbývá v každé epizodě 82 %. Po dosažení 1,5 může nový kandidát vytlačit slabší spoj. Stará místa se mohou dál měnit. Skóre přínosu je omezeno na 0 až 2, takže mimořádně silný důkaz může stačit hned. Evidence zůstává uložena i u neaktivních dvojic.
- Adaptive nejprve prověří až osm návrhů. Ponechá ty, jejichž samostatné přidání na ověřovací sadě sníží průměrnou čtvercovou chybu o více než 0,25. Pak používá pravidlo benefit. Prahy závisí na škále dat.

### První série

[plastic.csv](plastic.csv) obsahuje 50 běhů, šířky 128 a 512, pět inicializací, tři nové proměnlivé vztahy v každé epizodě. U šířky 512 v posledních deseti epizodách dosáhlo zmrazení topologie po epizodě 29 přesnosti 79,09 %, četnost aktivity 84,09 %, okamžitá výměna 91,58 %, přínos s historií 95,68 % a opakované potvrzení 95,84 %. Zmrazení dovoluje měnit hodnoty vah. Metody nemají stejnou škálu skóre, rychlost ani obsazenost.

### Zátěžová a následná série

[stress.csv](stress.csv) má 80 běhů se semeny 10–14. Při dvou přechodných vazbách na jednu epizodu byly ze zkoušených pevných rozpočtů nejlepší tři sloty. Při pěti vazbách na pět epizod bylo lepších pět. Série zahrnuje i přepočtenou četnost aktivity a pomalejší potvrzení.

[adaptive.csv](adaptive.csv) má 60 dalších běhů se semeny 30–34 a šířkou 256. Hodnoty jsou průměry total_acc v epizodách 50–59 přes pět běhů. Každý řádek CSV shrnuje deset epizod od start, číslováno od nuly.

| Proměnlivé vazby × trvání | Count 3 | Count 5 | Benefit 8 | Adaptive do 8 | Průměr vybraných |
|---|---:|---:|---:|---:|---:|
| 2 × 1 | 95,02 % | 92,99 % | 91,07 % | **96,61 %** | 1,97 |
| 4 × 3 | 91,55 % | 91,45 % | 89,37 % | **93,73 %** | 3,31 |
| 5 × 5 | 89,35 % | 91,11 % | 89,23 % | **93,15 %** | 3,93 |

Benefit 8 izoluje přínos filtru při stejném počtu prověřovaných kandidátů. Počet vybraných před přesunem do trvalé banky je ukazatel využití, nikoli výpočetní úspory. Tři kandidáti na deset míst znamenají 30 % vůči kapacitě trvalé banky. R01 měl jiný jmenovatel. Počet změn a jejich délka se v této sérii měnily společně.

## 2. Trvalé propojení mezi čtyřmi skupinami signálů

[graph.py](graph.py) používá 128 až 1 024 vstupů a stejný počet výstupů, osm skutečných příčin na výstup, po dvou z každé skupiny. Úloha je záměrně řídká a lineárně separovatelná. Model trénuje na binárním znaménku 240 dávek po 64, test má 1 024 nových vektorů. Stejná data pro všechny metody v daném semeni. [graph.csv](graph.csv) a [simple.csv](simple.csv) obsahují 120 běhů.

| Metoda při šířce 1 024 | Výsledné spoje | Přesnost |
|---|---:|---:|
| Pevná náhodná maska | 12 288 | 51,01 % |
| Náhodná obnova | 12 288 | 53,43 % |
| Plná matice | 1 048 576 | 92,20 % |
| Ořez po tréninku | 12 288 | 98,30 % |
| Průběžná obnova podle gradientu | 12 288 | 99,28 % |
| Jednorázový výběr po 12 dávkách | 12 288 | 99,33 % |

Průběžná obnova mění dva z 12 spojů na výstup každých 12 dávek do kroku 180. Po vyřazení spojů mimo počáteční masku přesnost klesla na 51,03 %. U once a prune počáteční maska zahrnuje vše. Trénink stále počítá husté gradienty.

## 3. Osm kroků přes rozporná data

[run.py](run.py) a [board.py](board.py) zahrnují 90 + 30 tréninků. Čtyři druhy vztahů, osm zdrojů, dva opisují. Síť odhaduje důvěryhodnost zdrojů z 12 kontrolních údajů. Všechny varianty dostávají stejné vstupy. Raw vynechává vypočtený dočasný odhad spolehlivosti. V modelu grow se mění 15 % aktivních spojů prostřední vrstvy každých 20 kroků do 75 % tréninku. Řídká maska drží čtvrtinu této vrstvy. Směrový adaptér používá dvě z osmi větví. Síť se učí jednotlivé vztahy, řetězení provádí samostatný algoritmus.

V [runs.csv](runs.csv) dosáhlo prosté hlasování po osmi krocích 23,19 %, pravidlo s kalibrací 58,84 %, malá síť bez routeru 68,09 % a grow při šířce 64 dosáhl 68,05 %. Shift mění obvyklé spolehlivosti i testovací světy. V samostatné sérii [board.csv](board.csv) se při šířce 64 u grow zvýšila přesnost z 70,61 % s jedním stavem na 70,85 % s 32. Při šířce 512 a 32 stavech dosáhl 70,62 %. Jde o uchovávání pravděpodobností kandidátů. Obecnou nástěnku hypotéz jsme netestovali.

## 4. Rychlost a limity

[speed.csv](speed.csv) měří jednovláknovou inferenci CPU, medián devíti sérií po 50 opakováních. Stejná naučená matice v FP32 zabírá 4 194 304 B hustě a 155 656 B v CSR včetně indexů. Pro dávku 32 klesl čas násobení ze 759 na 59 µs. Samostatně v úloze se zdroji trvalo sestavení mapy a 768 osm kroků dlouhých dotazů 1 199 µs. S platnou mapou v RAM stačilo 101 µs. Mapa má 49 152 B a musí se obnovit při změně faktů či vah. Časy nelze násobit. Chybí měření SSD, GPU, celkové paměti a joulů.

## Reprodukce

Linux, Python 3.12, CPU. Spouštět v této složce. Skripty přepíšou CSV. Board uloží lokální demo.pt pro speed. Pořadí řádků a čas se mění.

```bash
python -m pip install torch==2.8.0 --index-url https://download.pytorch.org/whl/cpu
python -m pip install -r ../r01/requirements.txt
export OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
python run.py 360
python board.py
python graph.py
python graph.py extra
python consolidate.py
python stress.py
python adaptive.py
python speed.py
python plot.py
python check.py
```

Další test má omezit hledání kandidátů na malou podmnožinu a porovnat s plným hledáním při stejných datech i čase. Zásadní riziko je čtvercová paměť historie kandidátů. Pro další ověření přenosu je třeba nelineární úloha se vzácnými, ale důležitými vztahy a oddělené měření účinku délky a počtu změn.
