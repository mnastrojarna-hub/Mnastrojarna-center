# R17 · Co způsobilo 6,53 % v R16

Původní experiment R16 měřil dvě odlišné věci. Hodnota 99,94 % popisovala vybavení stejného náhodného klíče v naučené paměti. Hodnota 6,53 % popisovala hledání a čtení u nových otázek. V původním language.py není volání pyramidy. Z těchto dvou čísel nelze vyčíslit pokles výkonu jednoho modelu.

## Kontrola původního výsledku

prepare.py znovu učí logistickou regresi R16 na 15 000 otázkách z trénovací části SQuAD 1.1. Vstupem je 17 příznaků každého slova. Náleží sem číslice, počáteční velké písmeno a shody se slovy z otázky. Výstupem je slovo s nejvyšším skóre začátku odpovědi. Metrika přesné shody používá malá písmena a úseky slovních znaků podle R16, liší se od oficiálního vyhodnocení SQuAD.

- 10 521 unikátních anglických vývojových otázek po odstranění shod s tréninkem. Není to soukromá testovací sada. Index TF-IDF zahrnuje 20 963 zdrojových odstavců včetně vývojových, bez označení odpovědí.
- U 4 460 otázek existuje alespoň jedna povolená jednoslovná odpověď. Výstupní formát tedy omezuje maximum na 42,39 %.
- Vyhledávač našel správný odstavec jako první 5 916krát. Správných odpovědí bylo 687 (6,53 %), s dodaným zdrojovým odstavcem 1 140 (10,84 %). Mezi přípustnými jednoslovnými otázkami je to 15,40 % a 25,56 %.
- R16 vykázal 8 064 zásahů ve čtveřici. Při řazení a vynucení stejného prvního kandidáta u shodného skóre vychází v R17 8 060. Na vzorku 500 jsou všechny čtveřice bez duplicit.

## Párový pokus

Před vyhodnocením vybráno 500 otázek prostým náhodným výběrem bez opakování, seed 1717. Výběr má 229 přípustných jednoslovných odpovědí a 280 správně nalezených prvních odstavců. Původní postup na něm dosáhl 43/500. Porovnávat uvnitř této sady. Intervaly v summary.csv jsou percentily 10 000 párových bootstrapů otázek. Nezachycují závislost mezi otázkami téhož článku, variabilitu předtrénování ani vícenásobné testování.

1. capacity.py používá stejné trénovací příklady, příznaky a jednoslovný výstup. Dvě skryté vrstvy šířky 16 nebo 128, 12 epoch, tři seedy. Standardizace příznaků. Omezení epoch vedlo k varováním o nedokončené konvergenci. Porovnání těchto dvou šířek izoluje kapacitu lépe než porovnání s Transformerem.
2. reader.py spouští lokální [DistilBERT pro SQuAD](https://huggingface.co/distilbert/distilbert-base-cased-distilled-squad), 65 192 450 parametrů. Jde o veřejný model již trénovaný na tuto úlohu, bez vlastního dotrénování. Přijímá původní otázku včetně velikosti písmen. Vstup do 512 tokenů, první okno, nejvýše 30 tokenů odpovědi. Ruční implementace dopředného výpočtu PyTorch. Zlepšení nelze připsat samotné velikosti.
3. word.py omezuje tentýž model na jedno úplné slovo. Sloupec first_one v reader.csv je pomocná varianta jednoho podslova a pro srovnání slov se nepoužívá. read4 volí maximální součet skóre začátku a konce přes čtyři kandidáty bez kalibrace. Provádí čtyři čtení na otázku. oracle přímo dodává správný odstavec.
4. route.py skutečně zapojuje paměť R16 do výběru jednoho ze čtyř odstavců před čtením. Na 12 000 trénovacích otázkách učí pořadí relevantního odstavce nebo nepřítomnost. Používá 24 příznaků lexikální shody, čtyři osmibitové projekce do oddělených částí adresního prostoru a tři seedy. Při předpovědi nepřítomnosti vrací první pozici. Četnosti byly rozšířeny na 16 bitů, protože osmibitová kapacita nestačila. Porovnává stejnou adresaci s vypnutou a zapnutou tvorbou potomků a logistickou regresi nad stejnými příznaky. Výběr z předpočítaných odpovědí používá pouze pořadí odstavců, bez přístupu ke správné odpovědi. Výsledek platí pro tuto úlohu směrování.

## Reprodukce

Spustit bash run.sh z r17 v čistém checkoutu. Python 3.12, PyTorch 2.8 CPU, NumPy 2.3.5, scikit-learn 1.8.0, safetensors 0.8.0 a tokenizers 0.21.4. Vytvářené soubory pickle jsou lokální mezivýsledky, používat pouze vlastní běh. Model ani surové odstavce nejsou přiloženy. Lokální výpočty CPU, bez placeného API. GitHub Actions kontroluje vzájemnou shodu zveřejněných tabulek pomocí verify.py. Na runneru se nespouští nový trénink ani inference.

## Závěr

Při stejném prvním odstavci na 500 otázkách dosahuje původní čteč 8,60 %, dvě skryté vrstvy šířky 16 dosahují 7,53 % a šířky 128 dosahují 7,60 %. Silnější předtrénovaný model s omezením na jediné slovo dosáhl 24,80 % a s víceslovným výstupem 46,80 %. Zvětšení sítě nad dosavadními příznaky samo problém nevyřešilo.

Při výběru zdrojového odstavce uspěl původní TF-IDF v 56 %, logistický řadič v 66 % a R16 s větvením v průměru v 57,47 %. Bez větvení to bylo 57,40 %. Další patro tedy v této roli nezopakovalo výrazný efekt z umělých klíčů. Pro další testy používat jednoduchý řadič jako povinnou kontrolu.

Výchozí reference pro delta_vs_reference je linear17 v prvních pěti řádcích, distil_span od oracle až po adn a flat pro depth_vs_flat. Údaje jsou v procentech a rozdíly v procentních bodech. [Zadání oponentury](REVIEW.md).

|Výběr pro DistilBERT|Přesná shoda|Počet čtených odstavců|
|---|---:|---:|
|TF-IDF|46,80 %|1|
|Plochá paměť R16|48,13 %|1|
|Větvená paměť R16|48,13 %|1|
|Logistická regrese|54,40 %|1|
|Čtení celé čtveřice|55,40 %|4|
|Předem dodaný správný odstavec|77,20 %|1|

Rozdíl mezi větvenou a plochou pamětí je v průměru 0,00 bodu s přibližným 95% intervalem −0,47 až +0,47 bodu. Volba podle logistické regrese dala 272 správných odpovědí proti 277 při čtení celé čtveřice. Rozdíl pěti odpovědí sám o sobě nedokazuje převahu nebo rovnocennost. Počet čtení uvádí počet potřebných vyhodnocení čteče podle dané strategie. V experimentu byly všechny výstupy spočítány dopředu a sdíleny pro párovou analýzu. Cenu, latenci ani spotřebu nelze z tohoto poměru přímo vyvodit.
