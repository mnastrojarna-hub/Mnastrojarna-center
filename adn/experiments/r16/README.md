# R16 · Růst a útlum pyramidy ve spánku

Prototypy adresovatelné paměti. Číselné výsledky jsou lokální průměry tří seedů 17, 41, 89. [GitHub Actions](https://github.com/mnastrojarna-hub/Mnastrojarna-center/actions/runs/52966211549) opakuje sleep.py, local.py a verify.py. Ostatní části se spouštějí lokálně.

## Co přineslo další patro

V sleep.py probíhá přes den pouze čtení. Hranice spánku jsou pevné. Jedna oblast obsahuje 65 536 umělých přiřazení, každé má čtyři adresy a jednu z 64 náhodných hodnot. Test vybavení používá stejné klíče. V každé ze tří oddělených oblastí jsou čtyři místa pro hodnoty na buňku. Při více než čtyřech různých trénovacích hodnotách přidá algoritmus pod konkrétní buňku čtyři potomky. Volbu potomka určí dva bity jiné adresy. Rodič zůstane uložený. Síly odpovídají četnostem při dávkové konsolidaci. Práh a pravidla jsem nastavil ručně.

|První oblast po učení|Přesnost|Pole v RAM|
|---|---:|---:|
|Bez dalšího patra|89,978 %|786 432 B|
|Náhodná místa pro další patro|95,488 %|1 512 128 B|
|Místa vybraná podle přetížení|99,939 %|1 512 128 B|

Viz nights.csv. Průměrně přibylo 90 712 potomků. Testovací posloupnost A B A B C C A B. Po dvou obdobích bez návštěvy se celá oblast zapíše do komprimovaného souboru a uvolní. Pokud přes den chybí, systém do dalšího spánku neodpoví. Ve fázích 7 a 8 obnovil přesnost před novým učením. Při pevném rozdělení přiděluje oblast přímo klíč. V běžném textu takový klíč předem neznáme.

## Lokální změny uvnitř jedné oblasti

local.py mění velikost aktivní množiny v šesti obdobích (8 192, 32 768, 65 536, 8 192, 8 192, 65 536). Počet potomků rostl v průměru ze 43 na 12 305 a 90 712. První verze každou noc učí navštívené buňky z aktuálního výřezu. U trvale menší zátěže dosáhla na celé sadě 85,899 % i bez mazání. S odstraněním nečinných větví klesla na 73,468 %. Po návratu všech trénovacích dat obnovila 99,939 %. Viz depth.csv. Přepisování z neúplných dat je samostatný problém.

Opravená varianta subtree.py ponechá stávající váhy aktivních větví. Po dvou stejných obdobích s 8 192 klíči odloží pouze nenavštívené potomky. Rozhodnutí využívá adresy, nepotřebuje správné odpovědi. Při odpojení potomků převezmou dotazy rodiče. Při dalším spánku se archiv načte celý. Kontrola porovnává všech 65 536 predikcí před a po obnově. Viz archive.csv.

|Stejný počet odložených potomků|Aktivní sada|Celá sada bez archivu|Po obnově|
|---|---:|---:|---:|
|Náhodně|97,575 %|97,496 %|99,939 %|
|Podle neaktivity|99,923 %|97,646 %|99,939 %|

U cíleného odložení se pole zmenšila o 21,3 % na 1 190 261 B, soubor přidal 124 037 B. Měřeny velikosti trvalých polí, nikoli proces, data, dočasná pole ani špička při přesunu. Obnova z místního souboru mohla využít cache OS. Neověřili jsme spotřebu proudu ani náklady na servery. Přesná tabulka R15 s plným klíčem zabrala pro stejný počet párů 589 824 B a měla 100% vybavení. Pro pouhé uložení těchto párů je jednodušší tabulka výhodnější.

## Další kontroly

- results.csv, run.py. Prodloužení R15 se stejnými sedmi pevnými enkodéry, sčítáním a dalšími klíči. Při 65 536 klíčích a čtyřech místech se vybavení po 3, 10 a 20 kolech dostalo na 66,70 %, 76,86 % a 76,84 %. Při milionu po 20 kolech 5,49 %. Rozšíření ze 4 na 8, 16 a 32 míst u 65 536 klíčů dalo v pátém kole 71,29 %, 98,83 %, 99,96 % a 99,96 %. Sloupec new před přidáním klíčů je zástupná nula.
- growth.py začíná s prázdnou pamětí a společně přeučí celou sadu včetně starých dat. Při 65 536 přidaných klíčích, 5 kolech a průměrně 109 455 listech dává cílený růst 99,09 % proti náhodnému 91,70 %. Průměr sedmi původních úloh 83,50 % proti 82,70 %. U 1 048 576 klíčů už roste téměř vše a rozdíl mizí (89,17 % proti 89,07 %). Pevný milion listů dosáhl 89,44 %. Jde o jinou implementaci než sleep.py.
- cycle.py a cycles.csv jsou starší kontrola mazání při přechodu mezi trénovacími bloky bez archivu. Přidělená místa se při změně větvení znovu učí. Okamžité odebrání zhoršilo první návrat do A před učením na 1,80 % proti 94,73 % s odkladem.
- language.py a language.csv jsou samostatná kontrola přístupu k textům. TF-IDF hledá v 20 963 odstavcích SQuAD včetně zdrojových odstavců pro vývojové otázky. Logistická regrese se učí začátky odpovědí na vzorku 15 000 trénovacích otázek. Na 10 521 odlišných vývojových otázkách bylo správných 56,23 % prvních odstavců a 76,65 % v první čtveřici. Jednoslovný výstup přesně souhlasil v 6,53 % případů. Pouze 4 460 otázek mělo jednoslovnou možnost. Jde o jiný test než v R15, bez propojení s pamětí sleep.py.

## Reprodukce

Z adresáře r16 po dokončení ../r15/broad.sh spustit bash run.sh. Linux x86-64, Python 3.12, numpy 2.3.5, sklearn 1.8.0, g++. Samostatné testy spánku stačí spustit s NumPy. Pro každý seed 17, 41, 89 spustit python sleep.py SEED, python local.py SEED a python subtree.py SEED. Pak python verify.py. Při opakování se CSV přepisují. Komprimované pomocné soubory existují pouze během pokusu.

Další otázka je, jak bezpečně odlišit novou znalost od opakovaného použití staré a jak odložit jen skutečně neaktivní část bez znalosti správné oblasti předem.
