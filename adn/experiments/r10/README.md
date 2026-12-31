# R10 | Co přináší adresovatelný rastr ADN-R

[Plán](PLAN.md) · [úspěšný GitHub Actions běh](https://github.com/mnastrojarna-hub/Mnastrojarna-center/actions/runs/52956976578) · [GitHub průměry](github.csv) · [lokální průměry](summary.csv) · [27 lokálních měření](raster.csv)

## Jazyk

Stejný výběr AG News jako [R09](../r09/README.md), bez štítků, pro každé semeno 901–903 trénink 2 048 × 96 a test 512 × 96 předpovědí dalšího bajtu. Nižší BPB znamená lepší předpověď. Novost určuje výskyt přesné předchozí pětice bajtů v tréninku. První čtyři cíle každého okna jsou jen v celkovém skóre. Průměrně 10 141 z 47 104 rozlišitelných kontextů bylo nových. Nejde o nové významy ani úlohy.

| Model | BPB | Nové BPB | Tabulky MiB | µs/bajt GitHub | µs/bajt lokálně |
|---|---:|---:|---:|---:|---:|
| Četnosti, přímé vyhledání |2,5030|3,3742|6,00|0,170|0,352|
| C, pevné přechody |2,5030|3,3742|6,00|0,121|0,237|
| D, paměť 4 096 |2,5030|3,3742|10,07|0,102|0,249|
| D, paměť 16 384 |2,5030|3,3742|22,25|0,111|0,224|
| C + třídy znaků |2,4826|3,2785|12,01|0,162|0,356|
| D + třídy, 4 096 |2,4826|3,2785|16,07|0,150|0,431|
| C, hloubka 7 |2,6927|3,3742|18,00|0,132|0,316|

A Transformer a B původní ADN z R09 měly 3,8668 a 3,8595 BPB. V lokálním opakování semene 901 vyšly na nových kontextech 4,102 a 4,079 BPB, čas vyhodnocení 39,96 a 47,32 µs/bajt. [A](small.json) a [B](adn.json) používají PyTorch se čtyřmi vlákny a dávkami, C/D jednovláknové C++. Trénovací výpočet ani implementace nejsou vyrovnané. V tomto malém vzorku neuronové modely prohrály už s obyčejnými četnostmi.

C používá asi 112 tisíc stavů. Dvojice stav a bajt určuje přechod. Při chybějícím přechodu zkusí kratší příponu. Pravděpodobnosti interpoluje jako četnostní model R09. Přímá kontrola vždy sestaví stav z posledních bajtů. C přenáší stav. D ukládá hotové rozdělení pod ověřeným klíčem bez učení z testových odpovědí. Druhý proud slučuje velikost písmen a číslice, při chybějící plné shodě má váhu 0,25. Jde o předem navrženou abstrakci. Univerzální neuronové jádro pro neznámé případy tu zatím není.

**Výsledek.** Přenos stavu zrychlil vyhodnocení proti přímému hledání na obou CPU. Paměť 4 096 měla 22,77 % zásahů, přínos pro čas se mezi stroji obrátil. Třídy zlepšily nové kontexty o 2,84 %, celek o 0,81 %. Předem zvolený práh 1 % celkově nevyšel. Tři semena nedokládají obecný efekt.

Počítadla fp_ops a probes měří aritmetiku nad pravděpodobnostmi a logické přístupy, vynechávají celočíselnou práci, fyzické přenosy a režii procesoru. C má 443 operací a 103 přístupů na bajt, D s 16 384 místy 250 a 57. Matice samotných šesti bloků A vyžadují při běžném hustém výpočtu asi 9,44 milionu operací na bajt. Desetinásobnou aritmetickou úsporu proti A zvládá už četnostní kontrola. Proti ní ji rastr nesplnil. Energie nebyla dostupná. Velikost tabulek nezahrnuje alokátor. Peak RSS v KiB zahrnuje i přípravu. Časy jsou průměry mediánů sedmi měření rastru. Greedy generování se může zacyklit a zvýhodnit cache, neuronové měření navíc přepočítává prefix bez KV cache. Proto rozhoduje vyhodnocení na skutečném textu.

## Dvě adresy aktivují tři další

[Řetězce](chains.csv) · [pokrytí a šum](stress.csv) · [kontrola na nových semenech](transfer.csv)

1 024 buněk × 8 příkazů. V každém kroku vnější volba určí, která ze tří adres pokračuje. Hodnotíme přesnou poslední trojici po 12 krocích, včetně neodpovědí ve jmenovateli. Nová cesta obsahuje alespoň jeden přechod mimo trénink. Model zná princip relativních posunů modulo 1 024. Skupiny odvozuje spojením buněk se shodnou trojicí posunů při stejném příkazu. Generátor strukturovaných dat přesně odpovídá tomuto předpokladu.

Při skrytých skupinách a 75 % pokrytí správně 5 842/5 842 nových cest, předem zadané skupiny podle zbytku po dělení osmi jen 147. Při náhodných pravidlech odvozené skupiny neodpověděly na žádnou z 5 811 nových cest. Při 50 %, 25 % a 10 % pokrytí skrytých skupin správně 5 900, 1 814 a 3 ze 6 000 všech cest. Paměť při 75 % snížila počet dopočtů z 18 090 na 5 773 v prvním průchodu, při opakování na nulu. Čas syntetických cest neměřen.

Dodatečný lokální pokus po zjištění citlivosti na šum. Pokud alespoň 60 % z nejméně pěti pozorování ve skupině souhlasí, přepíšeme uloženou odchylku. Nová semena 904–906, 6 000 cest na řádek, nominální míry změn.

| Zásah | Ponechat uložené | Přepsat většinou |
|---|---:|---:|
| Žádný |6000|6000|
| 5 % chyb jen v tréninku |3716|6000|
| 20 % chyb jen v tréninku |846|5951|
| 5 % skutečných výjimek |5206|3338|
| 20 % skutečných výjimek |3284|413|

Z jediného pozorování nelze spolehlivě rozlišit oba případy. Příště uchovat odchylky odděleně, měřit opakovanou nezávislou evidenci a srovnat s prostým ukládáním při stejném limitu bajtů. Výsledek nedokládá kompresi obecné inteligence.

## Reprodukce

Linux, Python 3.12, PyTorch 2.8 CPU, g++. Příprava train.csv a test.csv dle [workflow](../../../.github/workflows/adn-r10.yml). Spustit ze složky r10 s CSV v aktuálním adresáři.

```bash
python prepare.py .
python neural.py . small
python neural.py . adn
bash run.sh
python summarize.py
python chains.py
python stress.py
python transfer.py
```

GitHub zopakoval 27 běhů rastru, kontroly a původní řetězce. Neuronová diagnostika, zátěžové testy a přepis většinou proběhly lokálně. Soubor github.csv zachycuje průměry z logu. Časy závisí na stroji.
