# ADN-R R11 | Kolik hardwaru potřebuje bajtový model

[GitHub Actions](https://github.com/mnastrojarna-hub/Mnastrojarna-center/actions/runs/52958049458) · [ekonomika provozu](economics.csv) · [kontrola na dalších článcích](confirm.csv) · [měření diskové cache](io.csv)

## Výsledek

Při stejných předpovědích klesl soubor z 39,26 na 17,84 MB a špička procesu z 39,75 na 19,28 MiB. Při zhoršení BPB o 0,71 % (potvrzení 0,70 %) dosáhl micro 10,37 MB a 12,15 MiB. První volba klesla o 0,54 procentního bodu. Limit 8 už zhoršil BPB o 1,61 %. Preferovaná rychlá varianta serve-4-1 potřebovala 15,25 MiB.

| Varianta | BPB | s / milion generovaných bajtů | s / milion skórovaných bajtů |
|---|---:|---:|---:|
| Původní výpočet |1,8253|0,595|0,453|
| Stejný model s přímým losováním |1,8253|0,294|0,455|
| Serve 4 |1,8383|0,178|0,360|
| Micro 1 |1,8253|0,222|0,751|
| Micro 4 |1,8383|0,221|0,711|
| Malý Transformer |2,1444|40,674|6,835|

Proti původnímu generování uspěly všechny tři zmenšené varianty. Proti optimalizované četnostní kontrole nedosáhla žádná dvojnásobného zrychlení. Serve 4 dosáhl 1,65× lokálně a 1,21× na GitHubu. Lokální čas optimalizované kontroly výrazně kolísal (0,102 a 0,162 s na dávku). Micro zhoršil rychlost výpočtu celé distribuce. Rozdíl ve velikosti vůči malému Transformeru jde opačným směrem, i micro 4 má soubor téměř sedmkrát větší.

Při vypnutém přednačítání souboru micro 4 přes MADV_RANDOM bylo po 1, 16, 256 a 7 000 požadavcích v cache 0,95 / 5,69 / 10,33 / 10,37 MB. První průchod 256 různých výzev trval 323 ms proti 13,6 ms s běžným přednačítáním. Jedno studené měření na režim, virtuální disk, nestanovuje výkon konkrétního NVMe. Při běžném přednačítání načetl systém celý malý model při první výzvě. Provozní návrh má počítat s aktivní tabulkou v RAM. Zda pomůže rozdělení podle oborů, je otevřené.

Energie, reálné nájemné, GPU a kvalita konverzační služby nebyly měřeny. Žádné procento z této tabulky nepředstavuje prokázanou úsporu měsíčního účtu. Další test má porovnat náklady na správný výsledek na celé úloze s přesným měřením podílu případů předaných dražšímu modelu.
## Co bylo měřeno

Cílem byl nejvýše poloviční čas při nejvýše 1% relativním zhoršení BPB. Samostatně měříme disk a vrchol RAM. BPB je průměrná záporná logaritmická pravděpodobnost skutečného dalšího bajtu v bitech. Nižší hodnota je lepší. Druhá metrika je četnost správné první volby. Test neměří užitečnost odpovědi na otázku, dlouhý kontext ani logické uvažování.

AG News, nadpis a popis bez štítků, náhodné okno 97 bajtů z každého článku po odstranění duplicit článků a oken. Trénink 110 000 oken, 10 560 000 cílů. Test 7 000 oken, 672 000 cílů. Po výběru varianty kontrola na zbývajících 590 oknech, 56 640 cílů. Stejný korpus jako R10 s novým výběrem. Kontrola je oddělená v rámci R11, žádné tvrzení o nezávislém oboru. Jeden výběr dat a jeden trénink kontrolní sítě.

Rastr je stavový četnostní model R10 s pěti bajty historie. Plná verze má 732 332 stavů. Základní kontrola načte ze souboru původní záznamy stavů a hran bez volné kapacity. Počítá celé rozdělení a losuje z něj. Rychlá kontrola losuje přímo ze stejné směsi četností a kratších přípon bez sestavení všech 256 pravděpodobností. Matematické rozdělení se zachová, pořadí intervalů losování se mění. Různé metody proto nemusí vygenerovat stejnou posloupnost pro stejné semeno. Reprezentace se stejnou metodou losování musí při bezeztrátovém zabalení dát shodný kontrolní součet. Skórování vždy sestavuje celé rozdělení.

Formát serve s limitem 1 ukládá 12 B/stav a 8 B/hranu. Limity 2–32 vypouští stavy s menší četností a použijí kratší historii. Micro kóduje hranu do 4 B s vedlejší tabulkou pro větší počty. Limit adres v tomto prototypu je 20 bitů pro micro a 24 pro serve s balením, formát je lokální pro tento stroj. Pro miliardy stavů by bylo nutné změnit adresování. Programy otevírají pouze vlastní důvěryhodné binární soubory.

## Měření

[14 konfigurací na GitHubu](github.csv) a [lokálně](runs.csv). [Sestavení](main.csv) má sloupce počet oken, limit, počet stavů, sekundy stavby grafu, sekundy převodu do daného formátu, dosavadní peak RSS v KiB. Lokálně stavba 26,85 s a až 263 MiB, na GitHubu 14,78 s. Převod serve do 0,05 s lokálně. Další komprese micro a I/O tréninku nejsou součástí tohoto času.

[Šest variant micro](micro.csv), [kontrolní Transformer](neural.json), kontrola a diskové měření běžely lokálně. Lokální první série probíhala při trénování na oddělených jádrech. Proto pro závěry o čase preferujeme [opakování po tréninku](isolated.csv) v přímém a opačném pořadí. Každý proces mmapuje soubor po žádosti o vyřazení z cache. Po prvním průchodu měří medián pěti skórování a pěti generování po 7 000 výzvách. Každá má 32 bajtů zadání a 64 nově vylosovaných bajtů. Report průměruje dva mediány a uvádí vyšší peak RSS včetně procesu a testovacích dat. Samotné modely měříme v desetinných MB. RAM v MiB.

Transformer R09 s 3 bloky, šířkou 96, 369 504 parametry a sdíleným embeddingem byl trénován znovu, jednu epochu za 198,82 s. Čtyři vlákna PyTorch CPU, generování s KV cache ověřenou proti celé předponě, dávka 128, prvních 1 024 výzev, medián tří průchodů. Skórování všech 7 000 oken. C++ má jedno vlákno. Čas na milion výstupních bajtů je přepočet včetně zpracování zadání. Poslední sloupec násobí čas počtem přidělených vláken. Jde o ukazatel rezervované kapacity. Rozdíl implementací, dávek, počtu výzev a jazykového kontextu neumožňuje přenést poměr na cenu služby. RAM Pythonu zahrnuje načtení PyTorche a dat. Váhy kontrolní sítě samotné zabírají jen 1,49 MB.

## Reprodukce

Z adresáře r11, Linux x86-64, Python 3.12, g++ a CPU PyTorch 2.8. Soubory train.csv a test.csv dle [workflow](../../../.github/workflows/adn-r11.yml), SHA-256 ověřuje data.py. Při změně CPU upravit afinitu. Skripty vytvářejí lokální výstupy v aktuálním adresáři.

```bash
bash run.sh .
bash extra.sh
bash io.sh
python confirm.py .
taskset -c 0-3 python neural.py train
taskset -c 0-3 python neural.py eval
taskset -c 6 bash isolated.sh
python report.py
```
