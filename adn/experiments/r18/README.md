# R18 · Adresovatelný rastr přímo počítá odpověď

[GitHub Actions](https://github.com/mnastrojarna-hub/Mnastrojarna-center/actions/runs/52968635990) opakuje jádro, změnu adres, umělé řetězce a kontrolní simulátor. Publikované tabulky jsou z lokálního CPU. Kontrolní neuronové sítě, vynechané dvojice a druhý experiment s šířením aktivace běžely lokálně.

## A. Změny stavu v čase

Použitý zdroj je anglická syntetická sada [bAbI 1.2](https://s3.amazonaws.com/text-datasets/babi_tasks_1-20_v1-2.tar.gz), část en. Šest typů, každý 1 000 trénovacích a 1 000 testovacích otázek. prepare.py převádí věty na trojice aktér, sloveso, cíl. Slovník entit a sloves je ruční. Zájmeno přebírá předchozí aktéry a spojka se rozbalí na události. Proto QA11–13 neposuzují samostatnou schopnost řešit zájmena ani rozumět jazyku. Čísla podpůrných vět se nepoužívají.

V raster.cpp je 64 adres, pro každou jeden měnitelný odkaz. Každý příběh začíná prázdným stavem. Jakmile se aktivuje trojice, operace může zapsat přímý odkaz v jednom nebo druhém směru, zapsat vyřešenou cílovou adresu v jednom nebo druhém směru, případně neudělat nic. Při čtení se řetěz sleduje nejvýše osm kroků. Po každé události se pro dotazovanou entitu sleduje změna cíle a předchůdce. Otázka je tedy známá při přehrávání příběhu. Odpověď je přímo adresa.

Ruční část zahrnuje povolené operace, historii i formát dotazu. Vyhledávání programu ze správnosti konečných odpovědí volí jednu operaci pro každé z 12 sloves a jeden ze tří způsobů čtení historie. Šest restartů, nejvýše pět průchodů souřadnicovým hledáním na 60 příkladech každé úlohy, vítěz podle celé trénovací sady. Není zde jazykový model ani vyhledávání uložené odpovědi. Jde o specializovaný symbolický model s učenými pravidly.

Příklad naučeného postupu. Osoba míří na zahradu. Po sebrání předmětu odkazuje předmět na osobu. Po příchodu do kuchyně se přes dva odkazy změní i poloha předmětu. Při odložení se do buňky předmětu zapíše aktuální místo. Osoba může pokračovat jinam.

|Metoda|QA1 osoba|QA2 předmět|QA3 minulá poloha|Průměr všech šesti|
|---|---:|---:|---:|---:|
|GRU, 12 epoch|62,57|37,13|35,23|62,92|
|Transformer, 12 epoch|99,87|69,83|41,80|85,22|
|Transformer, 36 epoch|99,73|77,57|49,10|87,70|
|Rastr, pouze jeden krok|100|67,60|0|77,93|
|Rastr, kopie místo živého odkazu|100|78|17,40|82,57|
|Rastr, vypnuté čtení historie|100|100|3,10|83,85|
|Rastr s učenými pravidly|100|100|100|100|
|Samostatný ručně napsaný simulátor|100|100|100|100|

Přesnosti v procentech. Tři seedy 17, 41, 89. Kontroly používají stejné vstupní události a otázku na konci. Transformer je dvouvrstvý enkodér se čtyřmi hlavami, 54 774 parametry, GRU má 16 566 parametrů. Pevně zvolená poslední epocha, test po průchodech je diagnostický. Po prvním pokusu byl přidán delší běh. Rastr má silný ručně navržený předpoklad o světě, výpočetní rozpočty nejsou vyrovnány. Vypnutí jednotlivých funkcí se provádí bez přeučení. Pořadí operací v raster.csv odpovídá verbs v prepare.py, poslední číslice je čtení historie.

### Přenos a meze

- Po vyřazení přesných shod vstupní sekvence a dotazu s tréninkem zbývá 5 961 otázek. Všechny správně. Přeadresování entit v každém příběhu výsledek zachovalo.
- transfer.cpp pro každou z 12 dvojic osoba a předmět z tréninku odstraní všechny příběhové prefixy obsahující tuto dvojici. Testuje dotazy k danému předmětu, kde se dvojice vyskytla. Vše správně pro všechny seedy. Příklady se mezi běhy překrývají, dvojice nemusela být vždy pro odpověď nutná.
- Pro umělé řetězce délky 2, 4, 8, 12 a 24 se 16 rušivými odkazy používá stress.py vždy 1 500 případů. Při limitu osm kroků klesne průměr na délce 12 na 14,56 % a na délce 24 na 3,47 %. Seed 41 se u jednoho slovesa naučil kopírovat vyřešený cíl a někdy řetězec zkrátil. Ostatní dva seedy na těchto délkách dosáhly nuly. Zvýšení na 32 obnoví plné skóre. Tyto dotazy pouze sledují řetězce. Navíc je řešena jen malá část obecných problémů s cykly.
- Ručně napsaný simulátor v stress.py pracuje s drženými věcmi a seznamem navštívených míst. Stejné skóre omezuje tvrzení o nové architektuře. Není prokázána výhoda nad běžným symbolickým výpočtem, úspora ceny ani komprese LLM.

## B. Diferencovatelné šíření mezi buňkami

relations.py trénuje samostatnou síť od nuly na QA15 a QA16. Pro každý příběh se jména náhodně rozloží na 20 adres. Ruční parser převádí fakta na tři druhy hran (příslušnost, strach, barva), jejich obrácené směry a setrvání. Pro každou úlohu a krok se učí sedm skóre operací společných všem adresám. Identita úlohy je poskytnuta. Stav začíná na dotazované adrese. Kombinace aktivní zdrojové buňky a existující hrany předává signál cíli. Příspěvky více cest se sčítají.

Adam, 160 aktualizací po 96 příkladech. Učení používá pouze konečný cíl, žádné popisy cesty. Vyhodnocení porovnává spojité směsi a jediný vybraný směr v každém kroku. Shody nejvyšších skóre se počítají jako chyby. Každá úloha má 1 000 testů. Výsledky tří seedů po výběru jediné operace v každém kroku jsou shodné.

|Maximální kroky|QA15 dedukce|QA16 odvození barvy|
|---|---:|---:|
|1|0 %|0 %|
|2|100 %|0 %|
|3|100 %|97 %|
|4|100 %|97 %|

Nula vyplývá z nedosažitelnosti cíle při krátké cestě. Pro QA16 síť ve třech krocích zvolila operace 0,1,4. Od pojmenovaného zvířete přejde k druhu, zpět k členům stejného druhu a dále k barvě. Kontrola failures.py našla 64 otázek s více barvami u stejného druhu. U zbývajících 936 je jedinečná barva správná. Příbuzný mechanismus lze implementovat jako běžné skládání vztahů v grafu. Zkouška nedokládá originalitu ani obecné porozumění.

## Reprodukce

Na Linuxu s g++, Pythonem 3.12, NumPy 2.3.5 a PyTorch 2.8 CPU spusťte bash run.sh. Pro samotné jádro stačí bash core.sh bez externích pythonových balíčků. Zdrojová data se kontrolují přes SHA-256. Soubory CSV se při novém spuštění přepíší. Tabulky summary.csv, stress.csv, oracle.csv, transfer.csv a relations.csv obsahují výsledky jednotlivých kontrol. Neveřejná obchodní data ani placené služby nejsou potřeba.

Další rozhodovací experiment má použít jeden společný výběr operací podle obsahu otázky bez ID úlohy. Změny pravidel jen při trénování či konsolidaci. Během řešení se mění dočasný stav. Archivace z R16 nebyla v tomto pokusu potřeba.
